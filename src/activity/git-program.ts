import type { Device } from '../archivist/device';
import { programFrom, valueOrRefusal } from '../settings/setting-rules';

const KEY = 'kasten-git';

/** A path still being typed is refused until it ends so: it could be another program's (docs/adr/0024). */
export const gitFrom = (value: unknown): string => programFrom(value, /[\\/]git(\.exe)?$/i);

/**
 * The program that reads the vault's history, by its whole path; empty while there is none. It stays on this computer,
 * as those of the archivist do and for the same reason (docs/adr/0019, 0024).
 */
export class GitProgram {
  readonly #device: Device;
  readonly #listeners = new Set<() => void>();
  #command: string;

  constructor(device: Device) {
    this.#device = device;
    const kept = valueOrRefusal(() => gitFrom(device.load(KEY)));
    this.#command = typeof kept === 'string' ? kept : '';
  }

  get command(): string {
    return this.#command;
  }

  /** Throws the `RefusedSetting` of a path that is not whole. */
  change(command: unknown): void {
    const checked = gitFrom(command);
    if (checked === this.#command) return;
    this.#command = checked;
    this.#device.save(KEY, checked);
    for (const listener of this.#listeners) listener();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}
