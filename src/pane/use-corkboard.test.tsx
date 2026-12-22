// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilledIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { corkboardOn } from './pages';
import { useCorkboard } from './use-corkboard';

const HUB = corkboardOn('Hub.md');

/** What DevTools would show: how long a board took to lay out, when one was. */
const layouts = () => performance.getEntriesByName('kasten:layout');
beforeEach(() => performance.clearMeasures());

describe('what the corkboard shows', () => {
  it('stays the very same while the vault changes elsewhere, so nothing is drawn again', async () => {
    const { files, liveIndex } = await liveVault({ 'Hub.md': '[[Spoke]]', 'Spoke.md': '', 'Far.md': '' });
    const index = (): FilledIndex => liveIndex.getSnapshot().index!;
    const { result, rerender } = renderHook(() => useCorkboard(index(), HUB));
    const [before, indexBefore] = [result.current, index()];

    files.write('Far.md', 'Something else.');
    await vi.waitFor(() => expect(index()).not.toBe(indexBefore));
    rerender();
    expect(result.current).toBe(before);

    files.write('Far.md', '[[Hub]]');
    await vi.waitFor(() => {
      rerender();
      expect(result.current?.nodes.map(({ path }) => path)).toContain('Far.md');
    });
    liveIndex.close();
  });

  it('is laid out again only when its notes or its links change', async () => {
    const { files, liveIndex } = await liveVault({ 'Hub.md': '[[Leaf]]', 'Leaf.md': '', 'Away.md': '' });
    const index = (): FilledIndex => liveIndex.getSnapshot().index!;
    const { result, rerender } = renderHook(() => useCorkboard(index(), HUB));
    expect(layouts()).toHaveLength(1);
    performance.clearMeasures();

    const indexBefore = index();
    files.write('Away.md', 'Something else.');
    await vi.waitFor(() => expect(index()).not.toBe(indexBefore));
    rerender();
    expect(layouts()).toHaveLength(0);

    files.write('Away.md', '[[Hub]]');
    await vi.waitFor(() => {
      rerender();
      expect(result.current?.nodes).toHaveLength(3);
    });
    expect(layouts()).toHaveLength(1);
    liveIndex.close();
  });
});
