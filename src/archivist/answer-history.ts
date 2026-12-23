import type { HistoryEntry, HistorySummary, NewAnswer } from '@/archivist/history';
import { isRecord } from '../settings/setting-rules';
import type { Device } from './device';

const KEY = 'kasten-answers';
/** As many as the site keeps in sight. */
const MOST_KEPT = 50;

/** An answer as it is kept. Its number is the time it came at: it stands for no other one, on this computer or another. */
export interface KeptAnswer extends NewAnswer {
  id: number;
}

/** The last answers, newest first, on this computer. */
export class AnswerHistory {
  readonly #device: Device;
  readonly #now: () => Date;
  readonly #listeners = new Set<() => void>();
  #answers: KeptAnswer[];

  constructor(device: Device, now = () => new Date()) {
    this.#device = device;
    this.#now = now;
    this.#answers = answersIn(device.load(KEY));
  }

  save(answer: NewAnswer): number {
    const newest = this.#answers[0]?.id ?? 0;
    const id = Math.max(this.#now().getTime(), newest + 1);
    this.#answers = [{ id, ...answer }, ...this.#answers].slice(0, MOST_KEPT);
    this.#keep();
    for (const listener of this.#listeners) listener();
    return id;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** The same list until an answer is added. */
  readonly getSnapshot = (): readonly KeptAnswer[] => this.#answers;

  latest(): HistorySummary[] {
    return this.#answers.map(({ id, question, mode }) => ({ id, question, mode, createdAt: new Date(id) }));
  }

  read(id: number): HistoryEntry | null {
    const answer = this.#answers.find((kept) => kept.id === id);
    return answer ? { ...answer, createdAt: new Date(id) } : null;
  }

  /** Obsidian shares one small room between its vaults and their plugins: the oldest answers leave when it is full. */
  #keep(): void {
    for (let count = this.#answers.length; count >= 0; count -= 1) {
      try {
        return this.#device.save(KEY, this.#answers.slice(0, count));
      } catch {
        // No room for that many.
      }
    }
  }
}

const answersIn = (saved: unknown): KeptAnswer[] => (Array.isArray(saved) ? saved.filter(isAnswer) : []);

const isAnswer = (value: unknown): value is KeptAnswer =>
  isRecord(value) &&
  typeof value.id === 'number' &&
  [value.question, value.answer, value.mode].every((text) => typeof text === 'string') &&
  Array.isArray(value.sources);
