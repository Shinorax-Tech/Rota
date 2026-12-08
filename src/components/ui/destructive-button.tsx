// 21st.dev "Destructive Button", adapted for Rota: same shake-and-strike hover and
// tap, in Rota's sans type with a soft rose strike instead of the mono/neutral look.
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

type DestructiveButtonProps = HTMLMotionProps<"button">;

export function DestructiveButton({ className, children, ...props }: DestructiveButtonProps) {
  return (
    <motion.button
      className={cn(
        "relative py-2 text-sm font-medium",
        "text-muted-foreground hover:text-rose-600 focus-visible:text-rose-600",
        "transition-colors duration-300 outline-none disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      initial="initial"
      whileHover="hover"
      whileFocus="hover"
      whileTap="tap"
      variants={{
        tap: { scale: 0.98, transition: { duration: 0.1, ease: [0.23, 1, 0.32, 1] } },
      }}
      {...props}
    >
      <span className="relative inline-flex flex-col items-center gap-1">
        {/* The label trembles a little */}
        <motion.span
          className="relative z-10 inline-flex items-center gap-1.5"
          variants={{
            initial: { x: 0, letterSpacing: "0em" },
            hover: {
              x: [0, -1.5, 1.5, -1.5, 0],
              letterSpacing: "0.02em",
              transition: {
                x: { duration: 0.15, repeat: 2, repeatType: "mirror", ease: "linear" },
                letterSpacing: { duration: 0.3, ease: [0.23, 1, 0.32, 1] },
              },
            },
          }}
        >
          {children as React.ReactNode}
        </motion.span>

        <span className="relative h-px w-full">
          {/* Base line */}
          <span className="absolute inset-0 h-full bg-border" />
          {/* The strike grows out from the middle */}
          <motion.span
            className="absolute inset-y-0 left-1/2 h-full w-0 bg-rose-500"
            variants={{
              initial: { width: "0%", left: "50%", opacity: 0.6 },
              hover: { width: "100%", left: "0%", opacity: 1, transition: { duration: 0.35, ease: [0.23, 1, 0.32, 1] } },
            }}
          />
        </span>
      </span>
    </motion.button>
  );
}
