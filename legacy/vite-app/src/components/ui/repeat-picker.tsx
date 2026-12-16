"use client";

// 21st.dev "Schedule Picker" (redrob-labs, MIT): how often something repeats, with a live
// sentence underneath that says the schedule back in words. Adapted for Rota's chores: the
// modes are Every week / Every 2 weeks / Monthly / Custom, Custom is "every N days, weeks or
// months", the weekday is a row of round day buttons, and it uses Rota's own tokens.
import * as React from "react";
import { CalendarClock, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export type RepeatMode = "weekly" | "fortnightly" | "monthly" | "custom";
export type RepeatUnit = "day" | "week" | "month";

export interface RepeatValue {
  mode: RepeatMode;
  /** 1 = Monday … 7 = Sunday */
  weekday: number;
  every: number;
  unit: RepeatUnit;
  /** Day of the month, 1–31, or 0 for the last day */
  monthDay: number;
  /** First day (yyyy-MM-dd) of an every-few-days chore */
  start: string;
}

const MODES: Array<[RepeatMode, string]> = [
  ["weekly", "Weekly"],
  ["fortnightly", "2 weeks"],
  ["monthly", "Monthly"],
  ["custom", "Custom"],
];
const UNITS: Array<[RepeatUnit, string, string]> = [
  ["day", "day", "days"],
  ["week", "week", "weeks"],
  ["month", "month", "months"],
];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const fieldLabel = "text-sm font-medium leading-none";
const control =
  "h-11 w-full rounded-xl border border-input bg-background px-3 text-base outline-none transition-colors focus:border-ring focus:ring-[3px] focus:ring-ring/30";

export interface RepeatPickerProps {
  value: RepeatValue;
  onChange: (value: RepeatValue) => void;
  /** The schedule in words, with the next date, shown live under the controls */
  summary: React.ReactNode;
  className?: string;
}

export function RepeatPicker({ value: w, onChange, summary, className }: RepeatPickerProps) {
  const gid = React.useId();
  const set = <K extends keyof RepeatValue>(k: K, v: RepeatValue[K]) => onChange({ ...w, [k]: v });
  const showWeekday = w.mode !== "custom" || w.unit === "week";
  const unitWord = (u: (typeof UNITS)[number]) => (w.every === 1 ? u[1] : u[2]);

  return (
    <div className={cn("flex w-full flex-col gap-3", className)}>
      <span id={gid} className={fieldLabel}>
        How often
      </span>

      <div role="radiogroup" aria-labelledby={gid} className="flex w-full items-center gap-1 rounded-full bg-muted p-1">
        {MODES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={w.mode === id}
            onClick={() => set("mode", id)}
            className={cn(
              "h-9 flex-1 rounded-full px-2 text-[13px] font-semibold transition-colors",
              w.mode === id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {w.mode === "custom" && (
        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Every</span>
          <div className="flex items-center gap-2">
            <div className="flex h-11 items-center rounded-xl border border-input bg-background">
              <button
                type="button"
                aria-label="Fewer"
                disabled={w.every <= 1}
                onClick={() => set("every", Math.max(1, w.every - 1))}
                className="grid h-full w-10 place-items-center text-muted-foreground disabled:opacity-40"
              >
                <Minus className="size-4" />
              </button>
              <input
                aria-label="How many"
                inputMode="numeric"
                value={w.every}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/\D/g, "").slice(0, 2));
                  set("every", Math.min(w.unit === "month" ? 12 : 60, Math.max(1, n || 1)));
                }}
                className="h-full w-10 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
              />
              <button
                type="button"
                aria-label="More"
                disabled={w.every >= (w.unit === "month" ? 12 : 60)}
                onClick={() => set("every", w.every + 1)}
                className="grid h-full w-10 place-items-center text-muted-foreground disabled:opacity-40"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <div role="radiogroup" aria-label="Days, weeks or months" className="flex flex-1 gap-1 rounded-full bg-muted p-1">
              {UNITS.map((u) => (
                <button
                  key={u[0]}
                  type="button"
                  role="radio"
                  aria-checked={w.unit === u[0]}
                  onClick={() => onChange({ ...w, unit: u[0], every: u[0] === "month" ? Math.min(w.every, 12) : w.every })}
                  className={cn(
                    "h-9 flex-1 rounded-full text-[13px] font-semibold transition-colors",
                    w.unit === u[0] ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground",
                  )}
                >
                  {unitWord(u)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showWeekday && (
        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel}>{w.mode === "monthly" ? "On the first" : "On"}</span>
          <div role="radiogroup" aria-label="Day of the week" className="flex justify-between gap-1.5">
            {DAYS.map((d, i) => {
              const on = w.weekday === i + 1;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={d}
                  onClick={() => set("weekday", i + 1)}
                  className={cn(
                    "size-10 rounded-full text-[13px] font-semibold transition-colors",
                    on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  {d.slice(0, 2)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {w.mode === "custom" && w.unit === "month" && (
        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Day of the month</span>
          <select value={w.monthDay} onChange={(e) => set("monthDay", Number(e.target.value))} className={control}>
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
                {i + 1 > 28 ? " (or the last day of shorter months)" : ""}
              </option>
            ))}
            <option value={0}>Last day of the month</option>
          </select>
        </label>
      )}

      {w.mode === "custom" && w.unit === "day" && (
        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Starting</span>
          <input type="date" value={w.start} onChange={(e) => e.target.value && set("start", e.target.value)} className={control} />
        </label>
      )}

      <p aria-live="polite" className="flex items-start gap-2 text-[13px] leading-5 text-muted-foreground">
        <CalendarClock className="mt-0.5 size-3.5 flex-none text-primary" />
        <span>{summary}</span>
      </p>
    </div>
  );
}

export default RepeatPicker;
