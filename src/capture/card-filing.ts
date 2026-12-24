import { captureNote } from '@/authoring/capture';
import { InvalidNotePathError, NoteExistsError, type VaultAccess } from '@/authoring/vault-access';
import type { Filed } from '@/features/archivist/archivist-host';
import type { Card } from '@/features/capture/CaptureDialog';
import type { VaultSettings } from '@/settings/settings';
import { noteHref } from '../pane/links';
import { refusalFor } from '../projects/answer';

/** Makes a note of a card, a new one or a draft of the archivist, and answers for it. */
export type FileCard = (card: Card) => Promise<Filed>;

export interface CardFiling {
  vault: Pick<VaultAccess, 'readNote' | 'createNote'>;
  /** As they are now: the index has those it was read with, until the vault is read again. */
  readSettings: () => Promise<VaultSettings>;
  /** The folder chosen for the cards, else the one Obsidian puts new notes in; `/` for the top of the vault. */
  folder: () => string;
}

const REFUSALS = [
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid-title'],
] as const;

/** Never over another note (docs/adr/0010). */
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
