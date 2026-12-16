import * as React from "react";

/**
 * Marks the user as "interrupting" for `ms` after they touch or scroll, so the chat
 * doesn't pull them back to the bottom while they're reading older messages.
 */
export function useUserInterruption(ms = 200) {
  const interruptedRef = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const interrupt = React.useCallback(() => {
    interruptedRef.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      interruptedRef.current = false;
    }, ms);
  }, [ms]);

  React.useEffect(() => () => clearTimeout(timer.current), []);

  return { interruptedRef, interrupt };
}
