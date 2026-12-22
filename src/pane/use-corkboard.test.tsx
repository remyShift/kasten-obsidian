// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import type { FakeVault } from '../testing/fake-vault';
import { CORKBOARD, corkboardOn, type CorkboardPlace } from './pages';
import { useCorkboard } from './use-corkboard';

/** Over the forty that are laid out in one go. */
const CROWD = 60;
const WHOLE: CorkboardPlace = { ...CORKBOARD, centre: 'Hub.md', by: 'folders', depth: 'all' };
/** Far more than a layout takes, one piece at a time. */
const LONG_ENOUGH_MS = 5_000;

let files: FakeVault;
let liveIndex: LiveIndex;
/** The boards outlive a page: each test has notes of its own, which no other laid out. */
let run = 0;
const index = (): FilledIndex => liveIndex.getSnapshot().index!;

async function vaultOf(count: number) {
  run += 1;
  const spokes = Array.from({ length: count }, (_, at) => [`Spokes/${run}-${at}.md`, '[[Hub]]'] as const);
  ({ files, liveIndex } = await liveVault({ 'Hub.md': '', 'Far.md': '', ...Object.fromEntries(spokes) }));
}

/** The index once it holds what was just written. */
const update = async (path: string, text: string) => {
  files.write(path, text);
  await liveIndex.catchUp();
};
const drawnOn = (place: CorkboardPlace, sight = { isShown: true }) =>
  renderHook((props) => useCorkboard(index(), props), { initialProps: { place, ...sight } });
const wait = (ms = LONG_ENOUGH_MS) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  liveIndex.close();
  vi.useRealTimers();
});

it('stays the very same while the vault changes elsewhere, so nothing is drawn again', async () => {
  await vaultOf(3);
  const { result, rerender } = drawnOn(corkboardOn('Hub.md'));
  const before = result.current.view;
  await update('Far.md', 'Something else.');
  rerender({ place: corkboardOn('Hub.md'), isShown: true });
  expect(result.current.view).toBe(before);
  await update('Far.md', '[[Hub]]');
  rerender({ place: corkboardOn('Hub.md'), isShown: true });
  expect(result.current.view?.nodes.map(({ path }) => path)).toContain('Far.md');
});

/** What DevTools would show: how long a board took to lay out, when one was. */
const layouts = () => performance.getEntriesByName('kasten:layout');

it('is laid out again only when its notes or its links change', async () => {
  await vaultOf(4);
  performance.clearMeasures();
  const { result, rerender } = drawnOn(corkboardOn('Hub.md'));
  expect(layouts()).toHaveLength(1);
  performance.clearMeasures();
  await update('Far.md', 'Something else.');
  rerender({ place: corkboardOn('Hub.md'), isShown: true });
  expect(layouts()).toHaveLength(0);
  await update('Far.md', '[[Hub]]');
  rerender({ place: corkboardOn('Hub.md'), isShown: true });
  expect(layouts()).toHaveLength(1);
  expect(result.current.view?.nodes).toHaveLength(6);
});

describe('a small board', () => {
  it('is there at once', async () => {
    await vaultOf(3);
    const { result } = drawnOn(corkboardOn('Hub.md'));
    expect(result.current).toMatchObject({ view: { nodes: { length: 4 } }, placing: 0 });
  });
});

describe('a large board', () => {
  it('is laid out bit by bit, and says how many notes it is placing', async () => {
    await vaultOf(CROWD);
    const { result } = drawnOn(WHOLE);
    expect(result.current).toEqual({ view: null, placing: CROWD + 2 });
    await wait();
    expect(result.current.placing).toBe(0);
    expect(result.current.view?.nodes).toHaveLength(CROWD + 2);
    expect(new Set(result.current.view?.nodes.map((note) => note.x)).size).toBeGreaterThan(CROWD / 2);
  });

  it('is there at once when only its centre changes', async () => {
    await vaultOf(CROWD);
    const { result, rerender } = drawnOn(WHOLE);
    await wait();
    rerender({ place: { ...WHOLE, centre: 'Far.md' }, isShown: true });
    expect(result.current).toMatchObject({ view: { centre: { path: 'Far.md' } }, placing: 0 });
  });

  it('leaves the last one drawn while a changed link has it laid out again, without a word', async () => {
    await vaultOf(CROWD);
    const { result, rerender } = drawnOn(WHOLE);
    await wait();
    const before = result.current.view;
    await update('Far.md', '[[Hub]]');
    rerender({ place: WHOLE, isShown: true });
    expect(result.current).toEqual({ view: before, placing: 0 });
    await wait();
    expect(result.current.view?.links).toHaveLength(CROWD + 1);
  });

  it('is not started over when what changed is not on it', async () => {
    await vaultOf(CROWD);
    const spokes: CorkboardPlace = { ...WHOLE, centre: `Spokes/${run}-1.md`, depth: 1 };
    const { result, rerender } = drawnOn(spokes);
    let updates = 0;
    while (result.current.placing > 0 && updates < 100) {
      await wait(1);
      await update('Far.md', `Change ${updates}`);
      rerender({ place: spokes, isShown: true });
      updates += 1;
    }
    expect(result.current.view?.nodes).toHaveLength(CROWD);
  });

  it('leaves the board before it in sight, and says so, when another place is asked for', async () => {
    await vaultOf(CROWD);
    const { result, rerender } = drawnOn(corkboardOn('Far.md'));
    const small = result.current.view;
    rerender({ place: WHOLE, isShown: true });
    expect(result.current).toEqual({ view: small, placing: CROWD + 2 });
  });

  it('does not bring back a board that left the screen for a page without one', async () => {
    await vaultOf(CROWD);
    const { result, rerender } = drawnOn(corkboardOn('Far.md'));
    expect(result.current.view).not.toBeNull();
    rerender({ place: corkboardOn('Gone.md'), isShown: true });
    expect(result.current).toEqual({ view: null, placing: 0 });
    rerender({ place: WHOLE, isShown: true });
    expect(result.current).toEqual({ view: null, placing: CROWD + 2 });
  });

  it('is dropped when the page goes elsewhere, or is closed', async () => {
    await vaultOf(CROWD);
    const { result, rerender, unmount } = drawnOn(WHOLE);
    expect(vi.getTimerCount()).toBe(1);
    rerender({ place: corkboardOn('Far.md'), isShown: true });
    expect(result.current).toMatchObject({ view: { centre: { path: 'Far.md' } }, placing: 0 });
    expect(vi.getTimerCount()).toBe(0);
    rerender({ place: WHOLE, isShown: true });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits while it is out of sight', async () => {
    await vaultOf(CROWD);
    const { result, rerender } = drawnOn(WHOLE, { isShown: false });
    expect(vi.getTimerCount()).toBe(0);
    await wait();
    expect(result.current.view).toBeNull();
    rerender({ place: WHOLE, isShown: true });
    await wait();
    expect(result.current.view).not.toBeNull();
  });
});

it('tells a note that is gone from a board on its way', async () => {
  await vaultOf(CROWD);
  const { result } = drawnOn(corkboardOn('Gone.md'));
  expect(result.current).toEqual({ view: null, placing: 0 });
});
