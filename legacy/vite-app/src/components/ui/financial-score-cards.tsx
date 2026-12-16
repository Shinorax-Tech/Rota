// 21st.dev "Financial Score Cards" (designali-in/financial-score-cards), adapted for Rota:
// one friendly house score with the half-circle gauge, rolling digits and a strength pill.
// The liquid-glass card/button dependencies are swapped for Rota's pastel surface.
import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

type Score = number | null

export type Strength = "none" | "weak" | "moderate" | "strong"

const Utils = {
  easeInOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  circumference: (r: number) => 2 * Math.PI * r,
  getStrength(score: Score, max: number): Strength {
    if (score === null) return "none"
    const p = score / max
    if (p >= 0.8) return "strong"
    if (p >= 0.5) return "moderate"
    return "weak"
  },
}

// Pastel stops in Rota's palette: lavender → amber → mint, never an alarming red
const strengthColors: Record<Strength, string[]> = {
  none: ["#e5e1ee", "#c9c2d8"],
  weak: ["#ddd2ff", "#b79cff", "#9b7bff"],
  moderate: ["#fff3c4", "#ffc94d", "#f28c0f"],
  strong: ["#d5fbea", "#8ee6c7", "#14b8a6"],
}

function ScoreDisplay({ value, max, label }: { value: Score; max: number; label?: string }) {
  const digits = value === null ? [] : String(Math.floor(value)).split("")
  return (
    <div className="absolute bottom-0 w-full text-center">
      <div className="relative h-12 overflow-hidden text-4xl font-semibold">
        <div className="absolute inset-0" key={value ?? "none"}>
          {digits.map((digit, i) => (
            <span
              key={i}
              className="inline-block animate-in slide-in-from-bottom-full fill-mode-both"
              style={{ animationDelay: `${300 + i * 100}ms`, animationDuration: `${700 + i * 250}ms` }}
            >
              {digit}
            </span>
          ))}
        </div>
      </div>
      <div className="text-[11px] tracking-wide text-[#1c1626]/60 uppercase">{label ?? (value === null ? "No score yet" : `out of ${max}`)}</div>
    </div>
  )
}

function HalfCircle({ value, max }: { value: Score; max: number }) {
  const strokeRef = useRef<SVGCircleElement>(null)
  const gradId = useRef(`grad-${Math.random().toString(36).slice(2, 6)}`).current
  const radius = 45
  const distHalf = Utils.circumference(radius) / 2
  const strokeDashoffset = value !== null ? Math.min(value / max, 1) * -distHalf : -distHalf / 2
  const colorStops = strengthColors[Utils.getStrength(value, max)]

  useEffect(() => {
    strokeRef.current?.animate(
      [{ strokeDashoffset: "0", offset: 0 }, { strokeDashoffset: "0", offset: 400 / 1400 }, { strokeDashoffset: String(strokeDashoffset) }],
      { duration: 1400, easing: Utils.easeInOut, fill: "forwards" },
    )
  }, [strokeDashoffset])

  return (
    <svg className="mx-auto block h-32 w-auto max-w-full" viewBox="0 0 100 50" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
          {colorStops.map((stop, i) => (
            <stop key={i} offset={`${(100 / (colorStops.length - 1)) * i}%`} stopColor={stop} />
          ))}
        </linearGradient>
      </defs>
      <g fill="none" strokeWidth="10" transform="translate(50, 50.5)">
        <circle stroke="rgb(255 255 255 / 0.55)" r={radius} />
        <circle ref={strokeRef} stroke={`url(#${gradId})`} strokeDasharray={`${distHalf} ${distHalf}`} r={radius} />
      </g>
    </svg>
  )
}

export interface FinancialScoreProps {
  title: string
  description: React.ReactNode
  score: Score
  max?: number
  /** Friendly words for each strength, shown in the pill */
  strengthLabels?: Partial<Record<Strength, string>>
  footer?: React.ReactNode
  className?: string
}

/** One score card: title + pill, gauge, description */
export function FinancialScore({ title, description, score, max = 100, strengthLabels, footer, className }: FinancialScoreProps) {
  const strength = Utils.getStrength(score, max)
  const pill = strengthLabels?.[strength] ?? strength
  return (
    <div className={cn("blob blob-mint rounded-[1.75rem] p-5 animate-in fade-in slide-in-from-bottom-4 duration-700", className)}>
      <div className="flex items-center justify-between gap-4 pb-4">
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-semibold">{title}</span>
        {strength !== "none" && <span className="rounded-full bg-[#1c1626] px-3 py-1 text-[11px] font-semibold text-white">{pill}</span>}
      </div>
      <div className="relative mb-4">
        <HalfCircle value={score} max={max} />
        <ScoreDisplay value={score} max={max} />
      </div>
      <p className="text-center text-sm text-[#1c1626]/70">{description}</p>
      {footer}
    </div>
  )
}

export default FinancialScore
