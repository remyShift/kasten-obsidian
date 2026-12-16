/**
 * Runs work that holds Obsidian's only thread, and leaves its duration in DevTools' performance timeline, where
 * `pnpm measure` reads it. Only the last measure of a name is kept: a session lasts days.
 */
export function timed<Result>(name: string, work: () => Result): Result {
  const start = performance.now();
  const result = work();
  performance.clearMeasures(name);
  performance.measure(name, { start });
  return result;
}
