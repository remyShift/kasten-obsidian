import { vi } from 'vitest';

/** The size the browser would give each observed element, which a test sets as Obsidian shows or hides a tab. */
export interface Layout {
  resize: (width: number, height: number) => void;
}

/** jsdom lays nothing out: its observers hear of a size only when the test gives one. Those of `win` only, if given. */
export function layOutByHand(win?: Window): Layout {
  const observers = new Set<{ callback: ResizeObserverCallback; elements: Set<Element> }>();
  const ByHand = class {
    private readonly own: { callback: ResizeObserverCallback; elements: Set<Element> };
    constructor(callback: ResizeObserverCallback) {
      this.own = { callback, elements: new Set() };
      observers.add(this.own);
    }
    observe(element: Element) {
      this.own.elements.add(element);
    }
    disconnect() {
      observers.delete(this.own);
    }
  };
  if (win) Object.assign(win, { ResizeObserver: ByHand });
  else vi.stubGlobal('ResizeObserver', ByHand);
  return {
    resize: (width, height) => {
      for (const { callback, elements } of observers) {
        const entries = [...elements].map((target) => ({ target, contentRect: { width, height } }));
        callback(entries as unknown as ResizeObserverEntry[], {} as ResizeObserver);
      }
    },
  };
}

/** jsdom lays nothing out: the timeline brings today into view, and waits for a width it never gets. */
export function layNothingOut(): void {
  Element.prototype.scrollTo = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
}
