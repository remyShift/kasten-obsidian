type Failure = abstract new (...args: never[]) => Error;

/** The word the pages have for a failure (Kasten's ADR 0041), by the class of its error. */
export function refusalFor<Refusal extends string>(
  error: unknown,
  words: readonly (readonly [Failure, Refusal])[],
): Refusal | 'failed' {
  const known = words.find(([Known]) => error instanceof Known);
  if (known) return known[1];
  // The page only says it failed: the reason is for whoever looks for it.
  console.error(error);
  return 'failed';
}
