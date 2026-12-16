import { useEffect, useMemo, useState } from 'react';
import { getDeskData, type DeskData } from '@/features/desk/desk-data';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';

const DAY_CHECK_MS = 60_000;

export type ReadCreations = (index: FilledIndex) => Promise<Map<string, number>>;

/** What the desk shows, with the day it was worked out for; null until the index and the creations are first there. */
export function useDesk(
  index: FilledIndex | null,
  readCreations: ReadCreations,
): { desk: DeskData; today: Date } | null {
  const today = useToday();
  const [counted, setCounted] = useState<{ index: FilledIndex; creations: Map<string, number> } | null>(null);

  useEffect(() => {
    if (!index) return undefined;
    let isLast = true;
    readCreations(index).then(
      (creations) => isLast && setCounted({ index, creations }),
      // Only a closed index cannot be counted, and the pane is then about to go: what it shows can stay.
      () => {},
    );
    return () => {
      isLast = false;
    };
  }, [index, readCreations]);

  // Worked out once per change, when its creations are there: the index and they are then of the same moment.
  return useMemo(() => {
    if (!counted) return null;
    const { db, settings, drawers } = counted.index;
    const { creations } = counted;
    return { desk: timed('kasten:desk', () => getDeskData(db, settings, { today, creations, drawers })), today };
  }, [counted, today]);
}

/** The current day. A tab can stay open for days: the daily card has to turn with them. */
function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const check = window.setInterval(() => {
      setToday((shown) => (shown.toDateString() === new Date().toDateString() ? shown : new Date()));
    }, DAY_CHECK_MS);
    return () => window.clearInterval(check);
  }, []);
  return today;
}
