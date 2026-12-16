import { useEffect, useMemo, useState } from 'react';
import { getDeskData, type DeskData } from '@/features/desk/desk-data';
import { creationsByFileDate } from '@/vault-index/day-counts';
import type { FilledIndex } from '../live-index/live-index';
import { timed } from '../live-index/timed';

const DAY_CHECK_MS = 60_000;

/** What the desk shows, with the day it was worked out for; null until the index is first there. */
export function useDesk(index: FilledIndex | null): { desk: DeskData; today: Date } | null {
  const today = useToday();
  return useMemo(() => {
    if (!index) return null;
    const { db, settings, drawers } = index;
    const desk = timed('kasten:desk', () =>
      getDeskData(db, settings, { today, creations: creationsByFileDate(db), drawers }),
    );
    return { desk, today };
  }, [index, today]);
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
