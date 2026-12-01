import Konva from "konva";
import { forwardRef, useCallback, useEffect, useMemo, useRef } from "react";
import { Layer, Stage } from "react-konva";
import { CANVAS_H, CANVAS_W, type CalendarGeometry } from "../../lib/calendarGeometry";
import { SOURCE_DPI } from "../../lib/exportEngine";
import { ExportRenderContext, type ExportRender } from "../../lib/exportRenderContext";
import { collectCalendarFonts, useEnsureFonts } from "../../lib/fontLoader";
import type { CalendarLayout } from "../../lib/layoutEngine";
import type { Calendar } from "../../types/calendar";
import { CalendarScene } from "./CalendarScene";

interface Props {
  calendar: Calendar;
  layout: CalendarLayout;
  geometry: CalendarGeometry;
  /** Resolution the render will be captured at — cached bitmaps are rebuilt for it. */
  exportDpi: number;
  /** Fires false whenever something that affects the pixels is (re)loading, and true once everything has settled. */
  onReadyChange: (ready: boolean) => void;
}

/** After the last image finishes (or the DPI/fonts change) the stage waits this long before declaring itself ready, so cache rebuilds and redraws have landed. */
const SETTLE_MS = 500;

/**
 * Off-screen, 1x-scale render of the full calendar — the source for every export. Unlike the
 * editor canvas it renders at export quality (full-size TMDB photos, bitmap caches at the export
 * resolution) and reports when all of that has finished loading.
 */
export const ExportStage = forwardRef<Konva.Stage, Props>(function ExportStage({ calendar, layout, geometry, exportDpi, onReadyChange }, ref) {
  const usedFonts = useMemo(() => collectCalendarFonts(calendar), [calendar]);
  const { epoch: fontEpoch, ready: fontsReady } = useEnsureFonts(usedFonts);

  const pending = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onReadyRef = useRef(onReadyChange);
  onReadyRef.current = onReadyChange;

  const settle = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (pending.current === 0) onReadyRef.current(true);
    }, SETTLE_MS);
  }, []);

  const trackLoad = useCallback(() => {
    pending.current++;
    clearTimeout(timer.current);
    onReadyRef.current(false);
    return () => {
      pending.current--;
      settle();
    };
  }, [settle]);

  // A new DPI (caches rebuild), a freshly loaded font (scene rebuilds), or first mount: not ready until things settle.
  useEffect(() => {
    onReadyRef.current(false);
    if (fontsReady) settle();
    return () => clearTimeout(timer.current);
  }, [exportDpi, fontEpoch, fontsReady, settle]);

  const value = useMemo<ExportRender>(() => ({ hiResPhotos: true, cachePixelRatio: exportDpi / SOURCE_DPI, trackLoad }), [exportDpi, trackLoad]);

  return (
    <div style={{ position: "fixed", left: -99999, top: 0, width: CANVAS_W, height: CANVAS_H, pointerEvents: "none" }} aria-hidden="true">
      <Stage ref={ref} width={CANVAS_W} height={CANVAS_H}>
        <Layer key={fontEpoch}>
          <ExportRenderContext.Provider value={value}>
            <CalendarScene
              calendar={calendar}
              layout={layout}
              geometry={geometry}
              selectedTitleId={null}
              hoveredTitleId={null}
              interactive={false}
              onSelectTitle={() => {}}
              onHoverTitle={() => {}}
            />
          </ExportRenderContext.Provider>
        </Layer>
      </Stage>
    </div>
  );
});
