import type { SourceFile } from '@/vault-index/graph-builder';

/** A file of the vault, as an event or a listing names it. */
export interface VaultFile {
  /** From the vault's root, in Unicode NFC, as the index writes paths. */
  path: string;
  /** Null once the file is gone: its deletion is then on its way. */
  read: () => Promise<SourceFile | null>;
}

export type VaultEvent =
  /** Created, or its content changed. */
  | { kind: 'written'; file: VaultFile }
  | { kind: 'renamed'; from: string; file: VaultFile }
  | { kind: 'deleted'; path: string };

/** What the index needs from the vault. `src/obsidian/` gives it through the Obsidian API. */
export interface VaultNotes {
  /** The notes, those the settings leave out too. */
  list: () => VaultFile[];
  /** The path of every file, a note or not, in Unicode NFC. */
  files: () => string[];
}
