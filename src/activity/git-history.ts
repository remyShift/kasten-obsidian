import { programEnvironment } from '@/archivist/program-environment';
import { readGitActivity, readGitCreations, readGitHead } from '@/vault-index/git-history';
import type { GitProgram } from './git-program';

/** The notes counted per local day (`YYYY-MM-DD`), as Kasten's pages take them. */
export interface GitDays {
  /** Those changed that day. */
  activity: Map<string, number>;
  creations: Map<string, number>;
}

export interface GitSnapshot {
  /** Null while git is not set up, not read yet, or could not be read: the dates of the files count then. */
  days: GitDays | null;
  /** Why it could not be read. */
  problem: string | null;
}

const NOTHING: GitSnapshot = { days: null, problem: null };

export interface GitHistoryOptions {
  program: GitProgram;
  /** Null when the vault is no folder of this computer. */
  vaultFolder: () => string | null;
}

/**
 * What the vault's git history counts, read by the program the user named and by no other (docs/adr/0024). Nothing is
 * started while there is none. The history is read once per commit, apart from Obsidian's thread.
 */
export class GitHistory {
  readonly #options: GitHistoryOptions;
  readonly #listeners = new Set<() => void>();
  readonly #stopFollowing: () => void;
  #snapshot = NOTHING;
  /** The commit the snapshot is about. */
  #head: string | null = null;
  #reading: { stop: AbortController; done: Promise<void> } | null = null;

  constructor(options: GitHistoryOptions) {
    this.#options = options;
    this.#stopFollowing = options.program.subscribe(() => this.#forget());
  }

  readonly getSnapshot = (): GitSnapshot => this.#snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Asks git whether there is a new commit, and reads the history again when there is. */
  readonly look = (): Promise<void> => {
    const { command } = this.#options.program;
    if (!command) return Promise.resolve();
    if (this.#reading) return this.#reading.done;
    const stop = new AbortController();
    const reading = { stop, done: this.#read(command, stop.signal) };
    this.#reading = reading;
    return reading.done.finally(() => {
      if (this.#reading === reading) this.#reading = null;
    });
  };

  /** Even if the last commit is the one that could not be read. */
  readonly lookAgain = (): Promise<void> => {
    // One already under way would stop at that same commit.
    this.#stopReading();
    return this.look();
  };

  close(): void {
    this.#stopFollowing();
    this.#listeners.clear();
    this.#reading?.stop.abort();
  }

  /** Reads nothing yet: a path being typed goes through others, which may be programs. The pane asks once it is back. */
  #forget(): void {
    this.#stopReading();
    this.#publish(NOTHING);
  }

  #stopReading(): void {
    this.#reading?.stop.abort();
    this.#reading = null;
    this.#head = null;
  }

  async #read(command: string, signal: AbortSignal): Promise<void> {
    try {
      const folder = this.#options.vaultFolder();
      if (folder === null) throw new Error('The vault is not a folder of this computer');
      const options = optionsOf(command, signal);
      const former = this.#head;
      // Until it answers: a repository gone then back would otherwise look already read.
      this.#head = null;
      const head = await readGitHead(folder, options);
      if (signal.aborted) return;
      this.#head = head;
      if (head === former) return;
      const [activity, creations] = await Promise.all([
        readGitActivity(folder, options),
        readGitCreations(folder, options),
      ]);
      if (!signal.aborted) this.#publish({ days: { activity, creations }, problem: null });
    } catch (error) {
      if (!signal.aborted) this.#publish({ days: null, problem: reasonOf(error) });
    }
  }

  #publish(snapshot: GitSnapshot): void {
    this.#snapshot = snapshot;
    for (const listener of this.#listeners) listener();
  }
}

const SECOND_MS = 1000;
const TIMEOUT_MS = 30_000;
/** Some 60,000 commits. Counting them holds Obsidian's thread: 7 ms for 10,000, 38 ms for 50,000. */
const MAX_OUTPUT_BYTES = 16_000_000;

/** Always with the program: without one, Kasten starts the `git` of the `PATH` (docs/adr/0024). */
const optionsOf = (program: string, signal: AbortSignal) => ({
  ...{ program, signal, env: environment(program) },
  ...{ timeoutMs: TIMEOUT_MS, maxBytes: MAX_OUTPUT_BYTES },
});

/** Without what a program that started Obsidian may have told git: another repository, for one. */
function environment(command: string): NodeJS.ProcessEnv {
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = programEnvironment(command, Object.fromEntries(kept));
  return { ...env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
}

/** What git said, when it said something. */
function reasonOf(error: unknown): string {
  const { killed, stderr, message } = error as { killed?: boolean; stderr?: string; message?: string };
  if (stderr?.trim()) return stderr.trim();
  return killed ? `git took more than ${TIMEOUT_MS / SECOND_MS} seconds` : (message ?? String(error));
}
