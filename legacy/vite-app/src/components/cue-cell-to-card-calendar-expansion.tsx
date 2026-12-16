"use client";

/**
 * Cue Foundations · Cell-to-Card Calendar Expansion (cue175, via 21st.dev)
 * ────────────────────────────────────────────
 * Adapted for Rota: a real month grid (Monday first) that fills the phone width,
 * kept in the component's own light theme. Tapping a day runs the original FLIP
 * animation from the cell into a centred card; the card's content is React
 * (passed in via renderCard) instead of innerHTML, so checkboxes work inside it.
 * The weekday tabs and theme toggle are replaced by a month switcher.
 * The component's CSS is scoped under .cue-cal so it no longer touches <body>.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { addDays, addMonths, format, isSameDay, isSameMonth, startOfISOWeek, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";

export type CueDayInfo = {
  /** Icon shown in the top of the cell (the original shows an app logo here) */
  icon: ReactNode;
  /** Corner dot: amber = you still have something open that day, lavender = the rest */
  dot: "amber" | "lavender";
};

type Props = {
  month: Date;
  onMonthChange: (month: Date) => void;
  /** Lookup by yyyy-MM-dd */
  info: (date: Date) => CueDayInfo | undefined;
  onSelect?: (date: Date) => void;
  /** Title + body of the expanded card */
  renderCard: (date: Date) => { icon?: ReactNode; title: ReactNode; body: ReactNode };
};

