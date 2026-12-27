import { isDeepStrictEqual } from 'node:util';
import type { VaultSettings } from '@/settings/settings';
import { deduceDateFormat, type DeducedDateFormat } from '@/vault-index/date-format';
import { drawersFor, type Drawer } from '@/vault-index/drawers';
import { buildGraph, type SourceFile } from '@/vault-index/graph-builder';
import { applyNoteChanges, type NoteChange } from '@/vault-index/graph-changes';
import { applyGraphSchema, replaceGraph } from '@/vault-index/graph-store';
import { openDatabase, selectAll, type Database } from '@/vault-index/sqlite';
import { indexedNotes } from '../settings/vault-settings';
import { planChanges } from './change-plan';
import { timed } from './timed';
import type { VaultEvent, VaultFile, VaultNotes } from './vault-notes';

export const BATCH_DELAY_MS = 500;
/** Files read at once: thousands together would run out of file descriptors. */
const READS_AT_ONCE = 100;

export interface FilledIndex {
  db: Database;
  settings: VaultSettings;
  drawers: Drawer[];
  dateFormat: DeducedDateFormat;
}

export interface IndexSnapshot {
  index: FilledIndex | null;
  problem: string | null;
  unread: UnreadNote[];
  files: string[];
}

export interface UnreadNote {
  path: string;
  reason: string;
}

export interface LiveIndexOptions {
  vault: VaultNotes;
  readSettings: () => Promise<VaultSettings>;
}

export class LiveIndex {
  readonly #options: LiveIndexOptions;
  readonly #db = openDatabase(':memory:');
  readonly #listeners = new Set<() => void>();
  #snapshot: IndexSnapshot = { index: null, problem: null, unread: [], files: [] };
  #unread: FailedReading[] = [];
  #events: VaultEvent[] = [];
  #timer: number | null = null;
  #work: Promise<void> = Promise.resolve();
  #closed = false;

  constructor(options: LiveIndexOptions) {
    this.#options = options;
  }

  readonly getSnapshot = (): IndexSnapshot => this.#snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  holds(path: string): boolean {
    if (!this.#snapshot.index) return false;
    return this.#db.prepare('SELECT 1 FROM notes WHERE path = ?').get(path) !== undefined;
  }

  readonly rebuild = (): Promise<void> => this.#queue(() => this.#rebuild());

  readonly followSettings = (): Promise<void> => this.#queue(() => this.#followSettings());

