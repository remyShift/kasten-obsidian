import { isDeepStrictEqual } from 'node:util';
import { useMemo, useState } from 'react';
import { corkboardView, defaultCentre, type CorkboardView } from '@/features/corkboard/corkboard-data';
import { layoutBoard, type Board, type BoardInput } from '@/features/corkboard/layout';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';
import { BoardCache } from './board-cache';
import { noteHref, pageHref } from './links';
import type { CorkboardPlace } from './pages';

/** For all the tabs, and for those that come back from a note. */
const boards = new BoardCache();

const HOST = {
  noteHref,
  boardHref: (centre: string, scope: Pick<CorkboardPlace, 'by' | 'depth'>) =>
    pageHref({ page: 'corkboard', ...scope, centre }),
  layout: laidOut,
};

/** The board of a place, null when its note is not in the vault, or when no note of the vault links to another. */
export function useCorkboard(index: FilledIndex, { centre, by, depth }: CorkboardPlace): CorkboardView | null {
  const [steady] = useState(keepWhileEqual<CorkboardView | null>);
  return useMemo(() => {
    const path = centre ?? defaultCentre(index.db);
    if (path === null) return null;
    return steady(timed('kasten:corkboard', () => corkboardView(index, { path, scope: { by, depth } }, HOST)));
  }, [index, centre, by, depth, steady]);
}

/** Laying a large board out takes 0.4 s, and the index changes with every note saved: most of them leave the board be. */
function laidOut(input: BoardInput): Board {
  const known = boards.find(input);
  if (known) return known;
  const board = timed('kasten:layout', () => layoutBoard(input));
  boards.keep(input, board);
  return board;
}

/** Gives back the last value while the next ones equal it: most changes of a vault show nothing new on the board. */
function keepWhileEqual<Value>(): (next: Value) => Value {
  let kept: { value: Value } | null = null;
  return (next) => {
    if (!kept || !isDeepStrictEqual(kept.value, next)) kept = { value: next };
    return kept.value;
  };
}
