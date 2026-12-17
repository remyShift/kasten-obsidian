// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { findProject } from '@/authoring/find-project';
import type { PropertyChange } from '@/features/projects/projects-host';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { saveColumnsIn } from './save-columns';

const NOTE = 'Projects/Show/Show.md';
const TASK = { 'Projects/Show/Labels.md': '---\nstatus: To do\n---\n' };

let liveIndex: LiveIndex;
afterEach(() => liveIndex.close());

async function started(notes: Record<string, string>) {
  const { files, projects, ...live } = await liveVault({ ...TASK, ...notes });
  ({ liveIndex } = live);
  return { files, save: (change: PropertyChange) => saveColumnsIn(projects, { project: 'Show', ...change }) };
}

const columnsInIndex = () => {
  const { index } = liveIndex.getSnapshot();
  return index && findProject(index, 'Show')?.board.ownColumns;
};

describe('the columns of a project saved', () => {
  it('are written in its note with their colours, and the rest of it stays as it was', async () => {
    const { files, save } = await started({
      [NOTE]: '---\nowner:  Ada # for now\ncolumns: [To do, Done]\n---\nHello\n',
    });
    const outcome = await save({
      set: { columns: ['Open', 'Closed'], colors: ['Open: blue'] },
      expect: { columns: ['To do', 'Done'], colors: null },
    });
    expect(outcome).toEqual({ ok: true });
    expect(files.contents[NOTE]).toBe(
      '---\nowner:  Ada # for now\ncolumns:\n  - Open\n  - Closed\ncolors:\n  - "Open: blue"\n---\nHello\n',
    );
    expect(columnsInIndex()).toEqual(['Open', 'Closed']);
  });

  it('give a project without a note its own', async () => {
    const { files, save } = await started({});
    expect(await save({ set: { columns: ['Open'] }, expect: { columns: null } })).toEqual({ ok: true });
    expect(files.contents[NOTE]).toBe('---\ncolumns:\n  - Open\n---\n');
    expect(columnsInIndex()).toEqual(['Open']);
  });
});

describe('columns refused write nothing', () => {
  it('when they changed meanwhile, which the index then holds', async () => {
    const { files, save } = await started({ [NOTE]: '---\ncolumns: [To do, Done]\n---\n' });
    const changed = '---\ncolumns: [Mine]\n---\n';
    files.write(NOTE, changed);
    const outcome = await save({ set: { columns: ['Open'] }, expect: { columns: ['To do', 'Done'] } });
    expect(outcome).toEqual({ ok: false, refused: 'conflict' });
    expect(files.contents[NOTE]).toBe(changed);
    expect(columnsInIndex()).toEqual(['Mine']);
  });

  it.each([
    ['its properties cannot be read', '---\nowner: [\n---\n'],
    ['it is not UTF-8', '---\nowner: Ad�\n---\n'],
  ])("when the project's note is there and %s", async (_, broken) => {
    const { files, save } = await started({ [NOTE]: broken });
    const outcome = await save({ set: { columns: ['Open'] }, expect: { columns: null } });
    expect(outcome).toEqual({ ok: false, refused: 'unreadable' });
    expect(files.contents[NOTE]).toBe(broken);
  });
});
