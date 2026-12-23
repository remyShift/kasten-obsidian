import type { Device } from '../archivist/device';

/** What Obsidian keeps for a vault on this computer, in memory; `room` is how many characters each value may take. */
export class FakeDevice implements Device {
  readonly kept = new Map<string, string>();

  constructor(private readonly room = Infinity) {}

  load(key: string): unknown {
    const text = this.kept.get(key);
    return text === undefined ? null : JSON.parse(text);
  }

  save(key: string, value: unknown): void {
    const text = JSON.stringify(value);
    if (text.length > this.room) throw new Error('QuotaExceededError');
    this.kept.set(key, text);
  }
}
