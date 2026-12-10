"use client"

// 21st.dev "Preferences Card" (ssych ui): a settings register of icon tiles, a title over a
// one-line hint, and rows that push a detail panel in from the right while the list slides
// out to the left, with a back button at the top of the panel.
// Adapted for Rota's flat menu: rows come in labelled groups, sizes suit a phone, the chevron
// always shows (there is no hover on a touchscreen), a row can carry a badge or simply run
// an action, danger rows are red, and the open panel is controlled from outside so a
// notification can open the menu straight on "Join requests".
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ComponentType, ReactNode } from "react"

import { cn } from "@/lib/utils"

const EASE = [0.16, 1, 0.3, 1] as const

export type PreferenceRow = {
  id: string
  icon: ComponentType<{ className?: string; strokeWidth?: number }>
  title: string
  /** one-line, action-first hint sitting under the title */
  hint?: string
  /** a panel pushed in when the row is tapped */
  detail?: ReactNode
  /** or a plain action, for rows without a panel */
  onSelect?: () => void
  /** drawn before the chevron, e.g. a count */
  badge?: ReactNode
  tone?: "default" | "danger"
}

export type PreferenceGroup = { label?: string; rows: PreferenceRow[] }

export default function PreferencesCard({
  groups,
  active,
  onActiveChange,
  header,
  className,
}: {
  groups: PreferenceGroup[]
  /** id of the row whose panel is open, or null for the list */
  active: string | null
  onActiveChange: (id: string | null) => void
  /** shown above the groups on the list view */
  header?: ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()
  const activeRow = groups.flatMap((g) => g.rows).find((r) => r.id === active && r.detail)
  const slide = reduced ? { duration: 0 } : { duration: 0.35, ease: EASE }
  const dx = reduced ? 0 : 28

  return (
    <div className={cn("relative w-full overflow-x-hidden", className)}>
      <AnimatePresence initial={false} mode="popLayout">
        {activeRow ? (
          <motion.div
            key={activeRow.id}
            className="flex w-full flex-col"
            initial={{ x: dx, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: dx, opacity: 0 }}
            transition={slide}
          >
            <button
              type="button"
              onClick={() => onActiveChange(null)}
              className="group -ml-1 flex min-h-11 items-center gap-1.5 self-start rounded-full py-2 pr-3 pl-1.5 transition-colors duration-200 hover:bg-foreground/[0.04] [-webkit-tap-highlight-color:transparent]"
            >
              <ChevronLeft className="size-5 text-foreground/45 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden />
              <span className="text-[15px] font-semibold tracking-[-0.01em]">{activeRow.title}</span>
            </button>
            <div className="mt-2">{activeRow.detail}</div>
          </motion.div>
        ) : (
          <motion.div
            key="menu"
            className="flex w-full flex-col gap-5"
            initial={{ x: -dx, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -dx, opacity: 0 }}
            transition={slide}
          >
            {header}
            {groups.map((g, gi) =>
              g.rows.length === 0 ? null : (
                <section key={g.label ?? gi} aria-label={g.label}>
                  {g.label && <h3 className="mb-1.5 px-3 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase">{g.label}</h3>}
                  <div className="flex flex-col rounded-[1.4rem] bg-card p-1 ring-1 ring-border">
                    {g.rows.map((r) => {
                      const Icon = r.icon
                      const danger = r.tone === "danger"
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={r.detail ? () => onActiveChange(r.id) : r.onSelect}
                          className="group flex min-h-14 items-center gap-3.5 rounded-[1.1rem] px-3 py-2.5 text-left transition-colors duration-200 hover:bg-foreground/[0.035] active:bg-foreground/[0.05] [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          <span
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-xl border bg-foreground/[0.03]",
                              danger && "border-destructive/20 bg-destructive/5",
                            )}
                          >
                            <Icon className={cn("size-[17px]", danger ? "text-destructive" : "text-muted-foreground")} strokeWidth={1.75} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("block text-[15px] font-semibold tracking-[-0.01em]", danger && "text-destructive")}>{r.title}</span>
                            {r.hint && <span className="mt-0.5 block truncate text-[13px] leading-snug text-muted-foreground">{r.hint}</span>}
                          </span>
                          {r.badge}
                          {r.detail && (
                            <ChevronRight className="size-4 shrink-0 text-foreground/30 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </section>
              ),
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