const HEADERS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export default function PremiumCalendar({ month, onMonthChange, info, onSelect, renderCard }: Props) {
  const [openDate, setOpenDate] = useState<Date | null>(null);
  const [active, setActive] = useState(false);
  const [read, setRead] = useState<Set<string>>(() => new Set());

  const cardRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const lastRectRef = useRef<DOMRect | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openingRef = useRef(false);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const gridStart = startOfISOWeek(startOfMonth(month));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  // Drop a trailing week that is entirely next month
  const visible = isSameMonth(cells[35], month) ? cells : cells.slice(0, 35);
  const today = new Date();

  const openCard = (cellEl: HTMLElement, date: Date) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    lastRectRef.current = cellEl.getBoundingClientRect();
    openingRef.current = true;
    setRead((r) => new Set(r).add(format(date, "yyyy-MM-dd")));
    onSelect?.(date);
    setActive(false);
    setOpenDate(date);
  };

  // FLIP: start at the cell's rect, then grow to the centred card once content is measured
  useLayoutEffect(() => {
    const card = cardRef.current;
    const inner = innerRef.current;
    const rect = lastRectRef.current;
    if (!openingRef.current || !openDate || !card || !inner || !rect) return;
    openingRef.current = false;

    card.style.transition = "none";
    card.style.top = `${rect.top}px`;
    card.style.left = `${rect.left}px`;
    card.style.width = `${rect.width}px`;
    card.style.height = `${rect.height}px`;
    card.style.opacity = "1";

    const finalW = Math.min(340, window.innerWidth - 32);
    inner.style.width = `${finalW}px`;
    const finalH = Math.min(inner.scrollHeight + 2, window.innerHeight * 0.75);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        card.style.transition = "all 0.6s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.4s";
        card.style.top = `${(window.innerHeight - finalH) / 2}px`;
        card.style.left = `${(window.innerWidth - finalW) / 2}px`;
        card.style.width = `${finalW}px`;
        card.style.height = `${finalH}px`;
        setActive(true);
      });
    });
  }, [openDate]);

  const closeCard = () => {
    const card = cardRef.current;
    setActive(false);
    if (card && lastRectRef.current) {
      const r = lastRectRef.current;
      card.style.transition = "all 0.5s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.4s";
      card.style.top = `${r.top}px`;
      card.style.left = `${r.left}px`;
      card.style.width = `${r.width}px`;
      card.style.height = `${r.height}px`;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      if (cardRef.current) cardRef.current.style.opacity = "0";
      setOpenDate(null);
    }, 500);
  };

  const content = openDate ? renderCard(openDate) : null;

  return (
    <>
      <style>{CSS}</style>

      <div className="cue-cal light">
        <div className="cal-navbar">
          <button className="cal-round" aria-label="Previous month" onClick={() => onMonthChange(addMonths(month, -1))}>
            <ChevronLeft size={18} />
          </button>
          <button className="cal-month" onClick={() => onMonthChange(startOfMonth(new Date()))}>
            <span className="m">{format(month, "MMMM")}</span> <span className="y">{format(month, "yyyy")}</span>
          </button>
          <button className="cal-round" aria-label="Next month" onClick={() => onMonthChange(addMonths(month, 1))}>
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="cal-header-row">
          {HEADERS.map((h, i) => (
            <div key={i} className="cal-header">{h}</div>
          ))}
        </div>

        <div className="cal-grid">
          {visible.map((date, i) => {
            const inMonth = isSameMonth(date, month);
            const d = inMonth ? info(date) : undefined;
            const k = format(date, "yyyy-MM-dd");
            const classes = [
              "cal-cell",
              inMonth ? "" : "outside",
              isSameDay(date, today) ? "active-day" : "",
              d ? "has-event" : "",
            ].filter(Boolean).join(" ");

            return (
              <button
                key={`${format(month, "yyyy-MM")}-${i}`}
                className={classes}
                style={{ animationDelay: `${i * 0.015}s` }}
                onClick={(e) => openCard(e.currentTarget, date)}
                aria-label={format(date, "EEEE d MMMM")}
              >
                {inMonth && <span className="day-num">{format(date, "d")}</span>}
                {d && (
                  <>
                    <span className="icon-slot">{d.icon}</span>
                    <span className={`dot ${d.dot}${read.has(k) ? " read" : ""}`} />
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {createPortal(
        <>
          <div className={`cue-cal-overlay${active ? " active" : ""}`} onClick={closeCard} />
          <div ref={cardRef} className={`cue-cal-card light${active ? " active" : ""}`}>
            <div ref={innerRef} className="expand-wrapper">
              <div className="expand-header">
                {content?.icon && <div className="expand-icon">{content.icon}</div>}
                <div className="expand-title">{content?.title}</div>
                <button className="close-btn" onClick={closeCard} aria-label="Close">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} width={14} height={14}>
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="expand-body">{content?.body}</div>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

const CSS = `
  /* Cue's light-theme variables, scoped to the calendar */
  .cue-cal, .cue-cal-card, .cue-cal-overlay {
    --bg-color: #f2f2f7; --text-primary: #111111; --text-secondary: #666666; --text-muted: #999999;
    --cell-bg: #ffffff; --cell-hover: #fafafa; --cell-border: rgba(0,0,0,0.04); --cell-border-hover: rgba(0,0,0,0.1);
    --cell-shadow-hover: 0 12px 24px rgba(0,0,0,0.08);
    --header-bg: #e5e5ea; --header-active-bg: #ffffff;
    --icon-color: #111111;
    --card-bg: #ffffff; --card-border: rgba(0,0,0,0.08);
    --card-shadow: 0 30px 60px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.8);
    --overlay-bg: rgba(255,255,255,0.6);
    --btn-bg: rgba(0,0,0,0.05); --btn-hover-bg: rgba(0,0,0,0.1);
  }
  /* Rota dark mode: Cue's dark palette with Rota's purple-tinted surfaces */
  .dark .cue-cal, .dark .cue-cal-card, .dark .cue-cal-overlay {
    --bg-color: #19131f; --text-primary: #f4f1fa; --text-secondary: #a69cb6; --text-muted: #7d7389;
    --cell-bg: #241c2e; --cell-hover: #2a2136; --cell-border: rgba(255,255,255,0.05); --cell-border-hover: rgba(255,255,255,0.14);
    --cell-shadow-hover: 0 12px 24px rgba(0,0,0,0.4);
    --header-bg: #241c2e; --header-active-bg: #33293f;
    --icon-color: #f4f1fa;
    --card-bg: #1d1626; --card-border: rgba(255,255,255,0.08);
    --card-shadow: 0 30px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.06);
    --overlay-bg: rgba(13,10,20,0.6);
    --btn-bg: rgba(255,255,255,0.06); --btn-hover-bg: rgba(255,255,255,0.12);
  }
  .cue-cal {
    display: flex; flex-direction: column; gap: 6px; width: 100%;
    background: var(--bg-color); color: var(--text-primary);
    font-family: 'Inter', system-ui, sans-serif;
    border-radius: 28px; padding: 14px 12px 16px;
  }
  .cue-cal .cal-navbar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .cue-cal .cal-round {
    width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%;
    display: grid; place-items: center; color: var(--text-primary);
    background: var(--cell-bg); border: 1px solid var(--cell-border);
    transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s;
  }
  .cue-cal .cal-round:hover { transform: scale(1.06); box-shadow: var(--cell-shadow-hover); }
  .cue-cal .cal-month {
    flex: 1; height: 40px; border-radius: 20px; background: var(--header-bg);
    border: 1px solid transparent; color: var(--text-primary); font-size: 14px;
  }
  .cue-cal .cal-month .m { font-weight: 600; }
  .cue-cal .cal-month .y { font-weight: 400; color: var(--text-secondary); }

  .cue-cal .cal-header-row, .cue-cal .cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 48px)); gap: 6px; justify-content: center; }
  .cue-cal .cal-header {
    height: 28px; background-color: var(--header-bg); border-radius: 14px;
    display: flex; align-items: center; justify-content: center;
    font-size: 10px; font-weight: 600; color: var(--text-muted);
    text-transform: uppercase; letter-spacing: 0.5px;
  }

  .cue-cal .cal-cell {
    aspect-ratio: 1; width: 100%;
    background-color: var(--cell-bg); border-radius: 12px;
    display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
    padding: 0 0 5px; box-sizing: border-box; position: relative;
    border: 1px solid var(--cell-border);
    transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.3s, border 0.3s, box-shadow 0.3s;
    animation: cueFadeScale 0.4s cubic-bezier(0.22, 1, 0.36, 1) backwards;
    -webkit-tap-highlight-color: transparent;
  }
  @keyframes cueFadeScale {
    0%   { opacity: 0; transform: scale(0.9) translateY(4px); }
    100% { opacity: 1; transform: scale(1)   translateY(0);   }
  }
  .cue-cal .cal-cell:hover { background-color: var(--cell-hover); }
  .cue-cal .cal-cell.has-event:hover {
    transform: scale(1.1); z-index: 10;
    border: 1px solid var(--cell-border-hover); box-shadow: var(--cell-shadow-hover);
  }
  .cue-cal .cal-cell.outside { background-color: transparent; border-color: transparent; pointer-events: none; }

  .cue-cal .day-num { font-size: 10.5px; color: var(--text-secondary); font-weight: 500; line-height: 1; transition: color 0.3s; }
  .cue-cal .cal-cell.active-day { border: 1.5px solid #b79cff; }
  .cue-cal .cal-cell.active-day .day-num { color: var(--text-primary); font-weight: 700; font-size: 12px; }

  .cue-cal .icon-slot {
    position: absolute; top: 13%; left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; justify-content: center;
    width: 42%; height: 42%; pointer-events: none; color: var(--icon-color);
  }
  .cue-cal .icon-slot svg { width: 100%; height: 100%; }

  .cue-cal .dot {
    position: absolute; top: -1px; right: -1px;
    width: 6px; height: 6px; border-radius: 50%; z-index: 5;
    transition: opacity 0.3s ease, transform 0.3s ease;
  }
  .cue-cal .dot.read { opacity: 0; transform: scale(0); }
  .cue-cal .dot.lavender { background-color: #9b7bff; }
  .cue-cal .dot.amber { background-color: #f28c0f; }

  .cue-cal-overlay {
    position: fixed; inset: 0; background: var(--overlay-bg);
    backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
    opacity: 0; pointer-events: none; transition: opacity 0.4s ease; z-index: 100;
  }
  .cue-cal-overlay.active { opacity: 1; pointer-events: all; }

  .cue-cal-card {
    position: fixed; background-color: var(--card-bg);
    border: 1px solid var(--card-border); box-shadow: var(--card-shadow);
    border-radius: 12px; overflow: hidden; z-index: 101;
    opacity: 0; pointer-events: none;
    transition: all 0.5s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.4s;
    color: var(--text-primary); font-family: 'Inter', system-ui, sans-serif;
  }
  .cue-cal-card.active { opacity: 1; pointer-events: all; border-radius: 20px; overflow-y: auto; scrollbar-width: none; }
  .cue-cal-card .expand-wrapper { display: flex; flex-direction: column; opacity: 0; transition: opacity 0.3s ease; }
  .cue-cal-card.active .expand-wrapper { opacity: 1; transition-delay: 0.15s; }
  .cue-cal-card .expand-header { display: flex; align-items: center; gap: 14px; padding: 20px 20px 16px 20px; border-bottom: 1px solid var(--cell-border); }
  .cue-cal-card .expand-icon { width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; color: var(--icon-color); }
  .cue-cal-card .expand-title { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; color: var(--text-primary); letter-spacing: -0.2px; }
  .cue-cal-card .close-btn {
    background: var(--btn-bg); border: none; color: var(--text-secondary);
    width: 28px; height: 28px; flex-shrink: 0; padding: 0; cursor: pointer;
    display: flex; align-items: center; justify-content: center; border-radius: 50%; transition: all 0.2s;
  }
  .cue-cal-card .close-btn:hover { background: var(--btn-hover-bg); color: var(--text-primary); transform: scale(1.1); }
  .cue-cal-card .expand-body { padding: 4px 20px 16px; font-size: 13px; color: var(--text-secondary); line-height: 1.6; }
`;
