// @vitest-environment jsdom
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

it('says which notes it holds: none before the vault is read, nor those the settings leave out', async () => {
  const vault = new FakeVault({ 'A.md': '', 'Templates/Daily.md': '' });
  const index = new LiveIndex({ vault, readSettings: () => settingsWith(['Templates/**']) });
  expect(index.holds('A.md')).toBe(false);
  await index.rebuild();
  expect(['A.md', 'Templates/Daily.md', 'Gone.md'].map((path) => index.holds(path))).toEqual([true, false, false]);
});

describe('the index at startup', () => {
  it('holds nothing until the vault is read, then its notes, without the excluded ones', async () => {
    const vault = new FakeVault({ 'A.md': 'See [[B]]', 'Work/B.md': '', 'Templates/Daily.md': '', 'photo.png': '' });
    const index = new LiveIndex({ vault, readSettings: () => settingsWith(['Templates/**']) });
    expect(index.getSnapshot()).toEqual({ index: null, problem: null, unread: [], files: [] });
    await index.rebuild();
    expect(pathsIn(index)).toEqual(['A.md', 'Work/B.md']);
    expect(outgoing(filled(index).db, 'A.md').map(({ path }) => path)).toEqual(['Work/B.md']);
    expect(filled(index).drawers.map(({ id }) => id)).toEqual(['Work']);
  });

  it('says why it could not read the vault, and starts once it can', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    vault.readingError = new Error('disk unplugged');
    const index = await started(vault);
    expect(index.getSnapshot()).toEqual({ index: null, problem: 'disk unplugged', unread: [], files: [] });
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

describe('the format of the dates', () => {
  const dated = (date: string) => `---\ndue: ${date}\n---\n`;

  it('is read in the notes with the vault', async () => {
    const index = await started(new FakeVault({ 'A.md': dated('15-12-2026') }));
    expect(filled(index).dateFormat).toEqual({ format: 'DD-MM-YYYY', found: true });
  });

  it('stays the one found while notes change, until the whole vault is read again', async () => {
    const vault = new FakeVault({ 'A.md': dated('15-12-2026') });
    const index = await started(vault);
    vault.write('A.md', dated('2026/12/15'));
    await settled(index);
    expect(filled(index).dateFormat).toEqual({ format: 'DD-MM-YYYY', found: true });
    await index.rebuild();
    expect(filled(index).dateFormat).toEqual({ format: 'YYYY/MM/DD', found: true });
  });

  it('is found with the first date written in a vault that had none', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    expect(filled(index).dateFormat).toEqual({ format: 'YYYY-MM-DD', found: false });
    vault.write('A.md', dated('15/12/2026'));
    await settled(index);
    expect(filled(index).dateFormat).toEqual({ format: 'DD/MM/YYYY', found: true });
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

describe('the settings looked at again', () => {
  it('rebuild the index when they changed, whatever was in it', async () => {
    const vault = new FakeVault({ 'A.md': '', 'Templates/Daily.md': '' });
    let exclude: string[] = [];
    const index = await started(vault, () => settingsWith(exclude));
    exclude = ['Templates/**'];
    await index.followSettings();
    expect(pathsIn(index)).toEqual(['A.md']);
    expect(filled(index).settings.exclude).toEqual(['Templates/**']);
  });

  it('leave the index and its readers alone when they are the same', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.readings = 0;
    await index.followSettings();
    expect(told).not.toHaveBeenCalled();
    expect(vault.readings).toBe(0);
  });

  it('do not start the first reading, which waits for Obsidian to list the whole vault', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = new LiveIndex({ vault, readSettings: () => settingsWith() });
    await index.followSettings();
    expect(index.getSnapshot()).toEqual({ index: null, problem: null, unread: [], files: [] });
    expect(vault.readings).toBe(0);
  });

  it('say why they could not be read, and the index goes on once they can', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const readSettings = vi.fn(() => settingsWith());
    const index = await started(vault, readSettings);
    readSettings.mockImplementation(() => {
      throw new Error('disk unplugged');
    });
    await index.followSettings();
    expect(index.getSnapshot().problem).toBe('disk unplugged');
    readSettings.mockImplementation(() => settingsWith());
    vault.write('B.md', '');
    await settled(index);
    expect(index.getSnapshot().problem).toBeNull();
    expect(pathsIn(index)).toEqual(['A.md', 'B.md']);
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
    const vault = new FakeVault({ 'A.md': '', 'photo.png': '', 'Templates/Daily.md': '' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.write('photo.png', 'Cropped');
    vault.write('Templates/Daily.md', 'Typed');
    await settled(index);
    expect(told).not.toHaveBeenCalled();
  });

  it('lists the files it leaves out as they come and go, and stays the same index', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    const content = filled(index);
    expect(index.getSnapshot().files).toEqual(['A.md']);
    vault.write('photo.png', '');
    vault.write('Templates/Daily.md', '');
    await settled(index);
    expect(index.getSnapshot().files).toEqual(['A.md', 'photo.png', 'Templates/Daily.md']);
    vault.delete('photo.png');
    await settled(index);
    expect(index.getSnapshot().files).toEqual(['A.md', 'Templates/Daily.md']);
    expect(filled(index)).toBe(content);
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

describe('an index asked to catch up', () => {
  it('holds what was just written, without the delay, and works once for it', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.write('B.md', '');
    await index.catchUp();
    expect(pathsIn(index)).toEqual(['A.md', 'B.md']);
    await settled(index);
    expect(told).toHaveBeenCalledOnce();
  });

  it('still follows what comes next', async () => {
    const vault = new FakeVault({ 'A.md': '' });
    const index = await started(vault);
    await index.catchUp();
    vault.write('B.md', '');
    await settled(index);
    expect(pathsIn(index)).toEqual(['A.md', 'B.md']);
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

  it('keeps the last index while a rebuild can read nothing, and rebuilds at the next event', async () => {
    const vault = new FakeVault({ 'A.md': 'old words' });
    const index = await started(vault);
    vault.readingError = new Error('disk unplugged');
    vault.write('B.md', '');
    await index.rebuild();
    expect(index.getSnapshot()).toMatchObject({ problem: 'disk unplugged', unread: [] });
    expect(pathsIn(index)).toEqual(['A.md']);
    vault.readingError = null;
    vault.write('C.md', '');
    await settled(index);
    expect(index.getSnapshot().problem).toBeNull();
    expect(pathsIn(index)).toEqual(['A.md', 'B.md', 'C.md']);
  });
});

describe('a note that cannot be read', () => {
  const LOCKED = { path: 'Locked.md', reason: 'no access to Locked.md' };

  it('is left out at startup and named, and the others are there', async () => {
    const vault = new FakeVault({ 'A.md': '', 'Locked.md': '' });
    vault.unreadable.add('Locked.md');
    const index = await started(vault);
    expect(pathsIn(index)).toEqual(['A.md']);
    expect(index.getSnapshot()).toMatchObject({ problem: null, unread: [LOCKED] });
  });

  it('does not stop the notes changed with it from reaching the index', async () => {
    const vault = new FakeVault({ 'A.md': 'old words' });
    const index = await started(vault);
    vault.unreadable.add('Locked.md');
    vault.write('Locked.md', '');
    vault.write('A.md', 'new words');
    await settled(index);
    expect(searchText(filled(index).db, 'new', 5).map(({ path }) => path)).toEqual(['A.md']);
    expect(index.getSnapshot()).toMatchObject({ problem: null, unread: [LOCKED] });
  });

  it('leaves the index, as a rebuild would leave it out', async () => {
    const vault = new FakeVault({ 'A.md': '', 'Locked.md': 'old words' });
    const index = await started(vault);
    vault.unreadable.add('Locked.md');
    vault.write('Locked.md', 'new words');
    await settled(index);
    expect(contentOf(index)).toEqual(contentOf(await rebuiltFrom(vault)));
    expect(index.getSnapshot().unread).toEqual([LOCKED]);
  });

  it('is tried again with the next change, whichever note it is about', async () => {
    const vault = new FakeVault({ 'A.md': '', 'Locked.md': '' });
    vault.unreadable.add('Locked.md');
    const index = await started(vault);
    vault.unreadable.clear();
    vault.write('A.md', 'other words');
    await settled(index);
    expect(pathsIn(index)).toEqual(['A.md', 'Locked.md']);
    expect(index.getSnapshot().unread).toEqual([]);
  });

  it('is forgotten once deleted, and followed under its new name once renamed', async () => {
    const vault = new FakeVault({ 'A.md': '', 'Gone.md': '', 'Locked.md': '' });
    vault.unreadable.add('Gone.md').add('Locked.md').add('Moved.md');
    const index = await started(vault);
    vault.delete('Gone.md');
    vault.rename('Locked.md', 'Moved.md');
    await settled(index);
    expect(index.getSnapshot().unread).toEqual([{ path: 'Moved.md', reason: 'no access to Moved.md' }]);
  });

  it('does not wake the readers of the index when it still cannot be read and nothing else changed', async () => {
    const vault = new FakeVault({ 'A.md': '', 'Locked.md': '', 'photo.png': '' });
    vault.unreadable.add('Locked.md');
    const index = await started(vault);
    const told = vi.fn();
    index.subscribe(told);
    vault.write('photo.png', 'Cropped');
    await settled(index);
    expect(told).not.toHaveBeenCalled();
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
    expect(index.getSnapshot()).toEqual({ index: null, problem: null, unread: [], files: [] });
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
