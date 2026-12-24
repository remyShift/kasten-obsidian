import { selectAll } from '@/vault-index/sqlite';
import type { FilledIndex } from '../live-index/live-index';

/** Tells a page of its folder's changes, once the index it asks holds them (docs/adr/0023). */
export class FolderWatch {
  readonly #folder: string;
  readonly #listeners = new Set<() => void>();
  #seen: { settings: FilledIndex['settings']; notes: string } | null = null;

  constructor(folder: string) {
    this.#folder = folder;
  }

  readonly listen = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Called with each new index: most are about notes of other folders. The first is what the page was opened on. */
  follow({ db, settings }: Pick<FilledIndex, 'db' | 'settings'>): void {
    const former = this.#seen;
    const notes = this.#notesIn(db);
    this.#seen = { settings, notes };
    // The settings name the statuses of a folder whose own note names none.
    if (!former || (former.notes === notes && former.settings === settings)) return;
    for (const listener of this.#listeners) listener();
  }

  #notesIn(db: FilledIndex['db']): string {
    const below = `${this.#folder}/`;
    const notes = db.prepare('SELECT path, mtime_ms FROM notes WHERE substr(path, 1, ?) = ? ORDER BY path');
    return JSON.stringify(selectAll(notes, below.length, below));
  }
}
