import { dirname } from 'node:path';
import { answererFor } from '@/archivist/answerer';
import { ask, type ArchivistEvent, type AskDeps } from '@/archivist/ask';
import { configuredSemanticSearch } from '@/archivist/configured-search';
import { buildContext } from '@/archivist/context';
import { availableModes } from '@/archivist/modes';
import { closeMcpClients } from '@/archivist/semantic-search';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import type { AskedQuestion, Filed } from '@/features/archivist/archivist-host';
import type { Draft } from '@/features/archivist/draft';
import type { VaultSettings } from '@/settings/settings';
import type { ArchivistMode } from '@/settings/user-config';
import { searchAnyWord } from '@/vault-index/graph-queries';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { fileCard } from '../capture/file-card';
import type { FilledIndex } from '../live-index/live-index';
import { noteHref } from '../pane/links';
import { refusalFor, type ProjectsVault } from '../projects/answer';
import type { AnswerHistory } from './answer-history';
import { archivistSettings, type ArchivistChoicesStore } from './archivist-choices';

export interface ArchivistOptions extends ProjectsVault {
  choices: ArchivistChoicesStore;
  history: AnswerHistory;
  /** The folder a new note of this name goes in, `/` for the top of the vault. */
  newNoteFolder: (fileName: string) => string;
  /** As they are now: the index has those it was read with, until the vault is read again. */
  readSettings: () => Promise<VaultSettings>;
}

const REFUSALS = [
  [NoteExistsError, 'exists'],
  [InvalidNotePathError, 'invalid-title'],
] as const;

/**
 * Answers questions from the vault. What it starts, `claude` and the search server, starts at a question and never
 * outlives the plugin (docs/adr/0019).
 */
export class Archivist {
  readonly #options: ArchivistOptions;
  readonly #closing = new AbortController();
  readonly #stopFollowing: () => void;

  constructor(options: ArchivistOptions) {
    this.#options = options;
    this.#stopFollowing = this.#closeFormerSearch();
  }

  get history(): AnswerHistory {
    return this.#options.history;
  }

  get choices(): ArchivistChoicesStore {
    return this.#options.choices;
  }

  /** Those set up: a search always is. */
  get modes(): ArchivistMode[] {
    return availableModes(this.#settings.archivist);
  }

  get defaultMode(): ArchivistMode {
    return this.#settings.archivist.defaultMode;
  }

  async *ask({ question, mode }: AskedQuestion, signal: AbortSignal): AsyncGenerator<ArchivistEvent> {
    const { index } = this.#options.liveIndex.getSnapshot();
    if (!index) throw new Error('The vault is not read yet');
    if (!this.modes.some((known) => known === mode)) {
      yield { type: 'error', message: `Not set up: ${mode}` };
      return;
    }
    yield* ask(question, mode, this.#answering(mode, index), AbortSignal.any([signal, this.#closing.signal]));
  }

  /** Filed as a new card is: in the same folder, from the same template. */
  async file({ title, body }: Draft): Promise<Filed> {
    const { vault, newNoteFolder, readSettings } = this.#options;
    try {
      const filing = { vault, settings: await readSettings(), folderFor: newNoteFolder, now: new Date() };
      const path = await fileCard({ title, text: body }, filing);
      return { ok: true, path, href: noteHref(path.normalize('NFC')) };
    } catch (error) {
      return { ok: false, refused: refusalFor(error, REFUSALS) };
    }
  }

  /** The path of the note a wikilink opens now, or null. */
  noteResolver(): (target: string) => string | null {
    const { index } = this.#options.liveIndex.getSnapshot();
    if (!index) return () => null;
    const resolve = createLinkResolver(notePaths(index.db));
    return (target) => resolve(target);
  }

  async close(): Promise<void> {
    this.#stopFollowing();
    this.#closing.abort();
    await closeMcpClients();
  }

  /** Kasten keeps a search server open for the next question: once its settings change, no question goes to it. */
  #closeFormerSearch(): () => void {
    let former = this.#searchServer;
    return this.#options.choices.subscribe(() => {
      if (this.#searchServer === former) return;
      former = this.#searchServer;
      void closeMcpClients();
    });
  }

  /** Kasten starts a server again when it stops during a search, even if it was closed on purpose: that one goes too. */
  async #leavingNoServer<Found>(search: () => Promise<Found>): Promise<Found> {
    const asked = this.#searchServer;
    try {
      return await search();
    } finally {
      if (this.#closing.signal.aborted || this.#searchServer !== asked) void closeMcpClients();
    }
  }

  /** To tell whether it changed. */
  get #searchServer(): string {
    return JSON.stringify(this.#settings.semanticSearch);
  }

  get #settings() {
    return archivistSettings(this.#options.choices.choices);
  }

  #answering(mode: string, { db, settings }: FilledIndex): AskDeps {
    const { vault, history } = this.#options;
    const { archivist, semanticSearch } = this.#settings;
    return {
      context: (question) =>
        this.#leavingNoServer(() =>
          buildContext(question, {
            read: (path) => vault.readNote(path),
            semantic: configuredSemanticSearch({ ...settings, semanticSearch }, db),
            fullText: (text, limit) => searchAnyWord(db, text, limit),
          }),
        ),
      answerer: answererFor(mode, archivist, () => besideItself(archivist.claude?.command ?? '')),
      save: (answer) => history.save(answer),
      resolveNote: this.noteResolver(),
    };
  }
}

/**
 * Claude reads the instructions it finds where it runs: whoever can write some beside the program could as well replace
 * it. The plugin has no folder of its own to give, as it makes none outside the vault.
 */
const besideItself = (command: string) => Promise.resolve({ folder: dirname(command), leave: () => Promise.resolve() });

const notePaths = (db: FilledIndex['db']) =>
  db
    .prepare('SELECT path FROM notes')
    .all()
    .map(({ path }) => String(path));
