import { layoutInSteps, type Board, type BoardInput } from '@/features/corkboard/layout';

/** Half a frame: Obsidian has the rest of it, and answers keys and clicks between two pieces. A step takes 5 ms at most. */
const PIECE_MS = 8;

/** Lays a board out a piece at a time, on Obsidian's only thread. Calling what it gives back drops the layout. */
export function layInPieces(input: BoardInput, done: (board: Board) => void): () => void {
  const steps = layoutInSteps(input);
  const layPiece = () => {
    const end = performance.now() + PIECE_MS;
    let step = steps.next();
    while (!step.done && performance.now() < end) step = steps.next();
    if (step.done) done(step.value);
    else timer = window.setTimeout(layPiece);
  };
  let timer = window.setTimeout(layPiece);
  return () => window.clearTimeout(timer);
}
