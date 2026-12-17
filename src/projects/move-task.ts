import {
  PropertyConflictError,
  PropertyWriteError,
  UnreadablePropertiesError,
  updateTask,
} from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError } from '@/authoring/vault-access';
import type { ProjectActions, TaskMove } from '@/features/projects/projects-host';
import { answered, type ProjectsVault } from './answer';

const REFUSALS = [
  [PropertyConflictError, 'conflict'],
  [NoteNotFoundError, 'gone'],
  [UnreadablePropertiesError, 'unreadable'],
  [PropertyWriteError, 'unreadable'],
  [NoteEncodingError, 'unreadable'],
] as const;

/** Writes a task's new status, and dates it in its history. */
export function moveTaskIn(
  projects: ProjectsVault,
  { path, from, to }: TaskMove,
): ReturnType<ProjectActions['moveTask']> {
  const update = { set: { status: to }, expect: { status: from } };
  return answered(projects, ({ vault }) => updateTask(vault, path, update), REFUSALS);
}
