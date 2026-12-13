/** Development-only, payload-free timing for an interaction initiated by a tap. */
export function beginInteractionTrace(operation: string) {
  const enabled = __DEV__;
  const began = enabled ? performance.now() : 0;
  let renderMs: number | null = null;
  let requestCount = 0;
  let requestMs = 0;
  let reconciliationMs = 0;
  if (enabled) requestAnimationFrame(() => { renderMs = performance.now() - began; });
  return {
    async request<T>(run: () => Promise<T>): Promise<T> {
      if (!enabled) return run();
      requestCount += 1;
      const started = performance.now();
      try { return await run(); }
      finally { requestMs += performance.now() - started; }
    },
    reconcile(run: () => void) {
      if (!enabled) { run(); return; }
      const started = performance.now();
      try { run(); }
      finally { reconciliationMs += performance.now() - started; }
    },
    finish() {
      if (!enabled) return;
      // Counts are service calls, not transport-level HTTP calls within each service.
      console.info('[interaction-performance]', {
        operation, tapToRenderMs: renderMs == null ? null : Math.round(renderMs),
        serviceCalls: requestCount, serviceDurationMs: Math.round(requestMs),
        reconciliationMs: Math.round(reconciliationMs), totalMs: Math.round(performance.now() - began),
      });
    },
  };
}
