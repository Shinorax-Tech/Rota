// 21st.dev "KPI Stat Card" (emiralbayrak038/kpi-stat-card), adapted for Rota's admin portal:
// motion/react instead of framer-motion, plain counts (no currency), dates in en-GB,
// metrics always come from real data, and the card stretches to its container.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { animate, AnimatePresence, motion } from "motion/react";
import { ArrowDownRight, ArrowUpRight, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

export type KpiPeriod = "7D" | "30D" | "90D";

export interface KpiPeriodData {
  series: number[];
  /** Change against the period before, in percent. null when there's nothing to compare with. */
  delta: number | null;
}

export interface KpiMetric {
  key: string;
  label: string;
  format: "number" | "percent";
  aggregate: "sum" | "last" | "avg";
  tone: "emerald" | "sky" | "violet";
  data: Record<KpiPeriod, KpiPeriodData>;
}

export interface KpiStatCardProps {
  title?: string;
  metrics: KpiMetric[];
  defaultPeriod?: KpiPeriod;
  defaultMetric?: string;
  endDate?: Date;
  className?: string;
}

const PERIODS: KpiPeriod[] = ["7D", "30D", "90D"];
export const PERIOD_DAYS: Record<KpiPeriod, number> = { "7D": 7, "30D": 30, "90D": 90 };

const TONES = {
  emerald: { text: "text-emerald-500", dot: "bg-emerald-500", ring: "border-emerald-500" },
  sky: { text: "text-sky-500", dot: "bg-sky-500", ring: "border-sky-500" },
  violet: { text: "text-violet-500", dot: "bg-violet-500", ring: "border-violet-500" },
} as const;

function aggregate(series: number[], mode: KpiMetric["aggregate"]) {
  if (!series.length) return 0;
  if (mode === "last") return series[series.length - 1];
  const sum = series.reduce((a, b) => a + b, 0);
  return mode === "sum" ? sum : sum / series.length;
}

function formatValue(v: number, format: KpiMetric["format"]) {
  if (format === "percent") return `${v.toFixed(1)}%`;
  return Math.round(v).toLocaleString("en-GB");
}

function useCountUp(value: number, duration = 0.9) {
  const [display, setDisplay] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    const controls = animate(current.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        current.current = v;
        setDisplay(v);
      },
    });
    return () => controls.stop();
  }, [value, duration]);
  return display;
}

function CountUp({ value, format }: { value: number; format: KpiMetric["format"] }) {
  const v = useCountUp(value);
  return <>{formatValue(v, format)}</>;
}

function DeltaBadge({ delta, size = "sm" }: { delta: number | null; size?: "sm" | "xs" }) {
  if (delta === null)
    return (
      <span className={cn("inline-flex rounded-md bg-zinc-100 font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-400", size === "sm" ? "px-1.5 py-0.5 text-xs" : "px-1 py-px text-[10px]")}>
        new
      </span>
    );
  const up = delta >= 0;
  return (
    <motion.span
      key={delta}
      initial={{ opacity: 0, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md font-medium tabular-nums",
        size === "sm" ? "px-1.5 py-0.5 text-xs" : "px-1 py-px text-[10px]",
        up ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600",
      )}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {up ? "+" : "−"}
      {Math.abs(delta).toFixed(0)}%
    </motion.span>
  );
}

