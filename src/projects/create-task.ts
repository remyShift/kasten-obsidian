import { PropertyWriteError, UnreadablePropertiesError } from '@/authoring/properties';
import { createTask } from '@/authoring/projects';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import type { NewTask, ProjectActions } from '@/features/projects/projects-host';
import { answered, projectNamed, type ProjectsVault } from './answer';

const REFUSALS = [
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid'],
  [UnreadablePropertiesError, 'template-broken'],
  [PropertyWriteError, 'template-broken'],
] as const;

/** Creates a task from the project's templates, as the site does. */
export function createTaskIn(
  projects: ProjectsVault,
  { project, ...task }: NewTask,
): ReturnType<ProjectActions['createTask']> {
  return answered(
    projects,
    (authoring, index) => createTask(authoring, projectNamed(index, project).ref, { ...task, createdAt: new Date() }),
    REFUSALS,
  );
}
