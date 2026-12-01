import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CalendarCanvas } from "../components/canvas/CalendarCanvas";
import { DefaultSettingsModal } from "../components/editor/DefaultSettingsModal";
import { AddFilmModal } from "../components/editor/AddFilmModal";
import { DetailsPanel } from "../components/editor/DetailsPanel";
import { ExportModal } from "../components/editor/ExportModal";
import { HeaderFooterDrawer } from "../components/editor/HeaderFooterDrawer";
import { Icon } from "../components/Icon";
import { LayoutMenu } from "../components/editor/LayoutMenu";
import { StyleMenu } from "../components/editor/StyleMenu";
import { SeriesMiniCard } from "../components/editor/SeriesMiniCard";
import { TitleCard } from "../components/editor/TitleCard";
import { TopBar } from "../components/editor/TopBar";
import { api } from "../lib/api";
import { computeAutoFitTitleText } from "../lib/autoFitText";
import { calendarLabel } from "../lib/calendarLabel";
import { ensureFontLoaded } from "../lib/fontLoader";
import { seedSeriesTextEffects } from "../lib/seriesTextEffects";
import { duplicateCalendarById, renameCalendarById } from "../lib/calendarActions";
import { DEFAULT_DATE_STYLE, DEFAULT_RATING_STYLE, DEFAULT_RUNTIME_STYLE, computeGeometry } from "../lib/calendarGeometry";
import { deepMergeDefaults } from "../lib/deepMerge";
import { MAX_TITLES, buildLayout, validateTitleCount } from "../lib/layoutEngine";
import { reflowTitles } from "../lib/titleReflow";
import { getAutoSaveMinutes, getDefaultTheme } from "../lib/userDefaults";
import type { Calendar, CalendarSummary, Series, Title } from "../types/calendar";
import "./EditorPage.css";

/** Shown after a film is added/removed: what happened and how the re-flow treated each resized card. */
interface ReflowNotice {
  message: string;
  refitCount: number;
  customizedIds: string[];
}

