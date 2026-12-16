import { describe, expect, it } from 'vitest';
import { planChanges } from './change-plan';
import type { VaultEvent, VaultFile } from './vault-notes';

const file = (path: string): VaultFile => ({ path, read: () => Promise.resolve(null) });
const written = (path: string): VaultEvent => ({ kind: 'written', file: file(path) });
const renamed = (from: string, to: string): VaultEvent => ({ kind: 'renamed', from, file: file(to) });
const deleted = (path: string): VaultEvent => ({ kind: 'deleted', path });

const isIndexed = (path: string) => path.endsWith('.md') && !path.startsWith('Templates/');

function plan(events: VaultEvent[], indexed: string[] = []) {
  const { moves, toRead } = planChanges(events, { indexed, isIndexed });
  return { moves, toRead: toRead.map(({ path }) => path) };
}

describe('the changes of a batch of events', () => {
  it('read a note once, however many times it was saved', () => {
    expect(plan([written('A.md'), written('A.md')], ['A.md'])).toEqual({ moves: [], toRead: ['A.md'] });
  });

  it('move a renamed note without reading it', () => {
    expect(plan([renamed('A.md', 'B.md')], ['A.md'])).toEqual({
      moves: [{ kind: 'renamed', from: 'A.md', to: 'B.md' }],
      toRead: [],
    });
  });

  it('read a note saved then renamed under its last name', () => {
    expect(plan([written('A.md'), renamed('A.md', 'B.md')], ['A.md'])).toEqual({
      moves: [{ kind: 'renamed', from: 'A.md', to: 'B.md' }],
      toRead: ['B.md'],
    });
  });

  it('only read a note created then renamed: the index never knew its first name', () => {
    expect(plan([written('Untitled.md'), renamed('Untitled.md', 'Idea.md')])).toEqual({
      moves: [],
      toRead: ['Idea.md'],
    });
  });

  it('leave out a note created then deleted', () => {
    expect(plan([written('A.md'), deleted('A.md')])).toEqual({ moves: [], toRead: [] });
  });

  it('delete then read a note deleted then created again', () => {
    expect(plan([deleted('A.md'), written('A.md')], ['A.md'])).toEqual({
      moves: [{ kind: 'deleted', path: 'A.md' }],
      toRead: ['A.md'],
    });
  });

  it('follow two notes that swap their names', () => {
    const swap = [renamed('A.md', 'swap.md'), renamed('B.md', 'A.md'), renamed('swap.md', 'B.md')];
    expect(plan(swap, ['A.md', 'B.md']).moves).toEqual([
      { kind: 'renamed', from: 'A.md', to: 'swap.md' },
      { kind: 'renamed', from: 'B.md', to: 'A.md' },
      { kind: 'renamed', from: 'swap.md', to: 'B.md' },
    ]);
  });
});

describe('a note the index leaves out', () => {
  it('changes nothing when it is saved, renamed or deleted', () => {
    const events = [written('Templates/A.md'), renamed('Templates/A.md', 'Templates/B.md'), deleted('Templates/B.md')];
    expect(plan(events)).toEqual({ moves: [], toRead: [] });
  });

  it('is deleted from the index when it moves into an excluded folder', () => {
    expect(plan([renamed('A.md', 'Templates/A.md')], ['A.md'])).toEqual({
      moves: [{ kind: 'deleted', path: 'A.md' }],
      toRead: [],
    });
  });

  it('is not read when it was saved before moving into an excluded folder', () => {
    expect(plan([written('A.md'), renamed('A.md', 'Templates/A.md')], ['A.md']).toRead).toEqual([]);
  });

  it('is read when it moves out of an excluded folder', () => {
    expect(plan([renamed('Templates/A.md', 'A.md')])).toEqual({ moves: [], toRead: ['A.md'] });
  });

  it('is not a note at all until it takes the extension of one', () => {
    expect(plan([written('A.txt'), renamed('A.txt', 'A.md')])).toEqual({ moves: [], toRead: ['A.md'] });
  });
});
