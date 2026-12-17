import { useCallback, useEffect, useRef, useState } from 'react';

interface WorkedOut<Result> {
  /** Null until it is first worked out; the last one stays while the next is under way. */
  shown: { result: Result } | null;
  /** Works it out again, and answers once that is on screen. */
  redraw: () => Promise<void>;
}

/**
 * What a page shows, worked out each time `workOut` is another function, so its caller has to keep the same one while
 * nothing it reads from changed. `redraw` is for what changes out of its sight: the index holds neither a Bases file
 * nor a note of the templates folder.
 */
export function useWorkedOut<Result>(workOut: () => Promise<Result>): WorkedOut<Result> {
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState<{ result: Result; round: number } | null>(null);
  const waiting = useRef<{ round: number; answer: () => void }[]>([]);
  const lastRound = useRef(0);

  useEffect(() => {
    let isCurrent = true;
    void workOut().then((result) => {
      if (isCurrent) setShown({ result, round });
    });
    return () => {
      isCurrent = false;
    };
  }, [workOut, round]);

  const answerUpTo = useCallback((drawn: number) => {
    const answered = waiting.current.filter((one) => one.round <= drawn);
    waiting.current = waiting.current.filter((one) => one.round > drawn);
    for (const { answer } of answered) answer();
  }, []);
  useEffect(() => {
    if (shown) answerUpTo(shown.round);
  }, [shown, answerUpTo]);
  useEffect(() => () => answerUpTo(Infinity), [answerUpTo]);

  const redraw = useCallback(
    () =>
      new Promise<void>((answer) => {
        lastRound.current += 1;
        waiting.current.push({ round: lastRound.current, answer });
        setRound(lastRound.current);
      }),
    [],
  );
  return { shown, redraw };
}
