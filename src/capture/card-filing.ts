import { captureNote } from '@/authoring/capture';
import { InvalidNotePathError, NoteExistsError, type VaultAccess } from '@/authoring/vault-access';
import type { Filed } from '@/features/archivist/archivist-host';
import type { Card } from '@/features/capture/CaptureDialog';
import type { VaultSettings } from '@/settings/settings';
import { noteHref } from '../pane/links';
import { refusalFor } from '../projects/answer';

export type FileCard = (card: Card) => Promise<Filed>;

export interface CardFiling {
  vault: Pick<VaultAccess, 'readNote' | 'createNote'>;
  readSettings: () => Promise<VaultSettings>;
  folder: () => string;
}

const REFUSALS = [
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid-title'],
] as const;

export function cardFiling({ vault, readSettings, folder }: CardFiling): FileCard {
  return async (card) => {
    try {
      const settings = { ...(await readSettings()), captureFolder: folder().replaceAll(/^\/+|\/+$/g, '') };
      const path = await captureNote({ vault, settings }, card, new Date());
      return { ok: true, path, href: noteHref(path.normalize('NFC')) };
    } catch (error) {
      return { ok: false, refused: refusalFor(error, REFUSALS) };
    }
  };
}
