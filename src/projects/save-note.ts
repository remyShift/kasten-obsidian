import { bodyChange } from '@/authoring/body-change';
import {
  BodyConflictError,
  BodyReadsAsPropertiesError,
  PropertyConflictError,
  PropertyWriteError,
  UnreadablePropertiesError,
  updateTask,
  type TaskUpdate,
} from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError, type VaultAccess } from '@/authoring/vault-access';
import type { NoteSave, SaveConflict, SaveOutcome } from '@/features/projects/projects-host';
import { answered, dateFormatOf, type ProjectsVault } from './answer';

const REFUSALS = [
  [NoteNotFoundError, 'gone'],
  [UnreadablePropertiesError, 'unreadable'],
  [PropertyWriteError, 'unreadable'],
  [NoteEncodingError, 'unreadable'],
  [BodyReadsAsPropertiesError, 'body-reads-as-properties'],
] as const;

export const versionOf = (body: string) => body;

export async function saveNoteIn(projects: ProjectsVault, { path, set, expect, body }: NoteSave): Promise<SaveOutcome> {
  const refusal: { now?: SaveConflict } = {};
  const outcome = await answered(
    projects,
    async ({ vault }, index) => {
      const text = body && bodyChange(body, versionOf);
      const now = await conflictOf(vault, path, { set, expect, body: text, dateFormat: dateFormatOf(index) });
      if (now) refusal.now = now;
    },
    REFUSALS,
  );
  return refusal.now ? { ok: false, refused: 'conflict', now: refusal.now } : outcome;
}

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
    if (error instanceof BodyConflictError) return { body: error.current.body, bodyVersion: error.current.version };
    throw error;
  }
}
