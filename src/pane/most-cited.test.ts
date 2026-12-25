// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { liveVault } from '../testing/live-vault';
import { withMostCited } from './most-cited';
import { CORKBOARD, corkboardOn, DESK } from './pages';

const readVault = async () => {
  const { liveIndex } = await liveVault({ 'Hub.md': '', 'Fan.md': '[[Hub]]', 'Other fan.md': '[[Hub]]' });
  return liveIndex.getSnapshot().index;
};

describe('a corkboard asked for without a note', () => {
  it('is on the most cited one, once the vault is read', async () => {
    expect(withMostCited(CORKBOARD, await readVault())).toEqual(corkboardOn('Hub.md'));
    expect(withMostCited(CORKBOARD, null)).toEqual(CORKBOARD);
  });

  it('leaves alone a corkboard that names its note, and the other pages', async () => {
    const index = await readVault();
    for (const page of [corkboardOn('Fan.md'), DESK]) expect(withMostCited(page, index)).toBe(page);
  });
});
