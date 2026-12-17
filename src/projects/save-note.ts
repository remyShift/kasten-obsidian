import {
  PropertyConflictError,
  PropertyWriteError,
  UnreadablePropertiesError,
  updateTask,
  type TaskUpdate,
} from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError, type VaultAccess } from '@/authoring/vault-access';
import type { NoteSave, SaveConflict, SaveOutcome } from '@/features/projects/projects-host';
import { answered, type ProjectsVault } from './answer';

const REFUSALS = [
  [NoteNotFoundError, 'gone'],
  [UnreadablePropertiesError, 'unreadable'],
  [PropertyWriteError, 'unreadable'],
  [NoteEncodingError, 'unreadable'],
] as const;

/** Writes the properties changed in the panel. Its text is only read there, so a save never holds one. */
export async function saveNoteIn(
  projects: ProjectsVault,
  { path, set, expect }: Omit<NoteSave, 'body'>,
): Promise<SaveOutcome> {
  const refusal: { now?: SaveConflict } = {};
  const outcome = await answered(
    projects,
    async ({ vault }) => {
      const now = await conflictOf(vault, path, { set, expect });
      if (now) refusal.now = now;
    },
    REFUSALS,
  );
  return refusal.now ? { ok: false, refused: 'conflict', now: refusal.now } : outcome;
}

/** Null once written; otherwise nothing was, and these are the properties now. */
async function conflictOf(
  vault: Pick<VaultAccess, 'changeNote'>,
  path: string,
  update: TaskUpdate,
): Promise<SaveConflict | null> {
  try {
    await updateTask(vault, path, update);
    return null;
  } catch (error) {
    if (error instanceof PropertyConflictError) return { properties: error.current };
    throw error;
  }
}
