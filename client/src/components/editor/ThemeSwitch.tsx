import { Icon } from "../Icon";
import { useThemeToggle } from "../../lib/useThemeToggle";
import "./ThemeSwitch.css";

/** A left/right toggle switch for light/dark mode, labeled by a single icon rather than sun/moon glyphs inside the track. */
export function ThemeSwitch() {
  const { theme, toggle } = useThemeToggle();
  const isDark = theme === "dark";
  return (
    <div className="theme-switch-wrap">
      <Icon name="darkmode_lightmode" size={15} />
      <button
        type="button"
        className={`theme-switch ${isDark ? "dark" : ""}`}
        onClick={toggle}
        title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      >
        <span className="theme-switch-thumb" />
      </button>
    </div>
  );
}
