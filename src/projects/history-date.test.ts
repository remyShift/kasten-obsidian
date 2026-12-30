// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { createTaskIn } from './create-task';
import { moveTaskIn } from './move-task';
import { saveNoteIn } from './save-note';

const TASK = 'Projects/Show/Labels.md';
const DAY_FIRST = { configFiles: { 'templates.json': JSON.stringify({ dateFormat: 'DD-MM-YYYY' }) } };

let liveIndex: LiveIndex;
beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-17T12:00'), toFake: ['Date'] }));
afterEach(() => {
  liveIndex.close();
  vi.useRealTimers();
});

async function started(task: string) {
  const { files, projects, ...live } = await liveVault({ 'Projects/Show/Show.md': '', [TASK]: task }, DAY_FIRST);
  ({ liveIndex } = live);
  return { files, projects };
}

describe("a status is dated in the vault's format (Kasten's ADR 0053)", () => {
  it('when a card is dropped in another column', async () => {
    const { files, projects } = await started('---\nstatus: To do\n---\n');
    await moveTaskIn(projects, { path: TASK, from: 'To do', to: 'Done' });
    expect(files.contents[TASK]).toBe('---\nstatus: Done\nhistory:\n  - 17-12-2026 Done\n---\n');
  });

  it('when it is saved from the panel', async () => {
    const { files, projects } = await started('---\nstatus: To do\n---\n');
    await saveNoteIn(projects, { path: TASK, set: { status: 'Done' }, expect: { status: 'To do' } });
    expect(files.contents[TASK]).toBe('---\nstatus: Done\nhistory:\n  - 17-12-2026 Done\n---\n');
  });

  it('when its task is created', async () => {
    const { files, projects } = await started('');
    await createTaskIn(projects, { project: 'Show', status: 'To do', title: 'Print' });
    expect(files.contents['Projects/Show/Tasks/Print.md']).toBe(
      '---\nstatus: To do\nhistory:\n  - 17-12-2026 To do\n---\n',
    );
  });

  it('but in YYYY-MM-DD after a history written so', async () => {
    const { files, projects } = await started('---\nstatus: To do\nhistory:\n  - 2026-12-01 To do\n---\n');
    await moveTaskIn(projects, { path: TASK, from: 'To do', to: 'Done' });
    expect(files.contents[TASK]).toContain('  - 2026-12-01 To do\n  - 2026-12-17 Done\n');
  });
});