const HISTORY_DEBOUNCE_MS = 800;
const MAX_HISTORY = 50;

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [summaries, setSummaries] = useState<CalendarSummary[]>([]);
  const [selectedTitleId, setSelectedTitleId] = useState<string | null>(null);
  const [xrayOn, setXrayOn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [headerFooterOpen, setHeaderFooterOpen] = useState(false);
  const [defaultSettingsOpen, setDefaultSettingsOpen] = useState(false);
  const [addFilmOpen, setAddFilmOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [reflowNotice, setReflowNotice] = useState<ReflowNotice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [past, setPast] = useState<Calendar[]>([]);
  const [future, setFuture] = useState<Calendar[]>([]);
  const [autoSaveMinutes, setAutoSaveMinutesState] = useState(getAutoSaveMinutes());
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const historyBaseRef = useRef<Calendar | null>(null);
  const isDirtyRef = useRef(false);
  const lastSavedAtRef = useRef(Date.now());

  useEffect(() => {
    api.listCalendars().then((r) => setSummaries(r.calendars)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setCalendar(null);
    setSelectedTitleId(null);
    setPast([]);
    setFuture([]);
    isDirtyRef.current = false;

    (async () => {
      try {
        const fetched = await api.getCalendar(id);
        if (cancelled) return;
        // Older saved calendars may predate newly-added theme/title fields — backfill defaults.
        // deepMergeDefaults fills in anything missing from the current default theme's shape, so
        // this stays correct automatically as that shape grows, instead of needing hand-updates.
        const defaults = getDefaultTheme(fetched.season);
        // Titles saved before runtimeStyle/ratingStyle existed have flat runtimeOpacity/ratingOpacity
        // numbers instead — carry that opacity forward into the new style object.
        const legacyTitles = fetched.titles as unknown as Array<{ runtimeOpacity?: number; ratingOpacity?: number }>;
        const legacyTitleTextStyles = fetched.titles.map((t) => t.titleTextStyle as unknown as { dropShadow?: boolean; dropShadowOpacity?: number });
        const loaded: Calendar = {
          ...fetched,
          titles: fetched.titles.map((t, i) => ({
            ...t,
            runtimeStyle: t.runtimeStyle
              ? deepMergeDefaults(DEFAULT_RUNTIME_STYLE, t.runtimeStyle)
              : { ...DEFAULT_RUNTIME_STYLE, opacity: legacyTitles[i]?.runtimeOpacity ?? DEFAULT_RUNTIME_STYLE.opacity },
            ratingStyle: t.ratingStyle
              ? deepMergeDefaults(DEFAULT_RATING_STYLE, t.ratingStyle)
              : { ...DEFAULT_RATING_STYLE, opacity: legacyTitles[i]?.ratingOpacity ?? DEFAULT_RATING_STYLE.opacity },
            dateStyle: deepMergeDefaults(DEFAULT_DATE_STYLE, t.dateStyle),
            titleTextStyle: {
              ...t.titleTextStyle,
              dropShadowOpacity: legacyTitleTextStyles[i]?.dropShadowOpacity ?? (legacyTitleTextStyles[i]?.dropShadow === false ? 0 : 0.6),
            },
            imageVisible: t.imageVisible ?? true,
            titleVisible: t.titleVisible ?? true,
            dateVisible: t.dateVisible ?? true,
            runtimeVisible: t.runtimeVisible ?? true,
            customElements: t.customElements ?? [],
            specialElements: (t.specialElements ?? []).map((e) =>
              e.kind === "ribbon"
                ? { ...e, offsetX: e.offsetX ?? 0, offsetY: e.offsetY ?? 0, textKerning: e.textKerning ?? 0, textFillPct: e.textFillPct ?? 85, textOffset: e.textOffset ?? 0 }
                : e
            ),
            image: t.image ? { ...t.image, rotation: t.image.rotation ?? 0, flipHorizontal: t.image.flipHorizontal ?? false, flipVertical: t.image.flipVertical ?? false } : t.image,
          })),
          theme: deepMergeDefaults(defaults, fetched.theme),
        };
        setCalendar(loaded);
        lastSavedAtRef.current = Date.now();
      } catch (err) {
        console.error(err);
        if (!cancelled) setError("Couldn't load this calendar. Check that the server is running.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const layout = useMemo(() => (calendar ? buildLayout(calendar.titles, calendar.series) : null), [calendar]);
  const geometry = useMemo(() => (layout && calendar ? computeGeometry(layout, calendar.theme.spacing) : null), [layout, calendar]);
  const countError = calendar ? validateTitleCount(calendar.titles.length) : null;

  // Auto-fit title text sizing runs once per title (guarded by the fontSize sentinel of 0), the
  // first time its real box width is known, then behaves like any other stored setting.
  useEffect(() => {
    if (!calendar || !geometry) return;
    const widthByTitleId = new Map<string, number>();
    for (const row of geometry.rows) for (const box of row.boxes) widthByTitleId.set(box.titleId, box.w);
    const needsFit = calendar.titles.filter((t) => t.name && !t.titleTextStyle.fontSize && widthByTitleId.has(t.id));
    if (needsFit.length === 0) return;
    // Measure with the real title font — wait for it if it's a lazily-loaded Google font.
    ensureFontLoaded(calendar.theme.cardText.title.fontFamily).then(() =>
      setCalendar((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          titles: prev.titles.map((t) => {
            const w = widthByTitleId.get(t.id);
            if (!t.name || t.titleTextStyle.fontSize || !w) return t;
            const fit = computeAutoFitTitleText(t.name, w, t.titleTextStyle.wrapCharThreshold ?? prev.theme.cardText.title.wrapCharThreshold, prev.theme.cardText.title.fontFamily);
            return { ...t, titleTextStyle: { ...t.titleTextStyle, fontSize: fit.fontSize, manualLineBreaks: fit.manualLineBreaks } };
          }),
        };
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendar?.id, geometry]);

  // The add/remove notice fades on its own unless it's offering a choice (customized cards to re-fit).
  useEffect(() => {
    if (!reflowNotice || reflowNotice.customizedIds.length > 0) return;
    const timer = setTimeout(() => setReflowNotice(null), 12000);
    return () => clearTimeout(timer);
  }, [reflowNotice]);

  function updateCalendar(patch: Partial<Calendar> | ((prev: Calendar) => Partial<Calendar>)) {
    setCalendar((prev) => {
      if (!prev) return prev;
      if (!historyBaseRef.current) historyBaseRef.current = prev;
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
      historyTimerRef.current = setTimeout(() => {
        const base = historyBaseRef.current;
        if (base) setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), base]);
        historyBaseRef.current = null;
      }, HISTORY_DEBOUNCE_MS);
      setFuture([]);
      isDirtyRef.current = true;
      return { ...prev, ...(typeof patch === "function" ? patch(prev) : patch) };
    });
  }

  function undo() {
    setReflowNotice(null); // an add/remove notice describes the state we're leaving
    if (past.length === 0 || !calendar) return;
    const prevState = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [calendar, ...f]);
    setCalendar(prevState);
    isDirtyRef.current = true;
  }

  function redo() {
    setReflowNotice(null); // an add/remove notice describes the state we're leaving
    if (future.length === 0 || !calendar) return;
    const nextState = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, calendar]);
    setCalendar(nextState);
    isDirtyRef.current = true;
  }

  function handleTitleSeriesChange(titleId: string, newSeriesId: string | undefined) {
    updateCalendar({
      titles: calendar!.titles.map((t) => (t.id === titleId ? { ...t, seriesId: newSeriesId } : t)),
      series: calendar!.series.map((s) => ({
        ...s,
        titleIds: newSeriesId === s.id ? [...s.titleIds.filter((tid) => tid !== titleId), titleId] : s.titleIds.filter((tid) => tid !== titleId),
      })),
    });
  }

  /**
   * Applies a changed film list. The layout engine re-flows the grid on its own (it's a pure function
   * of the list); this just commits the new list and lets reflowTitles re-fit title text on cards that
   * changed width — but only where the text was still the untouched automatic fit.
   */
  function applyTitleListChange(nextTitles: Title[], nextSeries: Series[], message: string) {
    if (!calendar) return;
    const result = reflowTitles(calendar, nextTitles, nextSeries);
    updateCalendar({ titles: result.titles, series: nextSeries });
    setReflowNotice({ message, refitCount: result.refitIds.length, customizedIds: result.customizedIds });
  }

  function handleRemoveTitle(titleId: string) {
    if (!calendar) return;
    const removed = calendar.titles.find((t) => t.id === titleId);
    if (!removed) return;
    if (selectedTitleId === titleId) {
      setSelectedTitleId(null);
      setXrayOn(false);
    }
    applyTitleListChange(
      calendar.titles.filter((t) => t.id !== titleId),
      calendar.series.map((s) => ({ ...s, titleIds: s.titleIds.filter((tid) => tid !== titleId) })),
      `Removed “${removed.name || "Untitled"}”.`
    );
  }

  function handleAddFilm(newTitle: Title) {
    if (!calendar) return;
    // Keep the sidebar list in date order too (the layout sorts by date regardless).
    const at = calendar.titles.findIndex((t) => t.date > newTitle.date);
    const nextTitles = at === -1 ? [...calendar.titles, newTitle] : [...calendar.titles.slice(0, at), newTitle, ...calendar.titles.slice(at)];
    const nextSeries = newTitle.seriesId ? calendar.series.map((s) => (s.id === newTitle.seriesId ? { ...s, titleIds: [...s.titleIds, newTitle.id] } : s)) : calendar.series;
    setAddFilmOpen(false);
    applyTitleListChange(nextTitles, nextSeries, `Added “${newTitle.name}”.`);
  }

  /** The notice's opt-in button: re-fit title text on resized cards that had custom text settings. */
  function handleRefitCustomized(ids: string[]) {
    if (!calendar || !geometry) return;
    const widths = new Map<string, number>();
    for (const row of geometry.rows) for (const box of row.boxes) widths.set(box.titleId, box.w);
    const { fontFamily, wrapCharThreshold } = calendar.theme.cardText.title;
    updateCalendar({
      titles: calendar.titles.map((t) => {
        const w = widths.get(t.id);
        if (!ids.includes(t.id) || !w || !t.name) return t;
        const fit = computeAutoFitTitleText(t.name, w, t.titleTextStyle.wrapCharThreshold ?? wrapCharThreshold, fontFamily);
        return { ...t, titleTextStyle: { ...t.titleTextStyle, fontSize: fit.fontSize, manualLineBreaks: fit.manualLineBreaks } };
      }),
    });
    setReflowNotice(null);
  }

  /** After a successful export: remember the version used so the next export defaults to the one after it. */
  async function handleExported(version: number) {
    if (!calendar) return;
    const next = { ...calendar, lastExportVersion: version };
    setCalendar(next); // deliberately not an undoable edit — it's bookkeeping, not a design change
    try {
      await api.saveCalendar(next);
      isDirtyRef.current = false;
      lastSavedAtRef.current = Date.now();
    } catch (err) {
      console.error(err);
      isDirtyRef.current = true; // the periodic autosave will retry
    }
  }

  function handleImageOffsetChange(titleId: string, offsetX: number, offsetY: number) {
    if (!calendar) return;
    updateCalendar({
      titles: calendar.titles.map((t) => (t.id === titleId && t.image ? { ...t, image: { ...t.image, offsetX, offsetY } } : t)),
    });
  }

  function handleImageScaleChange(titleId: string, scale: number) {
    if (!calendar) return;
    updateCalendar({
      titles: calendar.titles.map((t) => (t.id === titleId && t.image ? { ...t, image: { ...t.image, scale } } : t)),
    });
  }

  // Arrow-key micro-adjustments for the selected title's image position, while details mode is
  // open. Ignored while typing in a form field so normal text/number editing still works.
  useEffect(() => {
    if (!selectedTitleId) return;
    function isFormField(el: EventTarget | null) {
      const tag = (el as HTMLElement | null)?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    }
    function onKeyDown(e: KeyboardEvent) {
      if (isFormField(e.target)) return;
      const deltas: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const delta = deltas[e.key];
      if (!delta) return;
      e.preventDefault();
      const step = e.shiftKey ? 8 : 1;
      updateCalendar((prev) => {
        const title = prev.titles.find((t) => t.id === selectedTitleId);
        if (!title?.image) return {};
        const offsetX = title.image.offsetX + delta[0] * step;
        const offsetY = title.image.offsetY + delta[1] * step;
        return { titles: prev.titles.map((t) => (t.id === selectedTitleId && t.image ? { ...t, image: { ...t.image, offsetX, offsetY } } : t)) };
      });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedTitleId]);

  async function handleSave(silent = false) {
    if (!calendar) return;
    if (!silent) setSaving(true);
    try {
      await api.saveCalendar(calendar);
      isDirtyRef.current = false;
      lastSavedAtRef.current = Date.now();
      setSummaries((prev) => {
        const others = prev.filter((s) => s.id !== calendar.id);
        return [{ id: calendar.id, season: calendar.season, customSeasonLabel: calendar.customSeasonLabel, year: calendar.year, updatedAt: new Date().toISOString(), createdAt: calendar.createdAt }, ...others];
      });
    } catch (err) {
      console.error(err);
      if (!silent) setError("Save failed. Check that the server is running.");
    } finally {
      if (!silent) setSaving(false);
    }
  }

  // Auto-save: on each tick, save only if there's something unsaved and the last save (manual or
  // auto) was far enough back that this tick is actually due.
  useEffect(() => {
    const ms = autoSaveMinutes * 60 * 1000;
    const interval = setInterval(() => {
      if (isDirtyRef.current && Date.now() - lastSavedAtRef.current >= ms) {
        handleSave(true);
      }
    }, ms);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSaveMinutes, calendar?.id]);

  async function handleDelete(targetId: string) {
    if (!window.confirm("Delete this calendar? This can't be undone.")) return;
    try {
      await api.deleteCalendar(targetId);
      const remaining = summaries.filter((s) => s.id !== targetId);
      setSummaries(remaining);
      if (targetId === calendar?.id) {
        if (remaining.length > 0) navigate(`/edit/${remaining[0].id}`);
        else navigate("/");
      }
    } catch (err) {
      console.error(err);
      setError("Delete failed. Check that the server is running.");
    }
  }

  async function handleDuplicateById(targetId: string) {
    try {
      const newId = await duplicateCalendarById(targetId);
      const r = await api.listCalendars();
      setSummaries(r.calendars);
      navigate(`/edit/${newId}`);
    } catch (err) {
      console.error(err);
      setError("Duplicate failed. Check that the server is running.");
    }
  }

  async function handleRename(targetId: string, name: string) {
    try {
      await renameCalendarById(targetId, name);
      const r = await api.listCalendars();
      setSummaries(r.calendars);
      if (calendar && targetId === calendar.id) setCalendar({ ...calendar, customName: name.trim() || undefined });
    } catch (err) {
      console.error(err);
      setError("Rename failed. Check that the server is running.");
    }
  }

  function handleAddSeries() {
    if (!calendar) return;
    const seriesTagDefaults = getDefaultTheme(calendar.season).cardText.seriesTag;
    updateCalendar({
      series: [
        ...calendar.series,
        {
          id: crypto.randomUUID(),
          name: "",
          titleIds: [],
          bandStyle: {
            background: { type: "color", value: seriesTagDefaults.tagColor },
            fontFamily: seriesTagDefaults.fontFamily,
            fontSize: seriesTagDefaults.fontSize,
            textColor: seriesTagDefaults.textColor,
            opacity: seriesTagDefaults.opacity,
            kerning: seriesTagDefaults.kerning,
            ...seedSeriesTextEffects(seriesTagDefaults),
            lineSpacing: 1.08,
            justify: "center",
            offsetX: 0,
            offsetY: 0,
          },
        },
      ],
    });
  }

  if (error) return <div className="editor-error">{error}</div>;
  if (!calendar || !layout || !geometry) {
    return <div className="editor-loading">Loading calendar…</div>;
  }

  const selectedTitle = calendar.titles.find((t) => t.id === selectedTitleId) ?? null;
  const selectedBox = selectedTitleId ? geometry.rows.flatMap((r) => r.boxes).find((b) => b.titleId === selectedTitleId) ?? null : null;
  const selectedBoxWidth = selectedBox?.w ?? null;
  const selectedBoxHeight = selectedBox?.h ?? null;
  const allSummaries: CalendarSummary[] = summaries.some((s) => s.id === calendar.id)
    ? summaries
    : [...summaries, { id: calendar.id, season: calendar.season, customSeasonLabel: calendar.customSeasonLabel, customName: calendar.customName, year: calendar.year, updatedAt: calendar.updatedAt, createdAt: calendar.createdAt }];
  // Cards flagged by the last add/remove that still exist (a later removal may have taken some out).
  const reflowNoticeCustomized = reflowNotice ? reflowNotice.customizedIds.filter((tid) => calendar.titles.some((t) => t.id === tid)) : [];

  return (
    <div className="editor-page">
      <TopBar
        currentId={calendar.id}
        currentLabel={calendarLabel(calendar)}
        summaries={allSummaries}
        onSwitch={(targetId) => navigate(`/edit/${targetId}`)}
        onNew={() => navigate("/")}
        onDelete={handleDelete}
        onDuplicate={handleDuplicateById}
        onRename={handleRename}
        onOpenDefaultSettings={() => setDefaultSettingsOpen(true)}
        editor={{
          countWarning: countError
            ? countError.reason === "too-few"
              ? `Needs at least 9 titles (has ${countError.count})`
              : `Max 15 titles (has ${countError.count})`
            : null,
          onLayoutMenu: () => setLayoutMenuOpen(true),
          onStyleMenu: () => setStyleMenuOpen(true),
          onHeaderFooter: () => setHeaderFooterOpen(true),
          onSave: () => handleSave(false),
          saving,
          onUndo: undo,
          onRedo: redo,
          canUndo: past.length > 0,
          canRedo: future.length > 0,
          onExport: () => setExportOpen(true),
        }}
      />

      <div className="editor-body">
        <div className="editor-left">
          <div className="left-label">Titles</div>
          {calendar.titles.map((title) => (
            <TitleCard
              key={title.id}
              title={title}
              series={calendar.series}
              selected={selectedTitleId === title.id}
              onChange={(next) => updateCalendar({ titles: calendar.titles.map((t) => (t.id === next.id ? next : t)) })}
              onSeriesChange={(seriesId) => handleTitleSeriesChange(title.id, seriesId)}
              onRemove={calendar.titles.length > 1 ? () => handleRemoveTitle(title.id) : undefined}
              onOpenDetails={() => {
                setSelectedTitleId(title.id);
                setXrayOn(false);
              }}
            />
          ))}
          <button
            type="button"
            className="series-add"
            onClick={() => setAddFilmOpen(true)}
            disabled={calendar.titles.length >= MAX_TITLES}
            title={calendar.titles.length >= MAX_TITLES ? `A calendar holds at most ${MAX_TITLES} films` : "Add another film to the calendar"}
          >
            <Icon name="add_movie_card" size={14} /> Add film
          </button>
          {calendar.series.length > 0 && (
            <div className="left-label" style={{ marginTop: "1rem" }}>
              Series
            </div>
          )}
          {calendar.series.map((s) => (
            <SeriesMiniCard key={s.id} series={s} calendar={calendar} onChange={(next) => updateCalendar({ series: calendar.series.map((x) => (x.id === next.id ? next : x)) })} />
          ))}
          <button type="button" className="series-add" onClick={handleAddSeries}>
            <Icon name="add_tag" size={14} /> Add tag
          </button>
        </div>

        {selectedTitle && (
          <DetailsPanel
            calendar={calendar}
            title={selectedTitle}
            boxWidth={selectedBoxWidth}
            boxHeight={selectedBoxHeight}
            onChange={(next) => updateCalendar({ titles: calendar.titles.map((t) => (t.id === next.id ? next : t)) })}
            onBack={() => setSelectedTitleId(null)}
            xrayOn={xrayOn}
            onToggleXray={setXrayOn}
          />
        )}

        <div className="editor-right">
          <CalendarCanvas
            calendar={calendar}
            layout={layout}
            geometry={geometry}
            selectedTitleId={selectedTitleId}
            onSelectTitle={(id) => {
              setSelectedTitleId(id);
              setXrayOn(false);
            }}
            onImageOffsetChange={handleImageOffsetChange}
            onImageScaleChange={handleImageScaleChange}
            onOpenHeaderFooter={() => setHeaderFooterOpen(true)}
            xrayTitleId={xrayOn ? selectedTitleId : null}
          />
        </div>

        {headerFooterOpen && (
          <HeaderFooterDrawer calendar={calendar} onChange={updateCalendar} onClose={() => setHeaderFooterOpen(false)} onOpenDefaultSettings={() => setDefaultSettingsOpen(true)} />
        )}
        {layoutMenuOpen && (
          <LayoutMenu
            calendar={calendar}
            onChange={updateCalendar}
            onClose={() => setLayoutMenuOpen(false)}
            onAutoSaveMinutesChange={setAutoSaveMinutesState}
            onOpenDefaultSettings={() => setDefaultSettingsOpen(true)}
          />
        )}
        {styleMenuOpen && (
          <StyleMenu calendar={calendar} onChange={updateCalendar} onClose={() => setStyleMenuOpen(false)} onOpenDefaultSettings={() => setDefaultSettingsOpen(true)} />
        )}
      </div>

      {addFilmOpen && <AddFilmModal calendar={calendar} onClose={() => setAddFilmOpen(false)} onAdd={handleAddFilm} />}

      {reflowNotice && (
        <div className="reflow-toast" role="status">
          <div className="reflow-text">
            <strong>{reflowNotice.message}</strong> The layout re-flowed to fit; your other edits are untouched.
            {reflowNotice.refitCount > 0 && ` ${reflowNotice.refitCount} resized ${reflowNotice.refitCount === 1 ? "card" : "cards"} had ${reflowNotice.refitCount === 1 ? "its" : "their"} title text re-fit automatically.`}
            {reflowNoticeCustomized.length > 0 &&
              ` ${reflowNoticeCustomized.length} resized ${reflowNoticeCustomized.length === 1 ? "card has" : "cards have"} custom title text, so ${reflowNoticeCustomized.length === 1 ? "it was" : "they were"} left as you set ${reflowNoticeCustomized.length === 1 ? "it" : "them"}.`}
          </div>
          {reflowNoticeCustomized.length > 0 && (
            <button type="button" className="btn-ghost" onClick={() => handleRefitCustomized(reflowNoticeCustomized)}>
              Re-fit {reflowNoticeCustomized.length === 1 ? "it" : "them"}
            </button>
          )}
          <button type="button" className="icon-btn" onClick={() => setReflowNotice(null)} title="Dismiss">
            <Icon name="close_window" size={12} />
          </button>
        </div>
      )}

      {defaultSettingsOpen && (
        <DefaultSettingsModal calendar={calendar} onClose={() => setDefaultSettingsOpen(false)} onApplyToCalendar={(theme) => updateCalendar({ theme })} />
      )}

      {exportOpen && <ExportModal calendar={calendar} layout={layout} geometry={geometry} onClose={() => setExportOpen(false)} onExported={handleExported} />}
    </div>
  );
}
