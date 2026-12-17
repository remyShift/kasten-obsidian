import {
  PropertyConflictError,
  PropertyWriteError,
  UnreadablePropertiesError,
  updateTask,
} from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError } from '@/authoring/vault-access';
import type { ProjectActions, TaskMove } from '@/features/projects/projects-host';
import type { ProjectsVault } from './create-project';
import { refusalFor } from './refusal';

const REFUSALS = [
  [PropertyConflictError, 'conflict'],
  [NoteNotFoundError, 'gone'],
  [UnreadablePropertiesError, 'unreadable'],
  [PropertyWriteError, 'unreadable'],
  [NoteEncodingError, 'unreadable'],
] as const;

/**
 * Writes a task's new status, and dates it in its history. It answers once the index holds the move, or the change that
 * made it refuse.
 */
export async function moveTaskIn(
  { liveIndex, vault }: ProjectsVault,
  { path, from, to }: TaskMove,
): ReturnType<ProjectActions['moveTask']> {
  try {
    await updateTask(vault, path, { set: { status: to }, expect: { status: from } });
    return { ok: true };
  } catch (error) {
    return { ok: false, refused: refusalFor(error, REFUSALS) };
  } finally {
    await liveIndex.catchUp();
  }
}
