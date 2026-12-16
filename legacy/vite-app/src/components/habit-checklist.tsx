"use client";

import { useMemo, useRef, useState, type ComponentType } from "react";
// 21st.dev "Habit Checklist" (emiralbayrak038/habit-checklist), adapted for Rota as the
// shared shopping list: controlled items, a quick-add field and one-tap chips.
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { BookOpen, CalendarCheck, GlassWater, PersonStanding, Plus, Sun, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "violet" | "sky" | "amber" | "rose" | "emerald";

export interface Habit {
  id: string;
  label: string;
  meta: string;
  icon: ComponentType<{ className?: string }>;
  tone: Tone;
  /** When set, the habit is counted (e.g. 8 glasses) and completes when count reaches target. */
  target?: number;
  count?: number;
  done?: boolean;
}

const TONES: Record<Tone, { tile: string; fill: string; bar: string }> = {
  violet: {
    tile: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400",
    fill: "border-violet-500 bg-violet-500 dark:border-violet-400 dark:bg-violet-400",
    bar: "bg-violet-500 dark:bg-violet-400",
  },
  sky: {
    tile: "bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400",
    fill: "border-sky-500 bg-sky-500 dark:border-sky-400 dark:bg-sky-400",
    bar: "bg-sky-500 dark:bg-sky-400",
  },
  amber: {
    tile: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
    fill: "border-amber-500 bg-amber-500 dark:border-amber-400 dark:bg-amber-400",
    bar: "bg-amber-500 dark:bg-amber-400",
  },
  rose: {
    tile: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
    fill: "border-rose-500 bg-rose-500 dark:border-rose-400 dark:bg-rose-400",
    bar: "bg-rose-500 dark:bg-rose-400",
  },
  emerald: {
    tile: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
    fill: "border-emerald-500 bg-emerald-500 dark:border-emerald-400 dark:bg-emerald-400",
    bar: "bg-emerald-500 dark:bg-emerald-400",
  },
};

const DEFAULT_HABITS: Habit[] = [
  { id: "plan", label: "Plan a day", meta: "08:00 · 5 min", icon: CalendarCheck, tone: "violet", done: true },
  { id: "water", label: "Drink water", meta: "Glasses", icon: GlassWater, tone: "sky", target: 8, count: 3 },
  { id: "sun", label: "Get sunlight", meta: "10 min outside", icon: Sun, tone: "amber" },
  { id: "read", label: "Read 20 pages", meta: "The Creative Act", icon: BookOpen, tone: "rose", done: true },
  { id: "stretch", label: "Stretch", meta: "Evening · 12 min", icon: PersonStanding, tone: "emerald" },
];

const BURST_COLORS = ["#a78bfa", "#38bdf8", "#fbbf24", "#fb7185", "#34d399", "#f472b6"];

function Burst({ seed }: { seed: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2 + (seed % 7) * 0.13;
        const dist = 46 + ((i * 37 + seed * 11) % 40);
        return {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          color: BURST_COLORS[i % BURST_COLORS.length],
          size: i % 3 === 0 ? 7 : 5,
          round: i % 2 === 0,
          rotate: (i * 47) % 360,
        };
      }),
    [seed],
  );
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
      {pieces.map((p, i) => (
        <motion.span
          key={i}
          className={cn("absolute", p.round ? "rounded-full" : "rounded-[2px]")}
          style={{ width: p.size, height: p.size, backgroundColor: p.color, marginLeft: -p.size / 2, marginTop: -p.size / 2 }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: p.y, scale: [0, 1.2, 0.9], opacity: [1, 1, 0], rotate: p.rotate }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      ))}
    </span>
  );
}