function smoothPath(pts: { x: number; y: number }[]) {
  if (!pts.length) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const W = 320;
const H = 120;
const PAD_T = 14;
const PAD_B = 6;

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white";

export function KpiStatCard({ title = "Overview", metrics, defaultPeriod = "30D", defaultMetric, endDate, className }: KpiStatCardProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [period, setPeriod] = useState<KpiPeriod>(defaultPeriod);
  const [metricKey, setMetricKey] = useState<string>(defaultMetric ?? metrics[0]?.key ?? "");
  const [hover, setHover] = useState<number | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0];
  const series = useMemo(() => metric?.data[period].series ?? [], [metric, period]);
  const tone = TONES[metric?.tone ?? "emerald"];

  const end = useMemo(() => endDate ?? new Date(), [endDate]);
  const dateAt = (i: number) => {
    const d = new Date(end);
    const step = PERIOD_DAYS[period] / Math.max(series.length, 1);
    d.setDate(d.getDate() - Math.round((series.length - 1 - i) * step));
    return d.toLocaleDateString("en-GB", { month: "short", day: "numeric" });
  };

  const points = useMemo(() => {
    if (!series.length) return [];
    const min = Math.min(...series, 0);
    const max = Math.max(...series);
    const span = max - min || 1;
    return series.map((v, i) => ({
      x: series.length > 1 ? (i / (series.length - 1)) * W : W / 2,
      y: PAD_T + (1 - (v - min) / span) * (H - PAD_T - PAD_B),
    }));
  }, [series]);

  const line = smoothPath(points);
  const area = points.length ? `${line} L ${W} ${H} L 0 ${H} Z` : "";
  const chartKey = `${metric?.key}-${period}`;

  useEffect(() => setHover(null), [chartKey]);

  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = chartRef.current?.getBoundingClientRect();
    if (!rect || series.length < 2) return;
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    setHover(Math.round(ratio * (series.length - 1)));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!series.length) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const dir = e.key === "ArrowRight" ? 1 : -1;
      setHover((h) => Math.min(Math.max((h ?? (dir > 0 ? -1 : series.length)) + dir, 0), series.length - 1));
    } else if (e.key === "Home") {
      setHover(0);
    } else if (e.key === "End") {
      setHover(series.length - 1);
    } else if (e.key === "Escape") {
      setHover(null);
    }
  };

  const hp = hover !== null ? points[hover] : null;
  const hxPct = hp ? (hp.x / W) * 100 : 0;
  const hyPct = hp ? (hp.y / H) * 100 : 0;

  if (!metric) return null;

  return (
    <div className={cn("w-full rounded-3xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-card", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-white/5">
            <BarChart3 className="h-5 w-5 text-zinc-700 dark:text-zinc-200" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-lg leading-tight font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{title}</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Last {PERIOD_DAYS[period]} days</p>
          </div>
        </div>
        <div role="tablist" aria-label="Period" className="flex shrink-0 rounded-xl border border-zinc-200 bg-zinc-100/70 p-0.5 dark:border-white/10 dark:bg-white/5">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={p === period}
              onClick={() => setPeriod(p)}
              className={cn(
                "relative rounded-[10px] px-2.5 py-1 text-xs font-medium transition-colors",
                p === period ? "text-zinc-900 dark:text-zinc-50" : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200",
                focusRing,
              )}
            >
              {p === period && (
                <motion.span
                  layoutId={`${uid}-period`}
                  className="absolute inset-0 rounded-[10px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_2px_6px_-2px_rgba(0,0,0,0.08)] dark:bg-card"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative tabular-nums">{p}</span>
            </button>
          ))}
        </div>
      </div>

      <div role="tablist" aria-label="Metric" className="mt-4 grid grid-cols-3 gap-2">
        {metrics.map((m) => {
          const d = m.data[period];
          const active = m.key === metric.key;
          const t = TONES[m.tone];
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMetricKey(m.key)}
              className={cn(
                "relative min-w-0 rounded-2xl border px-2.5 py-2.5 text-left transition-colors",
                active ? "border-zinc-200 dark:border-white/10" : "border-transparent hover:bg-zinc-50 dark:hover:bg-white/5",
                focusRing,
              )}
            >
              {active && (
                <motion.span
                  layoutId={`${uid}-metric`}
                  className="absolute inset-0 rounded-2xl bg-zinc-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:bg-white/5"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <span className="relative flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", t.dot)} />
                <span className="truncate">{m.label}</span>
              </span>
              <span className="relative mt-1 block truncate text-[15px] font-semibold tracking-tight text-zinc-900 tabular-nums dark:text-zinc-50">
                <CountUp value={aggregate(d.series, m.aggregate)} format={m.format} />
              </span>
              <span className="relative mt-1 block">
                <DeltaBadge delta={d.delta} size="xs" />
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 rounded-2xl border border-zinc-200/70 p-3 dark:border-white/10">
        <div className="flex h-5 items-center justify-between">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{metric.label} per day</span>
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500">vs previous {PERIOD_DAYS[period]} days</span>
        </div>

        <div
          ref={chartRef}
          tabIndex={0}
          role="img"
          aria-label={`${metric.label} over the last ${PERIOD_DAYS[period]} days. Use arrow keys to inspect values.`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          className={cn("relative mt-2 h-[120px] w-full cursor-crosshair touch-none rounded-lg", tone.text, focusRing)}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
                <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
              </linearGradient>
              <clipPath id={`${uid}-reveal`}>
                <motion.rect
                  key={`clip-${chartKey}`}
                  x={-4}
                  y={-10}
                  height={H + 20}
                  initial={{ width: 0 }}
                  animate={{ width: W + 8 }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                />
              </clipPath>
            </defs>
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1={0} x2={W} y1={H * g} y2={H * g} strokeDasharray="3 5" vectorEffect="non-scaling-stroke" className="stroke-zinc-200 dark:stroke-white/10" />
            ))}
            <motion.path
              key={`area-${chartKey}`}
              d={area}
              fill={`url(#${uid}-fill)`}
              clipPath={`url(#${uid}-reveal)`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.15 }}
            />
            <path
              key={`line-${chartKey}`}
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              clipPath={`url(#${uid}-reveal)`}
            />
          </svg>

          <AnimatePresence>
            {hp && hover !== null && (
              <motion.div
                key="crosshair"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                className="pointer-events-none absolute inset-0"
              >
                <div className="absolute top-0 bottom-0 w-px bg-zinc-300 dark:bg-white/20" style={{ left: `${hxPct}%` }} />
                <div
                  className={cn("absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white dark:bg-card", tone.ring)}
                  style={{ left: `${hxPct}%`, top: `${hyPct}%` }}
                />
                <div
                  className="absolute -translate-x-1/2 rounded-lg border border-zinc-200 bg-white/95 px-2 py-1 whitespace-nowrap shadow-[0_4px_16px_-4px_rgba(0,0,0,0.14)] backdrop-blur dark:border-white/10 dark:bg-popover/95"
                  style={{
                    left: `${Math.min(Math.max(hxPct, 16), 84)}%`,
                    top: hyPct < 50 ? undefined : 0,
                    bottom: hyPct < 50 ? 0 : undefined,
                  }}
                >
                  <p className="text-[10px] leading-3 text-zinc-400 dark:text-zinc-500">{dateAt(hover)}</p>
                  <p className="text-xs font-semibold text-zinc-900 tabular-nums dark:text-zinc-50">{formatValue(series[hover], metric.format)}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-2 flex justify-between text-[10px] text-zinc-400 tabular-nums dark:text-zinc-500">
          <span>{dateAt(0)}</span>
          <span>{dateAt(Math.floor((series.length - 1) / 2))}</span>
          <span>{dateAt(series.length - 1)}</span>
        </div>
      </div>
    </div>
  );
}

export default KpiStatCard;
