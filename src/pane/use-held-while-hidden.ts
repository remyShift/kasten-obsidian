import { useEffect, useState, type RefObject } from 'react';

/**
 * The value as it was when the element was last in sight. Obsidian hides a tab behind another, or in a collapsed
 * sidebar, with `display: none`, which leaves it no size: what depends on the value then waits to be shown again
 * (docs/adr/0002).
 */
export function useHeldWhileHidden<Value>(value: Value, element: RefObject<Element | null>): Value {
  const shown = useShown(element);
  const [held, setHeld] = useState(value);
  if (shown && held !== value) setHeld(value);
  return shown ? value : held;
}

function useShown(element: RefObject<Element | null>): boolean {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const observed = element.current;
    if (!observed) return undefined;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries.at(-1)?.contentRect ?? { width: 1, height: 1 };
      setShown(width > 0 || height > 0);
    });
    observer.observe(observed);
    return () => observer.disconnect();
  }, [element]);
  return shown;
}
