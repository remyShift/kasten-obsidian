// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findProject } from '@/authoring/find-project';
import type { LiveIndex } from '../live-index/live-index';
import { liveVault } from '../testing/live-vault';
import { deleteTaskIn } from './delete-task';

const TASK = 'Projects/Show/Labels.md';
const SUBTASK = 'Projects/Show/Print.md';
const NOTES = { 'Projects/Show/Show.md': '', [TASK]: '---\nstatus: To do\n---\n', 'Projects/Show/Plan.md': 'A plan.' };

let liveIndex: LiveIndex;
afterEach(() => liveIndex.close());

/** Obsidian's confirmation, answered with yes unless told otherwise. */
async function started() {
  const { files, projects, ...live } = await liveVault(NOTES);
  ({ liveIndex } = live);
  const askToDelete = vi.fn((path: string) => {
    files.delete(path);
    return Promise.resolve(true);
  });
  return { files, askToDelete, remove: (path = TASK) => deleteTaskIn({ ...projects, askToDelete }, path) };
}

const tasksInIndex = () => {
  const { index } = liveIndex.getSnapshot();
  return index && findProject(index, 'Show')?.board.tasks.map(({ path }) => path);
};

describe('a task deleted', () => {
  it('goes the way Obsidian deletes a note, and is out of the index by the time it answers', async () => {
    const { askToDelete, remove } = await started();
    expect(await remove()).toEqual({ ok: true });
    expect(askToDelete).toHaveBeenCalledExactlyOnceWith(TASK);
    expect(tasksInIndex()).toEqual([]);
  });

  it('stays when the user says no', async () => {
    const { askToDelete, remove } = await started();
    askToDelete.mockResolvedValue(false);
    expect(await remove()).toEqual({ ok: false, refused: 'cancelled' });
    expect(tasksInIndex()).toEqual([TASK]);
  });
});

describe('a deletion refused asks nothing', () => {
  it('when the task has a sub-task, even one the page does not show yet', async () => {
    const { files, askToDelete, remove } = await started();
    files.write(SUBTASK, '---\nstatus: To do\nparent: "[[Labels]]"\n---\n');
    expect(await remove()).toEqual({ ok: false, refused: 'has-subtasks' });
    expect(askToDelete).not.toHaveBeenCalled();
  });

  it('when the task is gone', async () => {
    const { files, askToDelete, remove } = await started();
    files.delete(TASK);
    expect(await remove()).toEqual({ ok: false, refused: 'gone' });
    expect(askToDelete).not.toHaveBeenCalled();
  });

  it.each(['Projects/Show/Plan.md', 'Elsewhere.md'])('when it is not a task of a project: %s', async (path) => {
    const { askToDelete, remove } = await started();
    expect(await remove(path)).toEqual({ ok: false, refused: 'gone' });
    expect(askToDelete).not.toHaveBeenCalled();
  });
});

it('is said to have failed when Obsidian could not delete it, and the console says why', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { askToDelete, remove } = await started();
  const trouble = new Error('no trash');
  askToDelete.mockRejectedValue(trouble);
  expect(await remove()).toEqual({ ok: false, refused: 'failed' });
  expect(logged).toHaveBeenCalledExactlyOnceWith(trouble);
  logged.mockRestore();
});
