import { isDeepStrictEqual } from 'node:util';
import { useEffect, useMemo, useState } from 'react';
import { corkboardView, defaultCentre, type CorkboardView, type Scope } from '@/features/corkboard/corkboard-data';
import { CARD_LAYOUT_MAX, layoutBoard, type Board, type BoardInput } from '@/features/corkboard/layout';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';
import { BoardCache, isSameInput } from './board-cache';
import { layInPieces } from './lay-in-pieces';
import { noteHref, pageHref } from './links';
import { samePage, type CorkboardPlace } from './pages';

interface ShownCorkboard {
  /** Null while the first board is on its way, when the note of the place is gone, and when no note links to another. */
  view: CorkboardView | null;
  /** How many notes are being placed for a board that is not in sight yet, zero when there is none. */
  placing: number;
}

/** For all the tabs, and for those that come back from a note. */
const boards = new BoardCache();
const NOWHERE: Board = { width: 0, height: 0, spacing: 0, positions: new Map() };

/**
 * The board of a place. A small one is laid out at once, a large one piece by piece while it is in sight (docs/adr/0016):
 * the last board stays meanwhile.
 */
export function useCorkboard(
  index: FilledIndex,
  { place, isShown }: { place: CorkboardPlace; isShown: boolean },
): ShownCorkboard {
  const { centre, by, depth } = place;
  const [placed, setPlaced] = useState<PlacedBoard | null>(null);
  const [last, setLast] = useState<{ view: CorkboardView; place: CorkboardPlace } | null>(null);
  const [keep] = useState(() => ({ view: keepWhile(isDeepStrictEqual), unplaced: keepWhile(isSameUnplaced) }));
  const { view, unplaced } = useMemo(() => {
    const path = centre ?? defaultCentre(index.db);
    const read = path === null ? NOTHING : readBoard(index, { path, scope: { by, depth } }, placed);
    return { view: keep.view(read.view), unplaced: keep.unplaced(read.unplaced) };
  }, [index, centre, by, depth, placed, keep]);

  if (view && (last?.view !== view || !samePage(last.place, place))) setLast({ view, place });
  if (!view && !unplaced && last) setLast(null);
  useEffect(() => {
    if (!unplaced || !isShown) return undefined;
    return layInPieces(unplaced, (board) => {
      boards.keep(unplaced, board);
      setPlaced({ input: unplaced, board });
    });
  }, [unplaced, isShown]);

  if (!unplaced) return { view, placing: 0 };
  const isInSight = last !== null && samePage(last.place, place);
  return { view: last?.view ?? null, placing: isInSight ? 0 : unplaced.nodes.length };
}

interface PlacedBoard {
  input: BoardInput;
  board: Board;
}

interface ReadBoard {
  view: CorkboardView | null;
  /** What has to be laid out before there is a view. */
  unplaced: BoardInput | null;
}

const NOTHING: ReadBoard = { view: null, unplaced: null };

function readBoard(index: FilledIndex, asked: { path: string; scope: Scope }, placed: PlacedBoard | null): ReadBoard {
  let unplaced: BoardInput | null = null;
  const layout = (input: BoardInput) => {
    const known = placed && isSameInput(placed.input, input) ? placed.board : boards.find(input);
    if (known) return known;
    if (input.nodes.length > CARD_LAYOUT_MAX) {
      unplaced = input;
      return NOWHERE;
    }
    const board = timed('kasten:layout', () => layoutBoard(input));
    boards.keep(input, board);
    return board;
  };
  const view = timed('kasten:corkboard', () => corkboardView(index, asked, { noteHref, boardHref, layout }));
  return unplaced ? { view: null, unplaced } : { view, unplaced };
}

const boardHref = (centre: string, scope: Scope) => pageHref({ page: 'corkboard', ...scope, centre });

function isSameUnplaced(one: BoardInput | null, other: BoardInput | null): boolean {
  return one !== null && other !== null && isSameInput(one, other);
}

/** Gives back the last value while the next ones are the same: most changes of a vault show nothing new on a board. */
function keepWhile<Value>(isSame: (one: Value, other: Value) => boolean): <Next extends Value>(next: Next) => Next {
  let kept: { value: unknown } | null = null;
  return (next) => {
    if (!kept || !isSame(kept.value as Value, next)) kept = { value: next };
    return kept.value as typeof next;
  };
}
