// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectBoard } from '@/vault-index/projects';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { createTaskIn } from './create-task';

const NOON = new Date('2026-12-17T12:00');

let liveIndex: LiveIndex;
beforeEach(() => vi.useFakeTimers({ now: NOON, toFake: ['Date'] }));
afterEach(() => {
  liveIndex.close();
  vi.useRealTimers();
});

async function started(notes: Record<string, string>, options: Parameters<typeof liveVault>[1] = {}) {
  const { files, projects, ...live } = await liveVault({ 'Projects/Show/Show.md': '', ...notes }, options);
  ({ liveIndex } = live);
  const create = (title: string, project = 'Show') => createTaskIn(projects, { project, status: 'To do', title });
  return { files, create };
}

const statuses = () => {
  const { index } = liveIndex.getSnapshot();
  const board = index && projectBoard(index.db, index.settings, 'Projects/Show');
  return Object.fromEntries(board?.tasks.map(({ title, status }) => [title, status]) ?? []);
};

describe('a task created', () => {
  it('is a note in the tasks folder of its project, with the status of its column, dated, in the index by the time it answers', async () => {
    const { files, create } = await started({});
    expect(await create('Print: labels')).toEqual({ ok: true });
    expect(files.contents['Projects/Show/Tasks/Print labels.md']).toBe(
      '---\nstatus: To do\nhistory:\n  - 2026-12-17 To do\n---\n',
    );
    expect(statuses()).toEqual({ 'Print labels': 'To do' });
  });

  it("starts from the general template completed by the project's own, in the tasks folder", async () => {
    const { files, create } = await started(
      {
        'Templates/General.md': '---\nstatus:\ncreated: "{{date}}"\n---\n',
        'Templates/Own.md': '---\nowner: Ada\n---\n# {{title}}\n',
        'Projects/Show/Show.md': '---\ntemplate: "[[Own]]"\n---\n',
      },
      {
        configFiles: { 'templates.json': JSON.stringify({ folder: 'Templates' }) },
        own: { taskTemplate: 'Templates/General.md', tasksFolder: 'Cards' },
      },
    );
    expect(await create('Print labels')).toEqual({ ok: true });
    const note = files.contents['Projects/Show/Cards/Print labels.md'];
    expect(note).toContain('owner: Ada');
    expect(note).toMatch(/created: "?2026-12-17"?\n/);
    expect(note).toContain('status: To do');
    expect(note).toMatch(/---\n# Print labels\n$/);
  });

  it('starts from the general template at the root of the vault, not from another note of its name', async () => {
    const { files, create } = await started(
      { 'Task.md': '---\nstatus:\nfrom: root\n---\n', 'Templates/Task.md': '---\nstatus:\nfrom: folder\n---\n' },
      {
        configFiles: { 'templates.json': JSON.stringify({ folder: 'Templates' }) },
        own: { taskTemplate: 'Task.md' },
      },
    );
    expect(await create('Print labels')).toEqual({ ok: true });
    expect(files.contents['Projects/Show/Tasks/Print labels.md']).toContain('from: root');
  });
});

describe('a sub-task', () => {
  const PARENT = 'Projects/Show/Labels.md';
  const NOTES = { [PARENT]: '---\nstatus: To do\n---\n', 'Projects/Other/Far.md': '---\nstatus: To do\n---\n' };
  const createUnder = async (parent: string) => {
    const { files, projects, ...live } = await liveVault(NOTES);
    ({ liveIndex } = live);
    const outcome = await createTaskIn(projects, { project: 'Show', status: 'To do', title: 'Print', parent });
    return { outcome, files };
  };

  it('names its parent in its note', async () => {
    const { outcome, files } = await createUnder(PARENT);
    expect(outcome).toEqual({ ok: true });
    expect(files.contents['Projects/Show/Tasks/Print.md']).toContain('parent: "[[Projects/Show/Labels|Labels]]"');
  });

  it.each(['Projects/Show/Gone.md', 'Projects/Other/Far.md'])(
    'is not created under a note that is not a task of its project: %s',
    async (parent) => {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { outcome, files } = await createUnder(parent);
      expect(outcome).toEqual({ ok: false, refused: 'failed' });
      expect(files.contents).toEqual(NOTES);
      logged.mockRestore();
    },
  );
});

describe('a task refused writes nothing', () => {
  it.each([
    ['another note of the project has its name, whatever its case and its folder', 'PRINT labels'],
    ["it is the project's own name", 'show'],
  ])('and is said to exist when %s', async (_, title) => {
    const { files, create } = await started({ 'Projects/Show/Papers/Print labels.md': 'mine' });
    const before = files.contents;
    expect(await create(title)).toEqual({ ok: false, refused: 'exists' });
    expect(files.contents).toEqual(before);
  });

  it('and is said to be invalid when nothing of its title can name a note', async () => {
    const { files, create } = await started({});
    expect(await create('???')).toEqual({ ok: false, refused: 'invalid' });
    expect(files.files()).toEqual(['Projects/Show/Show.md']);
  });

  it("and the template is said to be broken when its properties can't be read", async () => {
    const { files, create } = await started({ 'Projects/Task template.md': '---\nowner: [\n---\n' });
    const before = files.contents;
    expect(await create('Print labels')).toEqual({ ok: false, refused: 'template-broken' });
    expect(files.contents).toEqual(before);
  });

  it('and is said to have failed when its project is gone', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { files, create } = await started({});
    expect(await create('Print labels', 'Gone')).toEqual({ ok: false, refused: 'failed' });
    expect(files.files()).toEqual(['Projects/Show/Show.md']);
    logged.mockRestore();
  });
});
