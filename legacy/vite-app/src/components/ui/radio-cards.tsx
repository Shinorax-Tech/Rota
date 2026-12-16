// 21st.dev "Radio cards" (xevrion/xevrion-radio-cards): the selection ring glides to the card
// you pick. Adapted for Rota: a card shows a flatmate's photo instead of a price, rounder
// cards, and Rota's purple for the ring and the dot.
import { useId, type ReactNode } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export type RadioCardOption = {
  value: string;
  title: string;
  description?: string;
  /** Drawn at the end of the card, e.g. an avatar */
  trailing?: ReactNode;
  badge?: string;
};

const RING = { type: "spring", duration: 0.3, bounce: 0 } as const;
const ICON_SWAP = { type: "spring", duration: 0.3, bounce: 0 } as const;
const DOT_IN = { type: "spring", duration: 0.35, bounce: 0.35 } as const;
const DOT_OUT = { duration: 0.15, ease: [0.23, 1, 0.32, 1] } as const;
const INSTANT = { duration: 0 } as const;

export function RadioCards({
  options,
  value,
  onChange,
  label,
  name,
  className,
}: {
  options: RadioCardOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  name?: string;
  className?: string;
}) {
  const reduceMotion = !!useReducedMotion();
  const id = useId();

  return (
    <LayoutGroup id={id}>
      <fieldset className={cn("w-full min-w-0", className)}>
        <legend className="mb-3 text-[15px] font-medium text-foreground">{label}</legend>
        <div className="grid auto-rows-fr gap-3">
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <label
                key={option.value}
                className={cn(
                  "group relative flex cursor-pointer touch-manipulation items-center gap-4 rounded-[1.25rem] bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/0.06),0_1px_2px_oklch(0_0_0/0.06),0_6px_16px_-6px_oklch(0_0_0/0.12)] select-none dark:shadow-[0_0_0_1px_oklch(1_0_0/0.08),0_1px_2px_oklch(0_0_0/0.4),0_6px_16px_-6px_oklch(0_0_0/0.6)]",
                  "transition-[scale,background-color] duration-150 ease-out hover:bg-muted active:scale-[0.98] motion-reduce:transition-[background-color]",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground has-[:focus-visible]:outline-solid",
                  selected && "z-10",
                )}
              >
                <input
                  type="radio"
                  name={name ?? id}
                  value={option.value}
                  checked={selected}
                  onChange={() => onChange(option.value)}
                  className="sr-only"
                />
                {selected && (
                  <motion.span
                    layoutId="ring"
                    aria-hidden
                    transition={reduceMotion ? INSTANT : RING}
                    className="pointer-events-none absolute inset-0 rounded-[1.25rem] border-2 border-[#7c5cff]"
                  />
                )}
                <Dot selected={selected} reduceMotion={reduceMotion} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold text-foreground">{option.title}</span>
                    {option.badge && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground transition-[background-color] duration-150 ease-out group-hover:bg-background">
                        {option.badge}
                      </span>
                    )}
                  </span>
                  {option.description && <span className="truncate text-sm text-muted-foreground">{option.description}</span>}
                </span>
                {option.trailing && <span className="shrink-0">{option.trailing}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
    </LayoutGroup>
  );
}

function Dot({ selected, reduceMotion }: { selected: boolean; reduceMotion: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] transition-[border-color] duration-150 ease-out",
        selected ? "border-[#7c5cff]" : "border-foreground/25 group-hover:border-foreground/45",
      )}
    >
      <motion.span
        className="absolute -inset-[1.5px] rounded-full bg-[#7c5cff]"
        initial={false}
        animate={selected ? { scale: 1, opacity: 1 } : { scale: reduceMotion ? 1 : 0.5, opacity: 0 }}
        transition={reduceMotion ? DOT_OUT : selected ? DOT_IN : DOT_OUT}
      />
      <motion.svg
        viewBox="0 0 16 16"
        className="relative size-3 text-white"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          selected
            ? { scale: 1, opacity: 1, filter: "blur(0px)" }
            : reduceMotion
              ? { scale: 1, opacity: 0, filter: "blur(0px)" }
              : { scale: 0.25, opacity: 0, filter: "blur(4px)" }
        }
        transition={ICON_SWAP}
      >
        <path d="m3.5 8.5 3 3 6-7" />
      </motion.svg>
    </span>
  );
}
