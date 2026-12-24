import { NO_OWN_SETTINGS, readOwnSettings, type OwnSettings, type ReadSettings } from './own-settings';
import type { Refusal } from './saved-values';
import { isRecord } from './setting-rules';

interface SettingsStoreOptions {
  save: (saved: object) => Promise<void>;
  /** Called once new settings are in force, whether they come from the page or from the file. */
  apply: () => void;
}

/** The settings in force, and the file they are kept in. Only checked settings get in. */
export class SettingsStore {
  readonly #options: SettingsStoreOptions;
  readonly #listeners = new Map<string, () => void>();
  #saved: unknown = null;
  #read: ReadSettings = { settings: NO_OWN_SETTINGS, refusals: [] };

  constructor(options: SettingsStoreOptions) {
    this.#options = options;
  }

  get settings(): OwnSettings {
    return this.#read.settings;
  }

  get refusals(): Refusal[] {
    return this.#read.refusals;
  }

  /**
   * For what is on screen while a setting is changed beside it. One listener per name: Obsidian may close its settings
   * without saying so, and what they drew the next time takes the place of what they drew before.
   */
  follow(name: string, listener: () => void): () => void {
    this.#listeners.set(name, listener);
    return () => {
      if (this.#listeners.get(name) === listener) this.#listeners.delete(name);
    };
  }

  /** Takes what the file holds, when the plugin starts or when a sync has written it. */
  load(saved: unknown): void {
    this.#saved = saved;
    this.#read = readOwnSettings(saved);
  }

  /** Keeps the keys of the file a later version may have written. */
  change(changes: Partial<OwnSettings>): Promise<void> {
    const settings = { ...this.#read.settings, ...changes };
    this.#saved = { ...(isRecord(this.#saved) && this.#saved), ...settings };
    this.#read = { settings, refusals: [] };
    for (const listener of this.#listeners.values()) listener();
    this.#options.apply();
    return this.#options.save(this.#saved as object);
  }
}
