/** Share one in-flight service submit promise so repeat taps cannot duplicate the operation. */
export function runSingleFlight(lock, task) {
  if (lock.current) return lock.current;
  const pending = Promise.resolve().then(task);
  lock.current = pending;
  return pending.finally(() => {
    if (lock.current === pending) lock.current = null;
  });
}
