import { isDeepStrictEqual } from 'node:util';
import { useMemo, useState } from 'react';
import { corkboardView, defaultCentre, type CorkboardView } from '@/features/corkboard/corkboard-data';
import { layoutBoard } from '@/features/corkboard/layout';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';
import { noteHref, pageHref } from './links';
import type { CorkboardPlace } from './pages';

const HOST = {
  noteHref,
  boardHref: (centre: string, scope: Pick<CorkboardPlace, 'by' | 'depth'>) =>
    pageHref({ page: 'corkboard', ...scope, centre }),
  layout: layoutBoard,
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

/** Gives back the last value while the next ones equal it: most changes of a vault show nothing new on the board. */
function keepWhileEqual<Value>(): (next: Value) => Value {
  let kept: { value: Value } | null = null;
  return (next) => {
    if (!kept || !isDeepStrictEqual(kept.value, next)) kept = { value: next };
    return kept.value;
  };
}
