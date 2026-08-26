import Konva from "konva";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Line, Stage, Text } from "react-konva";
import { buildMaskCanvas, traceRegionContours, type CutoutRegion } from "../../lib/cutoutCompositing";

/** Dims everything, then redraws the image at full brightness masked to just the current selection — same effect CutoutAutoPreview gets for free from remove.bg's own alpha channel, reproduced here from the vector regions via the same raster mask used for export/ants. Recomputed only when `regions` actually changes (on shape close/add/subtract), not per frame. */
function SelectionBrightnessOverlay({ img, regions }: { img: HTMLImageElement; regions: CutoutRegion[] }) {
  const groupRef = useRef<Konva.Group>(null);
  const maskCanvas = useMemo(() => buildMaskCanvas(regions, img.naturalWidth, img.naturalHeight), [regions, img]);

  useEffect(() => {
    const node = groupRef.current;
    if (!node) return;
    node.cache();
    node.getLayer()?.batchDraw();
  }, [maskCanvas]);

  return (
    <Group ref={groupRef} listening={false}>
      <KonvaImage image={img} width={img.naturalWidth} height={img.naturalHeight} />
      <KonvaImage image={maskCanvas} width={img.naturalWidth} height={img.naturalHeight} globalCompositeOperation="destination-in" />
    </Group>
  );
}

