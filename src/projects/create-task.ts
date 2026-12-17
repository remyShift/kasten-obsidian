import { PropertyWriteError, UnreadablePropertiesError } from '@/authoring/properties';
import { createTask } from '@/authoring/projects';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import type { NewTask, ProjectActions } from '@/features/projects/projects-host';
import type { ProjectsVault } from './create-project';
import { findProject } from './find-project';
import { refusalFor } from './refusal';

const REFUSALS = [
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid'],
  [UnreadablePropertiesError, 'template-broken'],
  [PropertyWriteError, 'template-broken'],
] as const;

/** Creates a task from the project's templates, as the site does. It answers once the index holds it. */
export async function createTaskIn(
  { liveIndex, vault }: ProjectsVault,
  { project: name, ...task }: NewTask,
): ReturnType<ProjectActions['createTask']> {
  const { index } = liveIndex.getSnapshot();
  const project = index && findProject(index, name);
  if (!project) return { ok: false, refused: 'failed' };
  try {
    await createTask({ vault, settings: index.settings }, project, { ...task, createdAt: new Date() });
    await liveIndex.catchUp();
    return { ok: true };
  } catch (error) {
    return { ok: false, refused: refusalFor(error, REFUSALS) };
  }
}
