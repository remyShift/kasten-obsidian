// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FilledIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { corkboardOn } from './pages';
import { useCorkboard } from './use-corkboard';

const HUB = corkboardOn('Hub.md');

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
});
