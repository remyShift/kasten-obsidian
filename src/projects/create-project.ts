import { createProject, ProjectExistsError } from '@/authoring/projects';
import { InvalidNotePathError, NoteExistsError, type VaultAccess } from '@/authoring/vault-access';
import type { ProjectActions, ProjectRefusal } from '@/features/projects/projects-host';
import { findProjectsFolder, projectsFolderName } from '@/vault-index/projects';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';

export interface ProjectsVault {
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'catchUp'>;
  vault: VaultAccess;
}

/**
 * Creates the project's folder with its note and its Bases file, as the site does, in the projects folder or the one a
 * vault without any is given. It answers once the index holds the project, which is opened next.
 */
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
    return { ok: false, refused: refusalOf(error) };
  }
}

const folderOfProjects = ({ db, settings }: FilledIndex) =>
  findProjectsFolder(db, settings) ?? projectsFolderName(settings.locale);

function refusalOf(error: unknown): ProjectRefusal {
  if (error instanceof ProjectExistsError || error instanceof NoteExistsError) return 'exists';
  if (error instanceof InvalidNotePathError) return 'invalid';
  // The page only says it failed: the reason is for whoever looks for it.
  console.error(error);
  return 'failed';
}
