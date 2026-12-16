import type { NoteChange } from '@/vault-index/graph-changes';
import type { VaultEvent, VaultFile } from './vault-notes';

export interface ChangePlan {
  /** The renames and deletions, in the order they happened: they need no reading. */
  moves: Exclude<NoteChange, { kind: 'written' }>[];
  /** The notes to read once the moves are known, each under the last name it was given. */
  toRead: VaultFile[];
}

interface IndexedNotes {
  /** The paths the index holds. */
  indexed: Iterable<string>;
  /** Whether a file at this path belongs in the index: a note, and not one the settings exclude. */
  isIndexed: (path: string) => boolean;
}

/**
 * What a batch of events changes in the index. A note saved ten times is read once, and one created then renamed
 * is only read: `applyNoteChanges` refuses to rename a note the index does not hold (Kasten's ADR 0037).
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