interface Props {
  img: HTMLImageElement;
  containerW: number;
  containerH: number;
  /** Seeds the tool's starting selection (e.g. reloading a history entry, or a just-run auto cut-out's traced contours) — read only once, on mount; give this component a fresh `key` to re-seed it. */
  initialRegions?: CutoutRegion[];
  onRegionsChange: (regions: CutoutRegion[]) => void;
  /** Fired the moment the user places a shape's first point — lets the parent treat "just started drawing" the same as an explicit "Manual Cut-out" click, so a selection begun before any button press still works. */
  onActivate?: () => void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 12;
const CLOSE_THRESHOLD_PX = 10;
const EDGE_PAN_ZONE_PX = 44;
const EDGE_PAN_SPEED_PX = 10;

/**
 * A Photoshop-style polygonal lasso over the full source image: click to place points, click near
 * the start point (or press Enter) to close the shape, Esc cancels the in-progress shape, Shift/Alt
 * on a fresh click after a shape exists starts an add/subtract region, and the scroll wheel zooms
 * (cursor-centered) so fine detail work is possible. Holding the cursor near any of the preview's 4
 * edges nudges the view (and cursor-image mapping) in that direction, so a selection isn't limited to
 * whatever's currently on screen. Reports the committed region list upward; everything else
 * (in-progress points, zoom/pan, key state) is local.
 */
export function CutoutLassoStage({ img, containerW, containerH, initialRegions, onRegionsChange, onActivate }: Props) {
  const stageRef = useRef<Konva.Stage>(null);
  const groupRef = useRef<Konva.Group>(null);
  // The last known pointer position in STAGE-local (screen) px — separate from cursorImg, which is
  // in image-space and only valid at whatever pan/zoom was active when it was last computed.
  const cursorScreenRef = useRef<{ x: number; y: number } | null>(null);
  // Mirrors activePoints for the animation loop below, which shouldn't restart every keystroke/click
  // just to read the latest value.
  const activePointsRef = useRef<number[]>([]);

  const [regions, setRegions] = useState<CutoutRegion[]>(initialRegions ?? []);
  const [activePoints, setActivePoints] = useState<number[]>([]);
  const [activeRegionMode, setActiveRegionMode] = useState<"add" | "subtract">("add");
  const [cursorImg, setCursorImg] = useState<{ x: number; y: number } | null>(null);
  const [modKeys, setModKeys] = useState({ shift: false, alt: false });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [antsOffset, setAntsOffset] = useState(0);

  const baseScale = Math.min((containerW * 0.95) / img.naturalWidth, (containerH * 0.95) / img.naturalHeight);
  const effScale = baseScale * zoom;

  // Center the image once, on mount / container resize (not on every zoom change).
  useEffect(() => {
    setZoom(1);
    setPan({ x: (containerW - img.naturalWidth * baseScale) / 2, y: (containerH - img.naturalHeight * baseScale) / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerW, containerH, img]);

  // Report the seeded initial regions upward once, so "Add cut-out to movie card" is correctly
  // enabled right away instead of only after the user makes a new edit.
  useEffect(() => {
    if (initialRegions && initialRegions.length > 0) onRegionsChange(initialRegions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    activePointsRef.current = activePoints;
  }, [activePoints]);

  // One combined animation loop: marching ants, plus edge-panning (and keeping cursorImg mapped to
  // the live pan) while the pointer sits near the viewport's edge — both need to keep running even
  // when the mouse itself isn't moving. Edge-panning only applies mid-shape (a point has been placed
  // but the shape isn't closed yet) — otherwise it'd fire just from resting the cursor near the edge.
  useEffect(() => {
    let raf: number;
    const tick = () => {
      setAntsOffset((o) => (o + 0.4) % 16);

      const cur = cursorScreenRef.current;
      if (cur && activePointsRef.current.length > 0) {
        let dx = 0;
        let dy = 0;
        if (cur.x < EDGE_PAN_ZONE_PX) dx = EDGE_PAN_SPEED_PX * (1 - cur.x / EDGE_PAN_ZONE_PX);
        else if (cur.x > containerW - EDGE_PAN_ZONE_PX) dx = -EDGE_PAN_SPEED_PX * (1 - (containerW - cur.x) / EDGE_PAN_ZONE_PX);
        if (cur.y < EDGE_PAN_ZONE_PX) dy = EDGE_PAN_SPEED_PX * (1 - cur.y / EDGE_PAN_ZONE_PX);
        else if (cur.y > containerH - EDGE_PAN_ZONE_PX) dy = -EDGE_PAN_SPEED_PX * (1 - (containerH - cur.y) / EDGE_PAN_ZONE_PX);
        if (dx !== 0 || dy !== 0) setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
      }

      const pos = groupRef.current?.getRelativePointerPosition();
      if (pos) setCursorImg(pos);

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [containerW, containerH]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Shift") setModKeys((m) => ({ ...m, shift: true }));
      if (e.key === "Alt") setModKeys((m) => ({ ...m, alt: true }));
      if (e.key === "Escape") {
        e.preventDefault();
        setActivePoints([]);
      }
      if (e.key === "Enter") {
        e.preventDefault();
        closeCurrentShape();
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === "Shift") setModKeys((m) => ({ ...m, shift: false }));
      if (e.key === "Alt") setModKeys((m) => ({ ...m, alt: false }));
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePoints, activeRegionMode, regions]);

  function closeCurrentShape() {
    if (activePoints.length < 6) {
      setActivePoints([]);
      return;
    }
    const next = [...regions, { mode: activeRegionMode, points: activePoints }];
    setRegions(next);
    onRegionsChange(next);
    setActivePoints([]);
  }

  function handleWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault();
    const stage = stageRef.current;
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;
    const oldScale = baseScale * zoom;
    const direction = e.evt.deltaY > 0 ? -1 : 1;
    const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * (1 + direction * 0.1)));
    const newScale = baseScale * newZoom;
    const pointTo = { x: (pointer.x - pan.x) / oldScale, y: (pointer.y - pan.y) / oldScale };
    setZoom(newZoom);
    setPan({ x: pointer.x - pointTo.x * newScale, y: pointer.y - pointTo.y * newScale });
  }

  function handleClick(e: Konva.KonvaEventObject<MouseEvent>) {
    const pos = groupRef.current?.getRelativePointerPosition();
    if (!pos) return;

    if (activePoints.length >= 6) {
      const dx = pos.x - activePoints[0];
      const dy = pos.y - activePoints[1];
      if (Math.hypot(dx, dy) * effScale <= CLOSE_THRESHOLD_PX) {
        closeCurrentShape();
        return;
      }
    }

    if (activePoints.length === 0) {
      onActivate?.();
      // Read the modifier straight off this click's own native event — more robust than tracked
      // keydown/keyup state, which can miss a Shift/Alt held before this component had focus.
      const { shiftKey, altKey } = e.evt;
      if (regions.length === 0) {
        setActiveRegionMode("add");
      } else if (shiftKey) {
        setActiveRegionMode("add");
      } else if (altKey) {
        setActiveRegionMode("subtract");
      } else {
        // No modifier after a selection already exists: start a fresh replacement selection (matches Photoshop's lasso convention).
        setRegions([]);
        onRegionsChange([]);
        setActiveRegionMode("add");
      }
    }
    setActivePoints((pts) => [...pts, pos.x, pos.y]);
  }

  function handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>) {
    const stagePos = stageRef.current?.getPointerPosition();
    if (stagePos) cursorScreenRef.current = stagePos;
    const pos = groupRef.current?.getRelativePointerPosition();
    if (pos) setCursorImg(pos);
    setModKeys({ shift: e.evt.shiftKey, alt: e.evt.altKey });
  }

  function handleMouseLeave() {
    cursorScreenRef.current = null;
  }

  const antsContours = useMemo(() => traceRegionContours(regions, img.naturalWidth, img.naturalHeight), [regions, img]);

  const nearStart =
    activePoints.length >= 6 && !!cursorImg && Math.hypot(cursorImg.x - activePoints[0], cursorImg.y - activePoints[1]) * effScale <= CLOSE_THRESHOLD_PX;

  const strokeW = 1.5 / effScale;
  const dotR = 3.5 / effScale;

  return (
    <Stage
      ref={stageRef}
      width={containerW}
      height={containerH}
      onWheel={handleWheel}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ cursor: modKeys.shift || modKeys.alt ? "copy" : "crosshair" }}
    >
      <Layer>
        <Group ref={groupRef} x={pan.x} y={pan.y} scaleX={effScale} scaleY={effScale}>
          <KonvaImage image={img} width={img.naturalWidth} height={img.naturalHeight} opacity={regions.length > 0 ? 0.45 : 1} />

