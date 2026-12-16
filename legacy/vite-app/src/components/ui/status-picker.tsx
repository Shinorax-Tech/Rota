"use client";

// 21st.dev "Status picker" (xevrion): pick a status and the badge on your avatar turns
// into its shape. Adapted for Rota's Home / Out: the trigger is the avatar and name at the
// top of every tab, the badge shapes are a filled dot (home) and a ring (out), and the
// menu has one extra line underneath for the location setting.
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";

export type PresenceStatus = "home" | "out" | "on_way";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const TURN = { type: "spring", duration: 0.45, bounce: 0.25 } as const;

const query = "(prefers-reduced-motion: reduce)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const useReducedMotion = () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);

export type StatusOption = { id: PresenceStatus; label: string; hint?: string };

// Each status has its own shape, not just its own colour, so it reads at a glance and for
// colour-blind eyes too. No status yet: a small dashed ring.
export function PresenceBadge({ status, className }: { status?: PresenceStatus | null; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={cn("size-3", className)} aria-hidden>
      {status === "home" && <circle cx="6" cy="6" r="5" fill="oklch(0.7 0.16 150)" />}
      {status === "out" && <circle cx="6" cy="6" r="3.9" fill="none" stroke="oklch(0.65 0 0)" strokeWidth="2.2" />}
      {status === "on_way" && (
        <>
          <circle cx="6" cy="6" r="3.9" fill="none" stroke="oklch(0.78 0.15 75)" strokeWidth="2.2" />
          <path d="M6 2.1A3.9 3.9 0 0 1 6 9.9Z" fill="oklch(0.78 0.15 75)" />
        </>
      )}
      {!status && <circle cx="6" cy="6" r="3.9" fill="none" stroke="oklch(0.75 0 0)" strokeWidth="1.4" strokeDasharray="2 1.6" />}
    </svg>
  );
}

/** The badge in a cut-out ring, for the corner of an avatar; it spins into the new shape */
export function AvatarPresence({ status, className }: { status?: PresenceStatus | null; className?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <span className={cn("absolute -right-0.5 -bottom-0.5 grid size-[18px] place-items-center overflow-hidden rounded-full bg-background", className)}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={status ?? "none"}
          className="grid place-items-center"
          initial={{ scale: 0.3, rotate: 120, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={{ scale: 0.3, rotate: -120, opacity: 0, transition: { duration: 0.15 } }}
          transition={reduceMotion ? { duration: 0 } : TURN}
        >
          <PresenceBadge status={status} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function StatusPicker({
  avatar,
  name,
  caption,
  status,
  statusLabel,
  options,
  onStatusChange,
  footer,
  className,
}: {
  /** The avatar to show; the status badge is drawn on its corner */
  avatar: ReactNode;
  name: string;
  /** Small line above the name, like "Welcome back" */
  caption?: string;
  status?: PresenceStatus | null;
  /** The line under the name, like "Home · 5m ago" */
  statusLabel: string;
  options: StatusOption[];
  onStatusChange: (next: PresenceStatus) => void;
  /** Extra content at the bottom of the menu */
  footer?: ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const usingKeys = useRef(false);

  const show = () => {
    const i = Math.max(0, options.findIndex((s) => s.id === status));
    setActive(i);
    setOpen(true);
    if (usingKeys.current) requestAnimationFrame(() => items.current[i]?.focus());
  };
  const hide = () => {
    setOpen(false);
    if (usingKeys.current) trigger.current?.focus();
  };
  const choose = (next: PresenceStatus) => {
    onStatusChange(next);
    hide();
  };

  // Closes on a press anywhere else
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const fade = reduceMotion ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT };

  return (
    <div
      ref={root}
      className={cn("relative min-w-0", className)}
      onPointerDownCapture={() => (usingKeys.current = false)}
      onKeyDownCapture={() => (usingKeys.current = true)}
    >
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-label={`${name}, ${statusLabel}. Change your status`}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            show();
          }
        }}
        className={cn(
          "-ml-1.5 flex max-w-full items-center gap-3 rounded-2xl py-1 pr-3 pl-1.5 text-left outline-hidden transition-[background-color,scale] duration-150 ease-out hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-foreground active:scale-[0.98]",
          open && "bg-muted",
        )}
      >
        <span className="relative shrink-0">
          {avatar}
          <AvatarPresence status={status} />
        </span>
        <span className="min-w-0 leading-tight">
          {caption && <span className="block truncate text-xs text-muted-foreground">{caption}</span>}
          <span className="block truncate font-semibold text-foreground">{name}</span>
          <span className="relative block h-[16px] text-xs text-muted-foreground">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={statusLabel}
                className="block truncate whitespace-nowrap"
                initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -4, filter: "blur(3px)", transition: { duration: 0.12 } }}
                transition={fade}
              >
                {statusLabel}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={`${id}-menu`}
            role="menu"
            aria-label="Set your status"
            initial={{ opacity: 0, scale: 0.96, y: -4, filter: "blur(4px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.98, y: -2, transition: { duration: 0.12 } }}
            transition={fade}
            onKeyDown={(e) => {
              const n = options.length;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next = (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
                setActive(next);
                items.current[next]?.focus();
              } else if (e.key === "Escape") {
                e.preventDefault();
                hide();
              }
            }}
            // Grows out of the avatar it belongs to
            style={{ transformOrigin: "24px 0px" }}
            className="absolute top-full left-0 z-30 mt-2 w-64 rounded-2xl bg-background p-1.5 shadow-[0_0_0_1px_oklch(0_0_0/0.06),0_1px_2px_oklch(0_0_0/0.06),0_6px_16px_-6px_oklch(0_0_0/0.12)] dark:bg-card dark:shadow-[0_0_0_1px_oklch(1_0_0/0.08),0_1px_2px_oklch(0_0_0/0.4),0_6px_16px_-6px_oklch(0_0_0/0.6)]"
          >
            {options.map((s, i) => (
              <button
                key={s.id}
                ref={(el) => {
                  items.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={s.id === status}
                tabIndex={i === active ? 0 : -1}
                onClick={() => choose(s.id)}
                onPointerMove={() => i !== active && setActive(i)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-hidden transition-[background-color] duration-100",
                  i === active && "bg-muted",
                )}
              >
                <span className="grid size-4 shrink-0 place-items-center">
                  <PresenceBadge status={s.id} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] text-foreground">{s.label}</span>
                  {s.hint && <span className="block text-[12px] text-muted-foreground">{s.hint}</span>}
                </span>
                {s.id === status && (
                  <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-foreground" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3.5 8.25l3 3 6-6.5" />
                  </svg>
                )}
              </button>
            ))}
            {footer && <div className="mt-1 border-t px-3 pt-2 pb-1.5 text-[12px] text-muted-foreground">{footer}</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
