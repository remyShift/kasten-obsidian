import type { SettingsMessages } from './messages';

export interface VaultContents {
  messages: SettingsMessages;
  folders: () => string[];
  notes: () => string[];
}

export const isNote = ({ extension }: { extension: string }) => extension === 'md';

export const reasonAgainstFolder = ({ messages, folders }: VaultContents, folder: string): string | undefined =>
  folder && !folders().includes(folder) ? messages.noSuchFolder(folder) : undefined;

export const reasonAgainstNote = ({ messages, notes }: VaultContents, path: string): string | undefined =>
  path && !notes().some((note) => [note, note.replace(/\.md$/, '')].includes(path))
    ? messages.noSuchNote(path)
    : undefined;
