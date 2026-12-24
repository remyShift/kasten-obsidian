import { useMemo } from 'react';
import { getDeskData, type DeskData } from '@/features/desk/desk-data';
import { creationsByFileDate } from '@/vault-index/day-counts';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';
import { useToday } from './use-today';

/** What the desk shows, with the day it was worked out for. Without `creations`, the dates of the files count. */
export function useDesk(
  index: FilledIndex,
  creations: Map<string, number> | undefined,
): { desk: DeskData; today: Date } {
  const today = useToday();
  return useMemo(() => {
    const { db, settings, drawers } = index;
    const desk = timed('kasten:desk', () =>
      getDeskData(db, settings, { today, creations: creations ?? creationsByFileDate(db), drawers }),
    );
    return { desk, today };
  }, [index, creations, today]);
}
