import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSettings, type VaultSettings } from '@/settings/settings';
import { outgoing, searchText } from '@/vault-index/graph-queries';
import { selectAll } from '@/vault-index/sqlite';
import { readObsidianSettings } from '@/settings/obsidian-settings';
import { DEFAULT_CONFIG } from '../settings/vault-settings';
import { FakeVault } from '../testing/fake-vault';
import { BATCH_DELAY_MS, LiveIndex } from './live-index';

const NO_FOLDER = '/no/such/vault';

async function settingsWith(exclude: string[] = []): Promise<VaultSettings> {
  return resolveSettings(
    { ...DEFAULT_CONFIG, exclude, vaultDir: NO_FOLDER },
    NO_FOLDER,
    await readObsidianSettings(NO_FOLDER),
  );
}

async function started(vault: FakeVault, readSettings = () => settingsWith(['Templates/**'])) {
  const index = new LiveIndex({ vault, readSettings });
  vault.onEvent((event) => index.record(event));
  await index.rebuild();
  return index;
}

/** Past the delay events wait for, and the work they start. */
async function settled(index: LiveIndex) {
  await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
  await index.idle();
}

function filled(index: LiveIndex) {
  const { index: content } = index.getSnapshot();
  if (!content) throw new Error('The index is empty');
  return content;
}

function contentOf(index: LiveIndex) {
  const { db, drawers } = filled(index);
  return {
    drawers,
    notes: selectAll(db.prepare('SELECT * FROM notes ORDER BY path')),
    texts: selectAll(db.prepare('SELECT path, title, body FROM notes_fts ORDER BY path')),
    links: selectAll(db.prepare('SELECT * FROM links ORDER BY src, target')),
  };
}

const pathsIn = (index: LiveIndex) =>
  selectAll<{ path: string }>(filled(index).db.prepare('SELECT path FROM notes ORDER BY path')).map(({ path }) => path);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the index at startup', () => {
  it('holds nothing until the vault is read, then its notes, without the excluded ones', async () => {
    const vault = new FakeVault({ 'A.md': 'See [[B]]', 'Work/B.md': '', 'Templates/Daily.md': '', 'photo.png': '' });
    const index = new LiveIndex({ vault, readSettings: () => settingsWith(['Templates/**']) });
    expect(index.getSnapshot()).toEqual({ index: null, problem: null });
    await index.rebuild();
    expect(pathsIn(index)).toEqual(['A.md', 'Work/B.md']);
    expect(outgoing(filled(index).db, 'A.md').map(({ path }) => path)).toEqual(['Work/B.md']);
    expect(filled(index).drawers.map(({ id }) => id)).toEqual(['Work']);
  });

  it('says why it could not read the vault, and starts once it can', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    vault.readingError = new Error('disk unplugged');
    const index = await started(vault);
    expect(index.getSnapshot()).toEqual({ index: null, problem: 'disk unplugged' });
    vault.readingError = null;
    await index.rebuild();
    expect(index.getSnapshot().problem).toBeNull();
    expect(pathsIn(index)).toEqual(['A.md']);
  });

  it('keeps what happens while it reads the vault', async () => {
    const vault = new FakeVault({ 'A.md': 'old' });
    const index = new LiveIndex({ vault, readSettings: () => settingsWith() });
    vault.onEvent((event) => index.record(event));
    const building = index.rebuild();
    vault.write('New.md', '');
    await building;
    await settled(index);
    expect(pathsIn(index)).toEqual(['A.md', 'New.md']);
  });
});

describe('a rebuild asked for', () => {
  it('does not apply again the events its listing already holds', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.write('B.md', '');
    await index.rebuild();
    await settled(index);
    expect(pathsIn(index)).toEqual(['A.md', 'B.md']);
    expect(told).toHaveBeenCalledOnce();
  });
});

