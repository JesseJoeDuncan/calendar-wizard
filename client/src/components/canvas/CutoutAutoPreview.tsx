import { useEffect, useMemo, useState } from "react";
import { Group, Image as KonvaImage, Layer, Line, Stage } from "react-konva";
import { seedRegionsFromAlphaImage } from "../../lib/cutoutCompositing";

interface Props {
  /** The original, full-color source image — shown darkened behind the cutout. */
  bgImg: HTMLImageElement;
  /** The remove.bg result — may not share bgImg's exact pixel dimensions (their free tier can downscale), but always shares its aspect ratio, so it's stretched to bgImg's size below to stay pixel-aligned. */
  fgImg: HTMLImageElement;
  containerW: number;
  containerH: number;
}

/** remove.bg's alpha-cutout result has no polygon data the way the manual lasso tool does, so its marching ants are traced from the raster alpha channel instead. */
export function CutoutAutoPreview({ bgImg, fgImg, containerW, containerH }: Props) {
  const [contours, setContours] = useState<number[][]>([]);
  const [antsOffset, setAntsOffset] = useState(0);

  useEffect(() => {
    const regions = seedRegionsFromAlphaImage(fgImg, bgImg.naturalWidth, bgImg.naturalHeight, 400);
    setContours(regions.map((r) => r.points));
  }, [fgImg, bgImg]);

  useEffect(() => {
    let raf: number;
    const tick = () => {
      setAntsOffset((o) => (o + 0.4) % 16);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const baseScale = useMemo(
    () => Math.min((containerW * 0.95) / bgImg.naturalWidth, (containerH * 0.95) / bgImg.naturalHeight),
    [containerW, containerH, bgImg]
  );
  const panX = (containerW - bgImg.naturalWidth * baseScale) / 2;
  const panY = (containerH - bgImg.naturalHeight * baseScale) / 2;
  const strokeW = 1.5 / baseScale;

  return (
    <Stage width={containerW} height={containerH} listening={false}>
      <Layer>
        <Group x={panX} y={panY} scaleX={baseScale} scaleY={baseScale}>
          <KonvaImage image={bgImg} width={bgImg.naturalWidth} height={bgImg.naturalHeight} opacity={0.45} />
          <KonvaImage image={fgImg} width={bgImg.naturalWidth} height={bgImg.naturalHeight} />
          {contours.map((pts, i) => (
            <Group key={i}>
              <Line points={pts} closed stroke="#000000" strokeWidth={strokeW * 1.8} opacity={0.6} />
              <Line points={pts} closed stroke="#ffffff" strokeWidth={strokeW} dash={[6 / baseScale, 4 / baseScale]} dashOffset={-antsOffset / baseScale} />
            </Group>
          ))}
        </Group>
      </Layer>
    </Stage>
  );
}
