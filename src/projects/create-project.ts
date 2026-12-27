import { createProject, ProjectExistsError } from '@/authoring/projects';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import type { ProjectActions } from '@/features/projects/projects-host';
import { findProjectsFolder, projectsFolderName } from '@/vault-index/projects';
import type { FilledIndex } from '../live-index/live-index';
import { refusalFor, type ProjectsVault } from './answer';

const REFUSALS = [
  [ProjectExistsError, 'exists'],
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid'],
] as const;

export async function createProjectIn(
  { liveIndex, vault }: ProjectsVault,
  name: string,
): ReturnType<ProjectActions['createProject']> {
  const { index } = liveIndex.getSnapshot();
  if (!index) return { ok: false, refused: 'failed' };
  try {
    const project = await createProject({ vault, settings: index.settings }, folderOfProjects(index), name);
    await liveIndex.catchUp();
    return { ok: true, name: project.name };
  } catch (error) {
    return { ok: false, refused: refusalFor(error, REFUSALS) };
  }
}

const folderOfProjects = ({ db, settings }: FilledIndex) =>
  findProjectsFolder(db, settings) ?? projectsFolderName(settings.locale);