describe('the index after a change in the vault', () => {
  it('finds a note by its new text and tells its readers', async () => {
    const vault = new FakeVault({ 'A.md': 'old words' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    const before = index.getSnapshot();
    vault.write('A.md', 'new words');
    await settled(index);
    expect(searchText(filled(index).db, 'new', 5).map(({ path }) => path)).toEqual(['A.md']);
    expect(told).toHaveBeenCalledOnce();
    expect(index.getSnapshot()).not.toBe(before);
  });

  it('applies a renamed folder in one call, reading none of its notes', async () => {
    const notes = Array.from({ length: 30 }, (_, position) => `Note ${position}.md`);
    const vault = new FakeVault(Object.fromEntries(notes.map((name) => [`Old/${name}`, ''])));
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.readings = 0;
    for (const name of notes) vault.rename(`Old/${name}`, `New/${name}`);
    await settled(index);
    expect(told).toHaveBeenCalledOnce();
    expect(vault.readings).toBe(0);
    expect(pathsIn(index).every((path) => path.startsWith('New/'))).toBe(true);
    expect(filled(index).drawers.map(({ id }) => id)).toEqual(['New']);
  });

  it('does not wait for the vault to go quiet', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    vault.write('New.md', '');
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS - 1);
    vault.write('A.md', 'still typing');
    await vi.advanceTimersByTimeAsync(1);
    await index.idle();
    expect(pathsIn(index)).toEqual(['A.md', 'New.md']);
  });

  it('leaves its readers alone when nothing it holds changed', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.write('photo.png', '');
    vault.write('Templates/Daily.md', '');
    await settled(index);
    expect(told).not.toHaveBeenCalled();
  });

  it('holds what a rebuild would, whatever happens in the vault', async () => {
    const random = seededRandom(37);
    const vault = new FakeVault({ 'A.md': '[[B]] [[C]]', 'Work/B.md': '[[A]]', 'Templates/C.md': '[[B]]' });
    const index = await started(vault);
    const folders = ['', 'Work/', 'Home/', 'Templates/'];
    const names = ['A.md', 'B.md', 'C.md', 'D.md', 'D.txt'];
    const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)] as Item;
    const anyPath = () => `${pick(folders)}${pick(names)}`;
    for (let step = 0; step < 300; step += 1) {
      const held = vault.list().map(({ path }) => path);
      const target = anyPath();
      const action = random();
      if (action < 0.4) vault.write(target, `[[${pick(names).replace('.md', '')}]] ${step}`);
      else if (action < 0.6 && held.length > 0) vault.delete(pick(held));
      else if (held.length > 0 && !held.includes(target)) vault.rename(pick(held), target);
      if (random() < 0.4) {
        await settled(index);
        expect(index.getSnapshot().problem).toBeNull();
        expect(contentOf(index)).toEqual(contentOf(await rebuiltFrom(vault)));
      }
    }
  });
});

describe('an update that fails', () => {
  it('keeps the last index shown, says so, then catches up with a rebuild', async () => {
    const vault = new FakeVault({ 'A.md': 'old words', 'B.md': '' });
    const index = await started(vault);
    const shown: unknown[] = [];
    index.subscribe(() => {
      const { index: content, problem } = index.getSnapshot();
      shown.push({ problem, old: content && searchText(content.db, 'old', 5).length });
    });
    vault.write('A.md', 'new words');
    // A rename to a path the index still holds: an event was missed, and the index refuses the whole batch.
    const [file] = vault.list().filter(({ path }) => path === 'B.md');
    if (file) index.record({ kind: 'renamed', from: 'A.md', file });
    await settled(index);
    expect(shown).toEqual([
      { problem: expect.stringContaining('UNIQUE') as string, old: 1 },
      { problem: null, old: 0 },
    ]);
    expect(pathsIn(index)).toEqual(['A.md', 'B.md']);
  });

  it('keeps the last index while the rebuild fails too, and rebuilds at the next event', async () => {
    const vault = new FakeVault({ 'A.md': 'old words' });
    const index = await started(vault);
    vault.readingError = new Error('disk unplugged');
    vault.write('A.md', 'new words');
    vault.write('B.md', '');
    await settled(index);
    expect(index.getSnapshot().problem).toBe('disk unplugged');
    expect(pathsIn(index)).toEqual(['A.md']);
    vault.readingError = null;
    vault.write('C.md', '');
    await settled(index);
    expect(index.getSnapshot().problem).toBeNull();
    expect(pathsIn(index)).toEqual(['A.md', 'B.md', 'C.md']);
  });
});

describe('a closed index', () => {
  it('ignores what happens next, even the update that was waiting', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.write('B.md', '');
    index.close();
    vault.write('C.md', '');
    await settled(index);
    await index.rebuild();
    expect(told).not.toHaveBeenCalled();
  });

  it('gives up the reading under way', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = new LiveIndex({ vault, readSettings: () => settingsWith() });
    const building = index.rebuild();
    index.close();
    await building;
    expect(index.getSnapshot()).toEqual({ index: null, problem: null });
  });
});

async function rebuiltFrom(vault: FakeVault) {
  const index = new LiveIndex({ vault, readSettings: () => settingsWith(['Templates/**']) });
  await index.rebuild();
  return index;
}

/** The same series of changes on every run (mulberry32). */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
