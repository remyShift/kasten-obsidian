import type { SettingsMessages } from './messages';

/** What the vault holds, for the fields that name a folder or a note of it. */
export interface VaultContents {
  messages: SettingsMessages;
  /** Every folder and every note of the vault, as it is now. */
  folders: () => string[];
  notes: () => string[];
}

/** For the list Obsidian offers in a field that names a file. */
export const isNote = ({ extension }: { extension: string }) => extension === 'md';

export const reasonAgainstFolder = ({ messages, folders }: VaultContents, folder: string): string | undefined =>
  folder && !folders().includes(folder) ? messages.noSuchFolder(folder) : undefined;

/** With or without `.md`. */
export const reasonAgainstNote = ({ messages, notes }: VaultContents, path: string): string | undefined =>
  path && !notes().some((note) => [note, note.replace(/\.md$/, '')].includes(path))
    ? messages.noSuchNote(path)
    : undefined;
