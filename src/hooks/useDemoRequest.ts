import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Runs a simulated async request with a timeout and cancels it when the screen unmounts
 * or a new request starts, so stale callbacks never fire after a preview state changes.
 */
export function useDemoRequest() {
  const timerRef = useRef<number | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const run = useCallback(
    (delayMs: number, action: () => void) => {
      cancel();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        action();
      }, delayMs);
    },
    [cancel],
  );

  useEffect(() => cancel, [cancel]);

  return useMemo(() => ({ run, cancel }), [run, cancel]);
}
