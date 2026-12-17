import { vi } from 'vitest';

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
