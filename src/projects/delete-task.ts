import { findProject } from '@/authoring/find-project';
import type { DeletionRefusal, Outcome } from '@/features/projects/projects-host';
import { findProjectsFolder } from '@/vault-index/projects';
import type { FilledIndex } from '../live-index/live-index';
import { refusalFor, type ProjectsVault } from './answer';

export interface DeletingVault extends Pick<ProjectsVault, 'liveIndex'> {
  askToDelete: (path: string) => Promise<boolean>;
}

const refused = (refusal: DeletionRefusal) => ({ ok: false, refused: refusal }) as const;

export async function deleteTaskIn(
  { liveIndex, askToDelete }: DeletingVault,
  path: string,
): Promise<Outcome<DeletionRefusal>> {
  // A sub-task written an instant ago counts.
  await liveIndex.catchUp();
  const { index } = liveIndex.getSnapshot();
  const task = index && taskAt(index, path);
  if (!task) return refused('gone');
  if (task.subtasks.length > 0) return refused('has-subtasks');
  try {
    if (!(await askToDelete(path))) return refused('cancelled');
    await liveIndex.catchUp();
    return { ok: true };
  } catch (error) {
    return refused(refusalFor(error, []));
  }
}

function taskAt(index: FilledIndex, path: string) {
  const root = findProjectsFolder(index.db, index.settings);
  if (root === null || !path.startsWith(`${root}/`)) return null;
  const [project = ''] = path.slice(root.length + 1).split('/');
  return findProject(index, project)?.board.tasks.find((task) => task.path === path) ?? null;
}
