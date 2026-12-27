import type { SourceFile } from '@/vault-index/graph-builder';

export interface VaultFile {
  path: string;
  read: () => Promise<SourceFile | null>;
}

export type VaultEvent =
  | { kind: 'written'; file: VaultFile }
  | { kind: 'renamed'; from: string; file: VaultFile }
  | { kind: 'deleted'; path: string };

export interface VaultNotes {
  list: () => VaultFile[];
  files: () => string[];
}
