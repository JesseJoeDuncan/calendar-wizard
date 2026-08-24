import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { dropdownLabel } from "../lib/calendarLabel";
import type { CalendarSummary } from "../types/calendar";
import { Icon } from "./Icon";
import "./SplashScreen.css";

const SPLASH_SHOWN_KEY = "calendarWizard.splashShown";

/** The app's landing pop-up, shown once per browser session before any calendar is opened. */
export function SplashScreen() {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(() => !sessionStorage.getItem(SPLASH_SHOWN_KEY));
  const [summaries, setSummaries] = useState<CalendarSummary[]>([]);
  const [openListOpen, setOpenListOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    api
      .listCalendars()
      .then((r) => setSummaries(r.calendars))
      .catch(() => {});
  }, [visible]);

  function dismiss() {
    sessionStorage.setItem(SPLASH_SHOWN_KEY, "1");
    setVisible(false);
  }

  function handleOpen(id: string) {
    dismiss();
    navigate(`/edit/${id}`);
  }

  if (!visible) return null;

  return (
    <div className="splash-overlay">
      <div className="splash-panel">
        <div className="splash-titlebar" />
        <div className="splash-body">
          <img className="splash-logo" src="/assets/logos/CalWiz_LOGO.png" alt="Calendar Wizard" />
          <h1 className="splash-wordmark">Calendar Wizard</h1>
          <div className="splash-buttons">
            <button type="button" className="splash-btn" onClick={dismiss}>
              <Icon name="add_movie_card" size={22} />
              Create New Calendar
            </button>
            <div className="splash-open-wrap">
              <button type="button" className="splash-btn" onClick={() => setOpenListOpen((o) => !o)} disabled={summaries.length === 0}>
                <Icon name="open_file" size={22} />
                Open Existing Calendar
              </button>
              {openListOpen && (
                <div className="splash-open-list">
                  {summaries.map((s) => (
                    <button key={s.id} type="button" className="splash-open-item" onClick={() => handleOpen(s.id)}>
                      {dropdownLabel(s, summaries)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
