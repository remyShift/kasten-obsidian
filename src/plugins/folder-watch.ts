import { selectAll } from '@/vault-index/sqlite';
import type { FilledIndex } from '../live-index/live-index';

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

  follow({ db, settings }: Pick<FilledIndex, 'db' | 'settings'>): void {
    const former = this.#seen;
    const notes = this.#notesIn(db);
    this.#seen = { settings, notes };
    if (!former || (former.notes === notes && former.settings === settings)) return;
    for (const listener of this.#listeners) listener();
  }

  #notesIn(db: FilledIndex['db']): string {
    const below = `${this.#folder}/`;
    const notes = db.prepare('SELECT path, mtime_ms FROM notes WHERE substr(path, 1, ?) = ? ORDER BY path');
    return JSON.stringify(selectAll(notes, below.length, below));
  }
}
