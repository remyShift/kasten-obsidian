import type { VaultSettings } from '@/settings/settings';
import { drawersFor, type Drawer } from '@/vault-index/drawers';
import { buildGraph, type SourceFile } from '@/vault-index/graph-builder';
import { applyNoteChanges } from '@/vault-index/graph-changes';
import { applyGraphSchema, replaceGraph } from '@/vault-index/graph-store';
import { openDatabase, selectAll, type Database } from '@/vault-index/sqlite';
import { indexedNotes } from '../settings/vault-settings';
import { planChanges } from './change-plan';
import { timed } from './timed';
import type { VaultEvent, VaultFile, VaultNotes } from './vault-notes';

/** How long events wait for others: a renamed folder sends one per note, which make a single update. */
export const BATCH_DELAY_MS = 500;
/** Files read at once: thousands together would run out of file descriptors. */
const READS_AT_ONCE = 100;

export interface FilledIndex {
  db: Database;
  settings: VaultSettings;
  /** Their order gives their colour, and changes with the notes they hold. */
  drawers: Drawer[];
}

export interface IndexSnapshot {
  /** The last index that could be built or updated, a new object each time; null until the vault is read once. */
  index: FilledIndex | null;
  /** Why `index` does not follow the vault any more, until a rebuild catches up. */
  problem: string | null;
}

export interface LiveIndexOptions {
  vault: VaultNotes;
  readSettings: () => Promise<VaultSettings>;
}

/**
 * The vault's index, in memory, kept up to date from the vault's events (docs/adr/0002). Updates and rebuilds run one
 * after another. An update that fails changes nothing in the index, then a full rebuild catches up.
 */
export class LiveIndex {
  readonly #options: LiveIndexOptions;
  readonly #db = openDatabase(':memory:');
  readonly #listeners = new Set<() => void>();
  #snapshot: IndexSnapshot = { index: null, problem: null };
  #events: VaultEvent[] = [];
  #timer: ReturnType<typeof setTimeout> | null = null;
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

  /** Reads the whole vault again, after the work under way. */
  readonly rebuild = (): Promise<void> => this.#queue(() => this.#rebuild());

  /** The batch leaves a fixed delay after its first event, so a vault that never goes quiet still reaches the index. */
  record(event: VaultEvent): void {
    if (this.#closed) return;
    this.#events.push(event);
    this.#timer ??= setTimeout(() => {
      this.#timer = null;
      void this.#queue(() => this.#catchUp());
    }, BATCH_DELAY_MS);
  }

  /** Settles once the work already asked for is done. */
  idle(): Promise<void> {
    return this.#work;
  }

  close(): void {
    this.#closed = true;
    if (this.#timer) clearTimeout(this.#timer);
    this.#listeners.clear();
    this.#db.close();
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
      this.#publish({ index, problem: reasonOf(error) });
      await this.#rebuild();
    }
  }

  async #update(index: FilledIndex): Promise<void> {
    const events = this.#events;
    this.#events = [];
    const { moves, toRead } = planChanges(events, {
      indexed: this.#indexedPaths(),
      isIndexed: indexedNotes(index.settings.exclude),
    });
    const written = (await readAll(toRead)).map((file) => ({ kind: 'written' as const, file }));
    const changes = [...moves, ...written];
    if (this.#closed || changes.length === 0) return;
    const drawers = timed('kasten:update', () => applyNoteChanges(this.#db, changes, index.settings.drawers));
    this.#publish({ index: { ...index, drawers }, problem: null });
  }

  async #rebuild(): Promise<void> {
    try {
      const settings = await this.#options.readSettings();
      const isIndexed = indexedNotes(settings.exclude);
      // The listing already holds what these events told; the ones to come are applied after the rebuild.
      this.#events = [];
      const files = await readAll(this.#options.vault.list().filter(({ path }) => isIndexed(path)));
      if (this.#closed) return;
      const drawers = timed('kasten:rebuild', () => this.#fill(files, settings));
      this.#publish({ index: { db: this.#db, settings, drawers }, problem: null });
    } catch (error) {
      this.#publish({ index: this.#snapshot.index, problem: reasonOf(error) });
    }
  }

  #fill(files: SourceFile[], settings: VaultSettings): Drawer[] {
    const drawers = drawersFor(
      settings.drawers,
      files.map(({ relativePath }) => relativePath),
    );
    applyGraphSchema(this.#db);
    replaceGraph(this.#db, buildGraph(files, drawers));
    return drawers;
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

async function readAll(files: VaultFile[]): Promise<SourceFile[]> {
  const contents: SourceFile[] = [];
  for (let start = 0; start < files.length; start += READS_AT_ONCE) {
    const read = await Promise.all(files.slice(start, start + READS_AT_ONCE).map((file) => file.read()));
    contents.push(...read.filter((file) => file !== null));
  }
  return contents;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
