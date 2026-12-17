// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { findProject } from './find-project';

let liveIndex: LiveIndex;
afterEach(() => liveIndex.close());

async function found(notes: Record<string, string>, name: string) {
  ({ liveIndex } = await liveVault(notes));
  const { index } = liveIndex.getSnapshot();
  return index && findProject(index, name);
}

const NOTES = {
  'Projects/Show/Show.md': '---\ntemplate: "[[Card]]"\n---\n',
  'Projects/Show/Labels.md': '---\nstatus: To do\n---\n',
  'Projects/Show/Papers/Loan.md': '',
  'Projects/Other/Other.md': '',
  'Archive/Card.md': '',
};

describe('a project found by its name', () => {
  it('comes with what Kasten writes its tasks from: its folders, its properties and the names taken in it', async () => {
    const project = await found(NOTES, 'Show');
    expect(project?.ref).toMatchObject({
      name: 'Show',
      folder: 'Projects/Show',
      root: 'Projects',
      properties: { template: '[[Card]]' },
    });
    expect(project?.ref.notes?.toSorted()).toEqual([
      'Projects/Show/Labels.md',
      'Projects/Show/Papers/Loan.md',
      'Projects/Show/Show.md',
    ]);
  });

  it('comes with its board', async () => {
    const project = await found(NOTES, 'Show');
    expect(project?.board.tasks.map(({ title }) => title)).toEqual(['Labels']);
  });

  it("finds a note by a link's target, as the vault's links do", async () => {
    const project = await found(NOTES, 'Show');
    expect(project?.ref.findNote?.('Card')).toBe('Archive/Card.md');
    expect(project?.ref.findNote?.('Nowhere')).toBeNull();
  });

  it.each(['Gone', '', 'Show/Papers', '.obsidian'])('is none for a name no project has: "%s"', async (name) => {
    expect(await found(NOTES, name)).toBeNull();
  });

  it('is none in a vault without a projects folder', async () => {
    expect(await found({ 'Show/Show.md': '' }, 'Show')).toBeNull();
  });
});
