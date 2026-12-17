import type { VaultEvent, VaultFile, VaultNotes } from '../live-index/vault-notes';
import type { VaultFiles } from '../vault-access/vault-access';

/**
 * A vault in memory that tells what happens to it and refuses what Obsidian refuses: the test's side of the one seam
 * with Obsidian.
 */
export class FakeVault implements VaultNotes, VaultFiles {
  /** Set to make every reading fail, as a disk error would. */
  readingError: Error | null = null;
  /** The paths whose reading fails while the others can be read, as a file without permissions. */
  readonly unreadable = new Set<string>();
  /** When its files were created. */
  createdAt = new Date(0);
  /** How many times a file was read. */
  readings = 0;
  readonly #files = new Map<string, { raw: string; mtimeMs: number }>();
  readonly #folders = new Set<string>();
  #clock = 1;
  #listener: (event: VaultEvent) => void = () => {};

  constructor(files: Record<string, string> = {}, emptyFolders: string[] = []) {
    for (const [path, raw] of Object.entries(files)) this.#put(path, raw);
    for (const folder of emptyFolders) this.#folders.add(folder);
  }

  /** What each file holds, by its path. */
  get contents(): Record<string, string> {
    return Object.fromEntries([...this.#files].map(([path, { raw }]) => [path, raw]));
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

  files(): string[] {
    return [...this.#files.keys()];
  }

  folders(): string[] {
    return [...this.#folders];
  }

  async read(path: string): Promise<string> {
    const file = await this.#fileAt(path).read();
    if (!file) throw new Error(`No file at ${path}`);
    return file.raw;
  }

  async process(path: string, change: (text: string) => string): Promise<void> {
    this.write(path, change(await this.read(path)));
  }

  async create(path: string, text: string): Promise<void> {
    await Promise.resolve();
    const folder = path.split('/').slice(0, -1).join('/');
    if (folder && !this.#folders.has(folder)) throw new Error(`No folder at ${folder}`);
    if (this.#isTaken(path)) throw new Error('File already exists.');
    this.write(path, text);
  }

  async createFolder(path: string): Promise<void> {
    await Promise.resolve();
    if (this.#isTaken(path)) throw new Error('Folder already exists.');
    this.#folders.add(path);
  }

  /** As the disks of macOS and Windows see it. */
  #isTaken(path: string): boolean {
    return [...this.files(), ...this.#folders].some((taken) => taken.toLowerCase() === path.toLowerCase());
  }

  #put(path: string, raw: string): void {
    const segments = path.split('/').slice(0, -1);
    for (const depth of segments.keys()) this.#folders.add(segments.slice(0, depth + 1).join('/'));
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
