import type { NoteChange } from '@/vault-index/graph-changes';
import type { VaultEvent, VaultFile } from './vault-notes';

export interface ChangePlan {
  moves: Exclude<NoteChange, { kind: 'written' }>[];
  toRead: VaultFile[];
}

interface IndexedNotes {
  indexed: Iterable<string>;
  isIndexed: (path: string) => boolean;
}

/**
 * One created then renamed is only read: `applyNoteChanges` refuses to rename a note the index does not hold
 * (Kasten's ADR 0037).
 */
export function planChanges(events: VaultEvent[], { indexed, isIndexed }: IndexedNotes): ChangePlan {
  const held = new Set(indexed);
  const moves: ChangePlan['moves'] = [];
  const toRead = new Map<string, VaultFile>();

  const read = (file: VaultFile) => {
    if (isIndexed(file.path)) toRead.set(file.path, file);
  };
  const remove = (path: string) => {
    toRead.delete(path);
    if (held.delete(path)) moves.push({ kind: 'deleted', path });
  };
  const rename = (from: string, file: VaultFile) => {
    if (!held.has(from) || !isIndexed(file.path)) {
      remove(from);
      read(file);
      return;
    }
    if (toRead.delete(from)) read(file);
    held.delete(from);
    held.add(file.path);
    moves.push({ kind: 'renamed', from, to: file.path });
  };

  for (const event of events) {
    if (event.kind === 'written') read(event.file);
    else if (event.kind === 'deleted') remove(event.path);
    else rename(event.from, event.file);
  }
  return { moves, toRead: [...toRead.values()] };
}
