import "./LinkToggle.css";

interface Props {
  linked: boolean;
  onToggle: () => void;
}

/**
 * A small chain button: closed chain = this option is matched across the ribbon's lines (a change
 * here changes every line); broken chain = each line keeps its own. Turning it on matches the other
 * lines to the one being edited.
 */
export function LinkToggle({ linked, onToggle }: Props) {
  return (
    <button
      type="button"
      className={`link-toggle ${linked ? "on" : ""}`}
      onClick={onToggle}
      aria-pressed={linked}
      title={linked ? "LINKED. Click to unlink this text line from the other lines (for this property)." : "UNLINKED. Click to link the other text lines to this line (for this property)."}
    >
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        {linked ? (
          <>
            <path d="M6.6 9.4 9.4 6.6" />
            <path d="M7.2 4.6 8.4 3.4a2.7 2.7 0 0 1 3.8 3.8l-1.2 1.2" />
            <path d="M8.8 11.4 7.6 12.6a2.7 2.7 0 0 1-3.8-3.8L5 7.6" />
          </>
        ) : (
          <>
            <path d="M7.51 4.68 8.57 3.62A2.7 2.7 0 0 1 12.38 7.43L11.32 8.49" />
            <path d="M8.49 11.32 7.43 12.38A2.7 2.7 0 0 1 3.62 8.57L4.68 7.51" />
            <path strokeWidth="1.1" d="M11.92 10.45L13.52 11.03M5.55 4.08L4.97 2.48M10.45 11.92L11.03 13.52M4.08 5.55L2.48 4.97" />
          </>
        )}
      </svg>
    </button>
  );
}
