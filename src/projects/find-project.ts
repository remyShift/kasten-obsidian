import type { ProjectRef } from '@/authoring/projects';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findProjectsFolder, projectBoard, type ProjectBoard } from '@/vault-index/projects';
import { pluck } from '@/vault-index/sqlite';
import type { FilledIndex } from '../live-index/live-index';

export interface FoundProject {
  /** As Kasten's authoring takes it. */
  ref: ProjectRef;
  board: ProjectBoard;
}

/**
 * The project of this name, null when the index holds none. Kasten's own `findProject` does the same, inside a route of
 * the site that the plugin cannot import: this one goes once Kasten shares it.
 */
export function findProject({ db, settings }: FilledIndex, name: string): FoundProject | null {
  const root = findProjectsFolder(db, settings);
  if (!root || !name) return null;
  const board = projectBoard(db, settings, `${root}/${name}`);
  if (!board) return null;
  const { project, properties, tasks, notes } = board;
  const resolve = createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]);
  const ref: ProjectRef = {
    name: project.name,
    folder: project.folder,
    root,
    properties,
    findNote: (target) => resolve(target, project.folder),
    notes: [...tasks, ...notes].map(({ path }) => path),
  };
  return { ref, board };
}
