import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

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

interface Watch {
  observer: ResizeObserver;
  window: Window;
}

/**
 * An observer hears of sizes only when its own window renders: it is made by the element's window, and made again
 * after each render that finds the element moved to another one, as Obsidian moves a tab to a window of its own.
 */
function useShown(element: RefObject<Element | null>): boolean {
  const [shown, setShown] = useState(true);
  const watch = useRef<Watch | null>(null);
  useEffect(() => {
    const observed = element.current;
    const ownWindow = observed?.ownerDocument.defaultView;
    if (!observed || !ownWindow || watch.current?.window === ownWindow) return;
    watch.current?.observer.disconnect();
    const observer = new ownWindow.ResizeObserver((entries) => {
      const { width, height } = entries.at(-1)?.contentRect ?? { width: 1, height: 1 };
      // The observer speaks between layout and paint: drawn now, the desk is up to date in the first frame it shows.
      flushSync(() => setShown(width > 0 || height > 0));
    });
    observer.observe(observed);
    watch.current = { observer, window: ownWindow };
  });
  useEffect(
    () => () => {
      watch.current?.observer.disconnect();
      watch.current = null;
    },
    [],
  );
  return shown;
}
