import { useEffect, useState } from 'react';

const DAY_CHECK_MS = 60_000;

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
