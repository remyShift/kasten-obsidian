import { vi } from 'vitest';

export interface Layout {
  resize: (width: number, height: number) => void;
}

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