          {/* Full brightness within the current selection, dimmed everywhere else — matches the auto
              cut-out preview's look, which gets this for free from remove.bg's own alpha channel. */}
          {regions.length > 0 && <SelectionBrightnessOverlay img={img} regions={regions} />}

          {/* Marching ants around the true composited (add/subtract) selection boundary. */}
          {antsContours.map((pts, i) => (
            <Group key={i} listening={false}>
              <Line points={pts} closed stroke="#000000" strokeWidth={strokeW * 1.8} opacity={0.6} />
              <Line points={pts} closed stroke="#ffffff" strokeWidth={strokeW} dash={[6 / effScale, 4 / effScale]} dashOffset={-antsOffset / effScale} />
            </Group>
          ))}

          {/* The in-progress shape: committed points connected, plus a rubber-band line to the cursor. */}
          {activePoints.length > 0 && (
            <>
              <Line
                points={cursorImg ? [...activePoints, cursorImg.x, cursorImg.y] : activePoints}
                stroke={activeRegionMode === "subtract" ? "#e0664a" : "#ffffff"}
                strokeWidth={strokeW}
                dash={[6 / effScale, 4 / effScale]}
                listening={false}
              />
              {Array.from({ length: activePoints.length / 2 }, (_, i) => (
                <Circle key={i} x={activePoints[i * 2]} y={activePoints[i * 2 + 1]} radius={dotR} fill="#ffffff" stroke="#000000" strokeWidth={strokeW * 0.6} listening={false} />
              ))}
              <Circle
                x={activePoints[0]}
                y={activePoints[1]}
                radius={(nearStart ? dotR * 2.6 : dotR * 1.6)}
                stroke={nearStart ? "#7cd68a" : "#ffffff"}
                strokeWidth={strokeW}
                listening={false}
              />
            </>
          )}
        </Group>
      </Layer>
      <Layer listening={false}>
        {cursorImg && (modKeys.shift || modKeys.alt) && (
          <Text
            x={pan.x + cursorImg.x * effScale + 10}
            y={pan.y + cursorImg.y * effScale - 22}
            text={modKeys.shift ? "+" : "−"}
            fontSize={20}
            fontStyle="bold"
            fill={modKeys.shift ? "#7cd68a" : "#e0664a"}
            shadowColor="#000000"
            shadowBlur={3}
            shadowOpacity={0.9}
          />
        )}
      </Layer>
    </Stage>
  );
}
