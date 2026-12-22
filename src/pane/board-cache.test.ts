import { describe, expect, it } from 'vitest';
import type { BoardInput } from '@/features/corkboard/layout';
import { BoardCache } from './board-cache';

const board = (width: number) => ({ width, height: 1, spacing: 1, positions: new Map() });
const input = (nodes: string[], links: [string, string][] = []): BoardInput => ({
  nodes: nodes.map((id) => ({ id, distance: null })),
  links: links.map(([source, target]) => ({ source, target })),
});

describe('the boards kept laid out', () => {
  it('are found again for the same notes and links, whatever their order', () => {
    const cache = new BoardCache();
    const laidOut = board(1);
    cache.keep(input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']]), laidOut); // prettier-ignore
    expect(cache.find(input(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']]))).toBe(laidOut); // prettier-ignore
    expect(cache.find(input(['c', 'a', 'b'], [['c', 'b'], ['b', 'a']]))).toBe(laidOut); // prettier-ignore
  });

  it('are not those of other notes, links or distances', () => {
    const cache = new BoardCache();
    cache.keep(input(['a', 'b', 'c'], [['a', 'b']]), board(1));
    expect(cache.find(input(['a', 'b', 'd'], [['a', 'b']]))).toBeUndefined();
    expect(cache.find(input(['a', 'b', 'c'], [['a', 'c']]))).toBeUndefined();
    expect(cache.find(input(['a', 'b', 'c']))).toBeUndefined();
    expect(cache.find(input(['a', 'b'], [['a', 'b']]))).toBeUndefined();
    const { nodes, links } = input(['a', 'b', 'c'], [['a', 'b']]);
    expect(cache.find({ nodes: nodes.map((node) => ({ ...node, distance: 1 })), links })).toBeUndefined();
  });

  it('are the last ones asked for', () => {
    const cache = new BoardCache();
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (const name of names) cache.keep(input([name]), board(1));
    expect(cache.find(input(['a']))).toBeDefined();
    cache.keep(input(['i']), board(1));
    expect(cache.find(input(['a']))).toBeDefined();
    expect(cache.find(input(['b']))).toBeUndefined();
  });
});
