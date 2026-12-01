import type { ResolutionScore } from "../../lib/imageResolutions";
import "./ResolutionScoreIcon.css";

const DASHES = 5;

/**
 * Five stacked dashes, filled from the bottom up: one dark dash is the lowest resolution in the
 * set, all five is the highest. Stretches to the height of the thumbnail it sits beside.
 */
export function ResolutionScoreIcon({ score, resolution, selected }: { score?: ResolutionScore; resolution?: string; selected?: boolean }) {
  if (!score) return <span className="res-score res-score-empty" aria-hidden="true" />;
  return (
    <svg
      className={`res-score ${selected ? "selected" : ""}`}
      viewBox="0 0 20 62"
      preserveAspectRatio="none"
      role="img"
      aria-label={`Resolution rating ${score} of 5`}
    >
      <title>{`Resolution ${score} of 5${resolution ? ` (${resolution})` : ""} compared with this movie's other images`}</title>
      {Array.from({ length: DASHES }, (_, i) => (
        <rect key={i} className={DASHES - i <= score ? "on" : "off"} x="0" y={i * 13} width="20" height="10" rx="3.5" />
      ))}
    </svg>
  );
}
