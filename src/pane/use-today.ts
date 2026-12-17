import { useEffect, useState } from 'react';

const DAY_CHECK_MS = 60_000;

/** The current day. A tab can stay open for days: what it dates has to turn with them. */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const check = window.setInterval(() => {
      setToday((shown) => (shown.toDateString() === new Date().toDateString() ? shown : new Date()));
    }, DAY_CHECK_MS);
    return () => window.clearInterval(check);
  }, []);
  return today;
}
