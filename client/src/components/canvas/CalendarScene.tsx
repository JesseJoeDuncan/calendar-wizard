import { Fragment } from "react";
import { Group } from "react-konva";
import { CANVAS_H, CANVAS_W, type CalendarGeometry } from "../../lib/calendarGeometry";
import type { CalendarLayout } from "../../lib/layoutEngine";
import type { Calendar } from "../../types/calendar";
import { BackgroundTextureNode } from "./BackgroundTextureNode";
import { FillRect } from "./FillRect";
import { HeaderFooterGroup } from "./HeaderFooterGroup";
import { SeriesBandNode } from "./SeriesBandNode";
import { TitleBoxNode } from "./TitleBoxNode";
import { XrayOverlayNode } from "./XrayOverlayNode";

interface Props {
  calendar: Calendar;
  layout: CalendarLayout;
  geometry: CalendarGeometry;
  selectedTitleId: string | null;
  hoveredTitleId: string | null;
  interactive: boolean;
  onSelectTitle: (id: string) => void;
  onHoverTitle: (id: string | null) => void;
  onImageOffsetChange?: (titleId: string, offsetX: number, offsetY: number) => void;
  onImageScaleChange?: (titleId: string, scale: number) => void;
  /** Header/footer content always renders; this is only the click-to-open handler, absent for the export stage. */
  onOpenHeaderFooter?: () => void;
  /** When set, everything else in the scene dims to 20% opacity and this title's image is redrawn unclipped, full opacity, on top. */
  xrayTitleId?: string | null;
}

export function CalendarScene({
  calendar,
  layout,
  geometry,
  selectedTitleId,
  hoveredTitleId,
  interactive,
  onSelectTitle,
  onHoverTitle,
  onImageOffsetChange,
  onImageScaleChange,
  onOpenHeaderFooter,
  xrayTitleId,
}: Props) {
  const titleById = new Map(calendar.titles.map((t) => [t.id, t]));
  const seriesById = new Map(calendar.series.map((s) => [s.id, s]));
  const seasonLabel = calendar.season === "Custom" ? calendar.customSeasonLabel || "Custom" : calendar.season;
  const xrayTitle = xrayTitleId ? titleById.get(xrayTitleId) : null;
  const xrayBox = xrayTitle ? geometry.rows.flatMap((r) => r.boxes).find((b) => b.titleId === xrayTitle.id) : null;

  return (
    // Clips everything to the true 8.5x11 page bounds — some header/footer elements (the footer
    // shape in particular) intentionally extend past the canvas edge and rely on this to crop.
    <Group clipFunc={(ctx) => ctx.rect(0, 0, CANVAS_W, CANVAS_H)}>
      <Group opacity={xrayTitle ? 0.2 : 1}>
      <FillRect fill={calendar.theme.background} x={0} y={0} w={CANVAS_W} h={CANVAS_H} />
      <BackgroundTextureNode texture={calendar.theme.backgroundTexture} width={CANVAS_W} height={CANVAS_H} />

      {layout.rows.map((row, ri) => {
        const rowGeo = geometry.rows[ri];
        return (
          <Fragment key={ri}>
            {row.boxes.map((boxLayout, bi) => {
              const title = titleById.get(boxLayout.titleId);
              const boxGeo = rowGeo.boxes[bi];
              if (!title || !boxGeo) return null;
              return (
                <TitleBoxNode
                  key={title.id}
                  geometry={boxGeo}
                  boxLayout={boxLayout}
                  title={title}
                  rowHeight={rowGeo.height}
                  standardBoxH={geometry.standardBoxH}
                  radii={calendar.theme.spacing}
                  dateSizing={calendar.theme.spacing}
                  cardShadow={calendar.theme.cardShadow}
                  cardText={calendar.theme.cardText}
                  selected={selectedTitleId === title.id}
                  hovered={hoveredTitleId === title.id}
                  interactive={interactive}
                  onSelect={() => onSelectTitle(title.id)}
                  onHover={(h) => onHoverTitle(h ? title.id : null)}
                  onImageOffsetChange={onImageOffsetChange}
                  onImageScaleChange={onImageScaleChange}
                />
              );
            })}
            {row.seriesBands.map((band, sbi) => {
              const series = seriesById.get(band.seriesId);
              const bandGeo = rowGeo.bands[sbi];
              if (!series || !bandGeo) return null;
              return <SeriesBandNode key={series.id} geometry={bandGeo} series={series} radii={calendar.theme.spacing} shadow={calendar.theme.cardShadow} />;
            })}
          </Fragment>
        );
      })}

      <HeaderFooterGroup
        headerFooter={calendar.theme.headerFooter}
        seasonTitle={calendar.theme.seasonTitle}
        seasonLabel={seasonLabel}
        year={String(calendar.year)}
        geometry={geometry}
        interactive={interactive}
        onOpen={onOpenHeaderFooter}
      />
      </Group>

      {xrayTitle && xrayBox && <XrayOverlayNode title={xrayTitle} geometry={xrayBox} cornerRadius={calendar.theme.spacing.primaryRadius} />}
    </Group>
  );
}
