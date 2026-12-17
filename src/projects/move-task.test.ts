// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectBoard } from '@/vault-index/projects';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { moveTaskIn } from './move-task';

const TASK = 'Projects/Show/Labels.md';
const NOON = new Date('2026-12-17T12:00');

let liveIndex: LiveIndex;
beforeEach(() => vi.useFakeTimers({ now: NOON, toFake: ['Date'] }));
afterEach(() => {
  liveIndex.close();
  vi.useRealTimers();
});

async function started(task: string) {
  const { files, projects, ...live } = await liveVault({ [TASK]: task });
  ({ liveIndex } = live);
  return { files, move: (from: string | number, to: string) => moveTaskIn(projects, { path: TASK, from, to }) };
}

function statusInIndex(): string | undefined {
  const { index } = liveIndex.getSnapshot();
  return index ? projectBoard(index.db, index.settings, 'Projects/Show')?.tasks[0]?.status : undefined;
}

describe('a task moved', () => {
  it('has its new status, dated in its history, and not another byte changed', async () => {
    const { files, move } = await started(
      '---\r\nowner:   "Ada"  # for now\r\nstatus: To do\r\nhistory:\r\n- 2026-12-01 To do\r\n---\r\n\r\nstatus: To do\t\r\n',
    );
    expect(await move('To do', 'Done')).toEqual({ ok: true });
    expect(files.contents[TASK]).toBe(
      '---\r\nowner:   "Ada"  # for now\r\nstatus: Done\r\nhistory:\r\n- 2026-12-01 To do\r\n- 2026-12-17 Done\r\n---\r\n\r\nstatus: To do\t\r\n',
    );
  });

  it('is in the index by the time it answers', async () => {
    const { move } = await started('---\nstatus: To do\n---\n');
    await move('To do', 'Done');
    expect(statusInIndex()).toBe('Done');
  });

  it('goes from a status its note writes as a number', async () => {
    const { move } = await started('---\nstatus: 2026\n---\n');
    expect(await move(2026, 'Done')).toEqual({ ok: true });
  });
});

describe('a move refused writes nothing', () => {
  it('when the status changed meanwhile, which the index then holds', async () => {
    const { files, move } = await started('---\nstatus: To do\n---\n');
    files.write(TASK, '---\nstatus: In progress\n---\n');
    expect(await move('To do', 'Done')).toEqual({ ok: false, refused: 'conflict' });
    expect(files.contents[TASK]).toBe('---\nstatus: In progress\n---\n');
    expect(statusInIndex()).toBe('In progress');
  });

  it('when the note is gone', async () => {
    const { files, move } = await started('---\nstatus: To do\n---\n');
    files.delete(TASK);
    expect(await move('To do', 'Done')).toEqual({ ok: false, refused: 'gone' });
    expect(files.contents).toEqual({});
    expect(statusInIndex()).toBeUndefined();
  });

  it.each([
    ['its properties can no longer be read', '---\nstatus: To do\nowner: [\n---\n'],
    ['it is not UTF-8', '---\nstatus: To do\n---\nd�j� vu'],
  ])('when %s', async (_, broken) => {
    const { files, move } = await started('---\nstatus: To do\n---\n');
    files.write(TASK, broken);
    expect(await move('To do', 'Done')).toEqual({ ok: false, refused: 'unreadable' });
    expect(files.contents[TASK]).toBe(broken);
  });

  it('when Obsidian could not write it, and the console says why', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { files, move } = await started('---\nstatus: To do\n---\n');
    const trouble = new Error('disk full');
    vi.spyOn(files, 'process').mockRejectedValue(trouble);
    expect(await move('To do', 'Done')).toEqual({ ok: false, refused: 'failed' });
    expect(logged).toHaveBeenCalledExactlyOnceWith(trouble);
    logged.mockRestore();
  });
});
