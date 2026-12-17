// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useWorkedOut } from './use-worked-out';

beforeEach(() => void Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }));

/** Work that ends when the test says so, one `finish` for each time it was started. */
function heldWork() {
  const finishes: ((result: string) => Promise<void>)[] = [];
  const work = vi.fn(() => new Promise<string>((answer) => finishes.push((result) => act(async () => answer(result)))));
  return { work, finish: (round: number, result: string) => finishes[round]!(result) };
}

const drawnBy = (work: () => Promise<string>) =>
  renderHook(({ workOut }) => useWorkedOut(workOut), { initialProps: { workOut: work } });

describe('what is worked out for a page', () => {
  it('is null until it is first known', async () => {
    const { work, finish } = heldWork();
    const { result } = drawnBy(work);
    expect(result.current.shown).toBeNull();
    await finish(0, 'first');
    expect(result.current.shown?.result).toBe('first');
  });

  it('stays on screen while it is worked out from something newer, and an older answer come late is dropped', async () => {
    const [old, newer] = [heldWork(), heldWork()];
    const { result, rerender } = drawnBy(old.work);
    await old.finish(0, 'first');
    rerender({ workOut: newer.work });
    expect(result.current.shown?.result).toBe('first');
    await newer.finish(0, 'second');
    expect(result.current.shown?.result).toBe('second');

    const { result: late, rerender: again } = drawnBy(old.work);
    again({ workOut: newer.work });
    await newer.finish(1, 'newer');
    await old.finish(1, 'older');
    expect(late.current.shown?.result).toBe('newer');
  });

  it('is worked out again when asked, though nothing it comes from changed, and the answer waits for the screen', async () => {
    const { work, finish } = heldWork();
    const { result } = drawnBy(work);
    await finish(0, 'before');
    const seen: unknown[] = [];
    await act(async () => void result.current.redraw().then(() => seen.push(result.current.shown?.result)));
    expect(work).toHaveBeenCalledTimes(2);
    expect(seen).toEqual([]);
    await finish(1, 'after');
    expect(seen).toEqual(['after']);
  });

  it('answers those who wait when the page is left', async () => {
    const { work, finish } = heldWork();
    const { result, unmount } = drawnBy(work);
    await finish(0, 'before');
    const answered = vi.fn();
    await act(async () => void result.current.redraw().then(answered));
    unmount();
    await vi.waitFor(() => expect(answered).toHaveBeenCalledOnce());
  });
});
