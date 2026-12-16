"use client";

// 21st.dev "Bottom Nav Bar", wired to Rota's tabs and dressed in the old bar's look:
// a white-to-lilac pearl plate with a soft rim and shadow, and the active tab in its
// amber or lavender accent.
import type { ReactNode } from "react";

import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type BottomNavItem = {
  label: string;
  icon: LucideIcon;
  /** Pill colour while this tab is active */
  accent: string;
  /** Drawn on the icon, e.g. an unread count */
  badge?: ReactNode;
};

type BottomNavBarProps = {
  items: BottomNavItem[];
  value: number;
  onChange: (index: number) => void;
  className?: string;
  ariaLabel?: string;
};

export function BottomNavBar({ items, value, onChange, className, ariaLabel = "Bottom Navigation" }: BottomNavBarProps) {
  return (
    <motion.nav
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      aria-label={ariaLabel}
      className={cn(
        "flex h-[60px] w-full max-w-[460px] items-center gap-1 rounded-full p-2",
        "bg-[linear-gradient(180deg,#ffffff,#f1edf6)] ring-1 ring-white",
        // Dark mode: a smoky plum plate with a faint rim instead of the pearl one
        "dark:bg-[linear-gradient(180deg,#261d31,#1b1424)] dark:ring-white/10 dark:shadow-[0_6px_14px_rgba(0,0,0,.45),0_18px_36px_-14px_rgba(0,0,0,.6)]",
        "shadow-[0_6px_14px_rgba(40,24,60,.18),0_18px_36px_-14px_rgba(40,24,60,.28),inset_0_-1px_0_rgba(40,24,60,.05)]",
        className,
      )}
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        const isActive = value === idx;

        return (
          <motion.button
            key={item.label}
            layout
            whileTap={{ scale: 0.97 }}
            className={cn(
              "relative flex h-11 items-center justify-center rounded-full transition-colors duration-200",
              isActive
                ? "flex-none bg-[linear-gradient(168deg,color-mix(in_srgb,var(--nav-accent)_76%,#fff),var(--nav-accent)_62%)] px-3.5 text-[#1a1420] shadow-[0_0_0_1px_color-mix(in_srgb,var(--nav-accent)_50%,transparent),0_6px_14px_-6px_color-mix(in_srgb,var(--nav-accent)_90%,transparent),inset_0_0_0_1px_rgba(255,255,255,.42)]"
                : "min-w-0 flex-1 basis-0 px-0 text-[#6b6478] hover:bg-[#1a1420]/5 dark:text-[#b3a9c2] dark:hover:bg-white/5",
              "[-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1420]/30 dark:focus-visible:ring-white/40",
            )}
            // The accent goes in through a CSS variable and the pill's colour comes from classes. Putting
            // boxShadow in style let motion's layout animation keep re-applying it to the old tab,
            // which left a coloured ring behind.
            style={{ ["--nav-accent" as string]: item.accent }}
            onClick={() => onChange(idx)}
            aria-label={item.label}
            aria-current={isActive ? "page" : undefined}
            type="button"
          >
            <span className="relative flex shrink-0">
              <Icon size={22} strokeWidth={1.8} aria-hidden className="transition-colors duration-200" />
              {item.badge}
            </span>

            <motion.div
              initial={false}
              animate={{
                width: isActive ? "auto" : 0,
                opacity: isActive ? 1 : 0,
                marginLeft: isActive ? 6 : 0,
              }}
              transition={{
                width: { type: "spring", stiffness: 350, damping: 32 },
                opacity: { duration: 0.19 },
                marginLeft: { duration: 0.19 },
              }}
              className="flex items-center overflow-hidden"
            >
              <span className="select-none whitespace-nowrap text-[13px] font-semibold leading-none tracking-[.02em]" title={item.label}>
                {item.label}
              </span>
            </motion.div>
          </motion.button>
        );
      })}
    </motion.nav>
  );
}

export default BottomNavBar;
