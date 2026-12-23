import { describe, expect, it } from 'vitest';
import { FakeDevice } from '../testing/device';
import { AnswerHistory } from './answer-history';

const NOON = new Date('2026-12-23T12:00:00Z');
const source = { path: 'Knowledge/CQRS.md', title: 'CQRS', cited: true, snippet: 'Reads apart from writes.' };
const answered = (question: string, answer = 'Yes.') => ({ question, answer, mode: 'claude', sources: [source] });

describe('the history of the archivist', () => {
  it('gives an answer back after a restart, with when it was asked', () => {
    const device = new FakeDevice();
    const id = new AnswerHistory(device, () => NOON).save(answered('What is CQRS?'));
    const reopened = new AnswerHistory(device, () => NOON);
    expect(reopened.read(id)).toEqual({ id, createdAt: NOON, ...answered('What is CQRS?') });
    expect(reopened.read(id + 1)).toBeNull();
  });

  it('lists the last fifty, newest first, even when two come at the same instant', () => {
    const device = new FakeDevice();
    const history = new AnswerHistory(device, () => NOON);
    const ids = Array.from({ length: 52 }, (_, number) => history.save(answered(`Question ${number}`)));
    expect(new Set(ids).size).toBe(52);
    const kept = new AnswerHistory(device, () => NOON).latest();
    expect(kept).toHaveLength(50);
    expect(kept[0]?.question).toBe('Question 51');
    expect(kept.at(-1)?.question).toBe('Question 2');
  });

  it('forgets the oldest answers when there is no room left for a new one', () => {
    const device = new FakeDevice(1200);
    const history = new AnswerHistory(device, () => NOON);
    for (const number of [1, 2, 3, 4]) history.save(answered(`Question ${number}`, 'x'.repeat(300)));
    const kept = new AnswerHistory(device, () => NOON).latest().map(({ question }) => question);
    expect(kept[0]).toBe('Question 4');
    expect(kept).not.toContain('Question 1');
  });

  it('shows an answer too long to be kept until Obsidian is closed', () => {
    const device = new FakeDevice(100);
    const history = new AnswerHistory(device, () => NOON);
    const id = history.save(answered('Everything?', 'x'.repeat(300)));
    expect(history.read(id)?.question).toBe('Everything?');
    expect(new AnswerHistory(device, () => NOON).latest()).toEqual([]);
  });

  it.each([null, 'text', { answers: [] }, [null, 3, { id: 'one' }, { id: 4, question: 'No answer' }]])(
    'starts empty from what is not a history: %j',
    (saved) => {
      const device = new FakeDevice();
      device.save('kasten-answers', saved);
      expect(new AnswerHistory(device, () => NOON).latest()).toEqual([]);
    },
  );
});
