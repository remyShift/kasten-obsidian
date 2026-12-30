import { PropertyWriteError, UnreadablePropertiesError } from '@/authoring/properties';
import { createTask } from '@/authoring/projects';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import type { NewTask, ProjectActions } from '@/features/projects/projects-host';
import { answered, dateFormatOf, projectNamed, type ProjectsVault } from './answer';

const REFUSALS = [
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid'],
  [UnreadablePropertiesError, 'template-broken'],
  [PropertyWriteError, 'template-broken'],
] as const;

export function createTaskIn(
  projects: ProjectsVault,
  { project, ...task }: NewTask,
): ReturnType<ProjectActions['createTask']> {
  return answered(
    projects,
    (authoring, index) => {
      const { ref, board } = projectNamed(index, project);
      if (task.parent !== undefined && !board.tasks.some(({ path }) => path === task.parent))
        throw new Error(`Not a task of ${project}: ${task.parent}`);
      return createTask(authoring, ref, { ...task, createdAt: new Date(), dateFormat: dateFormatOf(index) });
    },
    REFUSALS,
  );
}