function CheckCircle({ checked, tone }: { checked: boolean; tone: Tone }) {
  return (
    <motion.span
      className={cn(
        "relative grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors duration-200",
        checked ? TONES[tone].fill : "border-dashed border-zinc-300 dark:border-zinc-600",
      )}
      animate={checked ? { scale: [1, 0.82, 1.12, 1] } : { scale: 1 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
        <motion.path
          d="M5 12.5l4.5 4.5L19 7.5"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-white dark:text-zinc-900"
          initial={false}
          strokeDasharray={20}
          animate={{ strokeDashoffset: checked ? 0 : 20, opacity: checked ? 1 : 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 20, delay: checked ? 0.08 : 0 }}
        />
      </svg>
    </motion.span>
  );
}

export interface HabitChecklistProps {
  title?: string;
  dateLabel?: string;
  habits?: Habit[];
  /** Text in the pill top right */
  badge?: string;
  onToggle?: (id: string, done: boolean) => void;
  onAdd?: (label: string) => void;
  /** Removes everything that is ticked */
  onClearDone?: () => void;
  /** One-tap suggestions under the field */
  chips?: string[];
  placeholder?: string;
  emptyText?: string;
  className?: string;
}

export function HabitChecklist({
  title = "Today",
  dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", month: "short", day: "numeric" }),
  habits = DEFAULT_HABITS,
  badge,
  onToggle,
  onAdd,
  onClearDone,
  chips = [],
  placeholder = "Add something",
  emptyText = "Nothing here yet.",
  className,
}: HabitChecklistProps) {
  const [draft, setDraft] = useState("");
  const [burst, setBurst] = useState(0);
  const celebrated = useRef(habits.length > 0 && habits.every((h) => h.done));

  const doneCount = habits.filter((h) => h.done).length;
  const allDone = doneCount === habits.length && habits.length > 0;
  if (allDone && !celebrated.current) {
    celebrated.current = true;
    setBurst((b) => b + 1);
  } else if (!allDone && celebrated.current) celebrated.current = false;

  // Open items first (newest on top), bought ones sink to the bottom
  const sorted = useMemo(() => [...habits.filter((h) => !h.done), ...habits.filter((h) => h.done)], [habits]);
  const onList = new Set(habits.filter((h) => !h.done).map((h) => h.label.toLowerCase()));
  const freeChips = chips.filter((c) => !onList.has(c.toLowerCase()));

  const add = (label: string) => {
    const v = label.trim();
    if (!v) return;
    onAdd?.(v);
    setDraft("");
  };

  return (
    <div
      className={cn(
        "relative w-full rounded-[1.75rem] border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-card",
        className,
      )}
    >
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">{dateLabel}</p>
          <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{title}</h3>
        </div>
        <div className="relative">
          <motion.div
            key={badge}
            initial={{ scale: 0.85 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 15 }}
            className={cn(
              "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              allDone ? "bg-[#1c1626] text-white dark:bg-[#c4b5fd] dark:text-[#150f1f]" : "bg-[#fff3c4] text-[#8a5300]",
            )}
          >
            {badge}
          </motion.div>
          <AnimatePresence>{burst > 0 && allDone && <Burst key={burst} seed={burst} />}</AnimatePresence>
        </div>
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(draft);
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={60}
          placeholder={placeholder}
          enterKeyHint="done"
          className="h-11 min-w-0 flex-1 rounded-full border border-zinc-200 bg-zinc-50 px-4 text-base outline-none focus:border-[#b79cff] focus:ring-2 focus:ring-[#b79cff]/30 dark:border-white/10 dark:bg-white/5"
        />
        <motion.button
          type="submit"
          whileTap={{ scale: 0.9 }}
          aria-label="Add"
          disabled={!draft.trim()}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-[#ffc94d] text-[#1c1626] disabled:opacity-40"
        >
          <Plus className="h-5 w-5" />
        </motion.button>
      </form>

      {freeChips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {freeChips.map((c) => (
            <motion.button
              key={c}
              type="button"
              layout
              whileTap={{ scale: 0.92 }}
              onClick={() => add(c)}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors active:bg-zinc-100 dark:border-white/10 dark:bg-card dark:text-zinc-300 dark:active:bg-white/10"
            >
              + {c}
            </motion.button>
          ))}
        </div>
      )}

      {habits.length > 0 && (
        <div className="mt-4 rounded-2xl bg-zinc-50 p-3 dark:bg-white/5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500 dark:text-zinc-400">
              <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{doneCount}</span> of {habits.length} in the basket
            </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={allDone ? "all" : "left"}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className={cn(allDone ? "font-medium text-emerald-600" : "text-zinc-400 dark:text-zinc-500")}
              >
                {allDone ? "All got" : `${habits.length - doneCount} to get`}
              </motion.span>
            </AnimatePresence>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200/80 dark:bg-white/10">
            <motion.span
              className="block h-full rounded-full bg-gradient-to-r from-[#b79cff] to-[#ffc94d]"
              initial={false}
              animate={{ width: `${(doneCount / habits.length) * 100}%` }}
              transition={{ type: "spring", stiffness: 140, damping: 20 }}
            />
          </div>
        </div>
      )}

      {habits.length === 0 && <p className="mt-4 text-sm text-zinc-400 dark:text-zinc-500">{emptyText}</p>}

      <LayoutGroup>
        <ul className="mt-3 space-y-1">
          {sorted.map((h) => {
            const Icon = h.icon;
            const tone = TONES[h.tone];
            return (
              <motion.li
                key={h.id}
                layout
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="group flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-zinc-50 dark:hover:bg-white/5"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={!!h.done}
                  aria-label={h.label}
                  onClick={() => onToggle?.(h.id, !h.done)}
                  className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 focus-visible:ring-offset-2"
                >
                  <CheckCircle checked={!!h.done} tone={h.tone} />
                </button>
                <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl transition-opacity", tone.tile, h.done && "opacity-50")}>
                  <Icon className="h-4 w-4" />
                </span>
                <button type="button" tabIndex={-1} onClick={() => onToggle?.(h.id, !h.done)} className="min-w-0 flex-1 text-left">
                  <span className="relative inline-block max-w-full">
                    <span className={cn("block truncate text-sm font-medium transition-colors duration-300", h.done ? "text-zinc-400 dark:text-zinc-500" : "text-zinc-800 dark:text-zinc-100")}>
                      {h.label}
                    </span>
                    <motion.span
                      aria-hidden
                      className="absolute left-0 top-1/2 h-px w-full origin-left bg-zinc-400 dark:bg-zinc-500"
                      initial={false}
                      animate={{ scaleX: h.done ? 1 : 0 }}
                      transition={{ duration: 0.3, ease: [0.65, 0, 0.35, 1] }}
                    />
                  </span>
                  <span className="block truncate text-[11px] text-zinc-400 dark:text-zinc-500">{h.meta}</span>
                </button>
              </motion.li>
            );
          })}
        </ul>
      </LayoutGroup>

      {doneCount > 0 && onClearDone && (
        <button
          type="button"
          onClick={onClearDone}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-zinc-200 py-2.5 text-xs font-medium text-zinc-500 active:bg-zinc-50 dark:border-white/10 dark:text-zinc-400 dark:active:bg-white/5"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear {doneCount} bought
        </button>
      )}
    </div>
  );
}

export default HabitChecklist;
