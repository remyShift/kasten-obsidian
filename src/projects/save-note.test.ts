// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findProject } from '@/authoring/find-project';
import type { NoteSave, PropertyChange } from '@/features/projects/projects-host';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { saveNoteIn } from './save-note';

const TASK = 'Projects/Show/Labels.md';
const NOTE = '---\nowner:  Ada # for now\nstatus: To do\ndue: 2026-12-18\n---\nPrint them.\n';
const DONE: PropertyChange = { set: { status: 'Done' }, expect: { status: 'To do' } };

let liveIndex: LiveIndex;
beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-17T12:00'), toFake: ['Date'] }));
afterEach(() => {
  liveIndex.close();
  vi.useRealTimers();
});

async function started() {
  const { files, projects, ...live } = await liveVault({ [TASK]: NOTE });
  ({ liveIndex } = live);
  return { files, save: (change: Omit<NoteSave, 'path'>) => saveNoteIn(projects, { path: TASK, ...change }) };
}

const propertiesInIndex = () => {
  const { index } = liveIndex.getSnapshot();
  return index && findProject(index, 'Show')?.board.tasks[0]?.properties;
};

describe('the properties of a note saved', () => {
  it('are the only lines written, with the new status dated, and are in the index by the time it answers', async () => {
    const { files, save } = await started();
    const change = { set: { status: 'Done', due: null, room: 'B2' }, expect: { status: 'To do', due: '2026-12-18' } };
    expect(await save({ ...change, expect: { ...change.expect, room: null } })).toEqual({ ok: true });
    expect(files.contents[TASK]).toBe(
      '---\nowner:  Ada # for now\nstatus: Done\nroom: B2\nhistory:\n  - 2026-12-17 Done\n---\nPrint them.\n',
    );
    expect(propertiesInIndex()).toMatchObject({ status: 'Done', room: 'B2' });
  });
});

describe('the text of a note saved', () => {
  const TEXT = 'Print them.\n';
  const edited = (text: string) => ({ set: {}, expect: {}, body: { text, version: TEXT } });

  it('takes the place of the former one, with the properties changed beside it', async () => {
    const { files, save } = await started();
    expect(await save({ ...DONE, body: { text: 'Print *two*.\n', version: TEXT } })).toEqual({ ok: true });
    expect(files.contents[TASK]).toBe(
      '---\nowner:  Ada # for now\nstatus: Done\ndue: 2026-12-18\nhistory:\n  - 2026-12-17 Done\n---\nPrint *two*.\n',
    );
  });

  it('is refused over one changed meanwhile, and says what it is now', async () => {
    const { files, save } = await started();
    const changed = NOTE.replace(TEXT, 'Cut them.\n');
    files.write(TASK, changed);
    const now = { body: 'Cut them.\n', bodyVersion: 'Cut them.\n' };
    expect(await save(edited('Fold them.\n'))).toEqual({ ok: false, refused: 'conflict', now });
    expect(files.contents[TASK]).toBe(changed);
  });

  it('is refused when the note would read it as properties', async () => {
    const { files, save } = await started();
    files.write(TASK, TEXT);
    const refused = { ok: false, refused: 'body-reads-as-properties' };
    expect(await save(edited('---\nroom: B2\n---\n'))).toEqual(refused);
    expect(files.contents[TASK]).toBe(TEXT);
  });
});

describe('a save refused writes nothing', () => {
  it('when one changed meanwhile, and says what they all are now', async () => {
    const { files, save } = await started();
    const changed = NOTE.replace('To do', 'In progress');
    files.write(TASK, changed);
    expect(await save(DONE)).toEqual({
      ok: false,
      refused: 'conflict',
      now: { properties: { owner: 'Ada', status: 'In progress', due: '2026-12-18' } },
    });
    expect(files.contents[TASK]).toBe(changed);
    expect(propertiesInIndex()).toMatchObject({ status: 'In progress' });
  });

  it('when the note is gone', async () => {
    const { files, save } = await started();
    files.delete(TASK);
    expect(await save(DONE)).toEqual({ ok: false, refused: 'gone' });
    expect(files.contents).toEqual({});
  });

  it.each([
    ['its properties can no longer be read', '---\nstatus: To do\nowner: [\n---\n'],
    ['it is not UTF-8', '---\nstatus: To do\n---\nd�j� vu'],
  ])('when %s', async (_, broken) => {
    const { files, save } = await started();
    files.write(TASK, broken);
    expect(await save(DONE)).toEqual({ ok: false, refused: 'unreadable' });
    expect(files.contents[TASK]).toBe(broken);
  });
});
