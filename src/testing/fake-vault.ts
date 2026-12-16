import type { VaultEvent, VaultFile, VaultNotes } from '../live-index/vault-notes';

/** A vault in memory that tells what happens to it, as Obsidian does: the test's side of the one seam with Obsidian. */
export class FakeVault implements VaultNotes {
  /** Set to make every reading fail, as a disk error would. */
  readingError: Error | null = null;
  /** The paths whose reading fails while the others can be read, as a file without permissions. */
  readonly unreadable = new Set<string>();
  /** When its files were created. */
  createdAt = new Date(0);
  /** How many times a file was read. */
  readings = 0;
  readonly #files = new Map<string, { raw: string; mtimeMs: number }>();
  #clock = 1;
  #listener: (event: VaultEvent) => void = () => {};

  constructor(files: Record<string, string> = {}) {
    for (const [path, raw] of Object.entries(files)) this.#put(path, raw);
  }

  onEvent(listener: (event: VaultEvent) => void): void {
    this.#listener = listener;
  }

  list(): VaultFile[] {
    return [...this.#files.keys()].map((path) => this.#fileAt(path));
  }

  write(path: string, raw: string): void {
    this.#put(path, raw);
    this.#listener({ kind: 'written', file: this.#fileAt(path) });
  }

  rename(from: string, to: string): void {
    const file = this.#files.get(from);
    if (!file) throw new Error(`No file at ${from}`);
    this.#files.delete(from);
    this.#files.set(to, file);
    this.#listener({ kind: 'renamed', from, file: this.#fileAt(to) });
  }

  delete(path: string): void {
    this.#files.delete(path);
    this.#listener({ kind: 'deleted', path });
  }

  #put(path: string, raw: string): void {
    this.#clock += 1;
    this.#files.set(path, { raw, mtimeMs: this.#clock });
  }

  #fileAt(path: string): VaultFile {
    return {
      path,
      read: () => {
        this.readings += 1;
        if (this.readingError) return Promise.reject(this.readingError);
        if (this.unreadable.has(path)) return Promise.reject(new Error(`no access to ${path}`));
        const file = this.#files.get(path);
        return Promise.resolve(file ? { relativePath: path, ...file, birthtimeMs: this.createdAt.getTime() } : null);
      },
    };
  }
}