  /** The batch leaves a fixed delay after its first event, so a vault that never goes quiet still reaches the index. */
  record(event: VaultEvent): void {
    if (this.#closed) return;
    this.#events.push(event);
    this.#timer ??= window.setTimeout(() => {
      this.#timer = null;
      void this.#queue(() => this.#catchUp());
    }, BATCH_DELAY_MS);
  }

  readonly catchUp = (): Promise<void> => {
    this.#forgetTimer();
    return this.#queue(() => this.#catchUp());
  };

  idle(): Promise<void> {
    return this.#work;
  }

  close(): void {
    this.#closed = true;
    this.#forgetTimer();
    this.#listeners.clear();
    this.#db.close();
  }

  #forgetTimer(): void {
    if (this.#timer) window.clearTimeout(this.#timer);
    this.#timer = null;
  }

  #queue(task: () => Promise<void>): Promise<void> {
    this.#work = this.#work.then(() => (this.#closed ? undefined : task()));
    return this.#work;
  }

  async #catchUp(): Promise<void> {
    const { index, problem } = this.#snapshot;
    if (!index || problem !== null) return this.#rebuild();
    try {
      await this.#update(index);
    } catch (error) {
      this.#publish({ ...this.#snapshot, problem: reasonOf(error) });
      await this.#rebuild();
    }
  }

  async #followSettings(): Promise<void> {
    const { index } = this.#snapshot;
    if (!index || (await this.#readsAs(index.settings))) return;
    await this.#rebuild();
  }

  async #readsAs(known: VaultSettings): Promise<boolean> {
    try {
      return isDeepStrictEqual(await this.#options.readSettings(), known);
    } catch {
      // The rebuild fails on the same trouble, and says it on the pane.
      return false;
    }
  }

  async #update(index: FilledIndex): Promise<void> {
    // Told again as just written, the notes left out follow what happened to them since: read, renamed or deleted.
    const triedAgain = this.#unread.map(({ file }) => ({ kind: 'written' as const, file }));
    const events = [...triedAgain, ...this.#events];
    this.#events = [];
    const { moves, toRead } = planChanges(events, {
      indexed: this.#indexedPaths(),
      isIndexed: indexedNotes(index.settings.exclude),
    });
    const { files, failed } = await readAll(toRead);
    if (this.#closed) return;
    const listed = this.#listedFiles();
    if (moves.length + files.length === 0 && samePaths(failed, this.#unread)) {
      if (listed !== this.#snapshot.files) this.#publish({ ...this.#snapshot, files: listed });
      return;
    }
    const changes = [
      ...moves,
      ...failed.map(({ file }) => ({ kind: 'deleted' as const, path: file.path })),
      ...files.map((file) => ({ kind: 'written' as const, file })),
    ];
    const updated = timed('kasten:update', () => this.#apply(changes, index));
    this.#unread = failed;
    this.#publish({ index: updated, problem: null, unread: failed.map(unreadNote), files: listed });
  }

  /** The format of the dates, once found, waits for a rebuild: looking through every note takes longer than the update. */
  #apply(changes: NoteChange[], index: FilledIndex): FilledIndex {
    const { settings, dateFormat } = index;
    const drawers = applyNoteChanges(this.#db, changes, settings.drawers);
    return { ...index, drawers, dateFormat: dateFormat.found ? dateFormat : deduceDateFormat(this.#db, settings) };
  }

  async #rebuild(): Promise<void> {
    try {
      const settings = await this.#options.readSettings();
      const isIndexed = indexedNotes(settings.exclude);
      // The listing already holds what these events told; the ones to come are applied after the rebuild.
      this.#events = [];
      const { files, failed } = await readAll(this.#options.vault.list().filter(({ path }) => isIndexed(path)));
      if (this.#closed) return;
      // Nothing at all could be read: the trouble is the vault's, and an empty index would hide it.
      if (files.length === 0 && failed[0]) throw new Error(failed[0].reason);
      const index = timed('kasten:rebuild', () => this.#fill(files, settings));
      this.#unread = failed;
      this.#publish({
        index,
        problem: null,
        unread: failed.map(unreadNote),
        files: this.#listedFiles(),
      });
    } catch (error) {
      this.#publish({ ...this.#snapshot, problem: reasonOf(error) });
    }
  }

  #fill(files: SourceFile[], settings: VaultSettings): FilledIndex {
    const drawers = drawersFor(
      settings.drawers,
      files.map(({ relativePath }) => relativePath),
    );
    applyGraphSchema(this.#db);
    replaceGraph(this.#db, buildGraph(files, drawers));
    return { db: this.#db, settings, drawers, dateFormat: deduceDateFormat(this.#db, settings) };
  }

  #listedFiles(): string[] {
    const { files: known } = this.#snapshot;
    const listed = this.#options.vault.files();
    return isDeepStrictEqual(listed, known) ? known : listed;
  }

  #indexedPaths(): string[] {
    return selectAll<{ path: string }>(this.#db.prepare('SELECT path FROM notes')).map(({ path }) => path);
  }

  #publish(snapshot: IndexSnapshot): void {
    if (this.#closed) return;
    this.#snapshot = snapshot;
    for (const listener of this.#listeners) listener();
  }
}

interface FailedReading {
  file: VaultFile;
  reason: string;
}

async function readAll(toRead: VaultFile[]): Promise<{ files: SourceFile[]; failed: FailedReading[] }> {
  const files: SourceFile[] = [];
  const failed: FailedReading[] = [];
  const read = async (file: VaultFile) => {
    try {
      return await file.read();
    } catch (error) {
      failed.push({ file, reason: reasonOf(error) });
      return null;
    }
  };
  for (let start = 0; start < toRead.length; start += READS_AT_ONCE) {
    const contents = await Promise.all(toRead.slice(start, start + READS_AT_ONCE).map(read));
    files.push(...contents.filter((file) => file !== null));
  }
  return { files, failed };
}

const unreadNote = ({ file: { path }, reason }: FailedReading): UnreadNote => ({ path, reason });

function samePaths(first: FailedReading[], second: FailedReading[]): boolean {
  const paths = new Set(second.map(({ file }) => file.path));
  return first.length === second.length && first.every(({ file }) => paths.has(file.path));
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
