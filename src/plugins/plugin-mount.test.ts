import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveIndex } from '../live-index/live-index';
import type { FakeVault } from '../testing/fake-vault';
import { liveVault } from '../testing/live-vault';
import { PluginMount } from './plugin-mount';

const OFFER = 'Offers/Acme.md';
const NOTES = {
  [OFFER]: '---\nstatus: Found\nlink: https://example.com\n---\nSee [[Elsewhere]].\n',
  'Offers/Below/Beta.md': '---\nstatus: Applied\n---\n',
  'offers list.md': '',
  'Work/Elsewhere.md': 'Not theirs.',
};

let files: FakeVault;
let liveIndex: LiveIndex;
let mount: PluginMount;
const openNote = vi.fn();
const openLink = vi.fn();

beforeEach(() => void vi.stubGlobal('window', globalThis));
afterEach(() => {
  liveIndex.close();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function mounted(apiVersion = 2, configFiles: Record<string, string> = {}) {
  const live = await liveVault(NOTES, { configFiles });
  ({ files, liveIndex } = live);
  const plugin = { folder: 'Offers', apiVersion, locale: 'en', settings: { tabLabel: 'Offers' } };
  mount = new PluginMount({ ...live.projects, openNote, openLink }, plugin);
}

const ask = (type: string, fields: object = {}) => mount.kasten.request({ type, ...fields });
const setStatus = (path: string, status: string, expected: string) =>
  ask('setProperties', { path, set: { status }, expect: { status: expected } });

describe('what a plugin of Kasten asks', () => {
  it('comes with its folder, its settings and its language', async () => {
    await mounted();
    expect(mount.kasten.init).toMatchObject({
      apiVersion: 2,
      locale: 'en',
      settings: { folder: 'Offers', tabLabel: 'Offers' },
    });
  });

  it('gets the notes of its folder, and no other', async () => {
    await mounted();
    const { status, body } = await ask('listNotes');
    expect(status).toBe(200);
    expect((body as { notes: { path: string }[] }).notes.map(({ path }) => path)).toEqual([
      OFFER,
      'Offers/Below/Beta.md',
    ]);
    expect((await ask('readNote', { path: 'Work/Elsewhere.md' })).status).toBe(404);
    expect((await setStatus('Work/Elsewhere.md', 'Mine', '')).status).toBe(404);
    expect(files.contents['Work/Elsewhere.md']).toBe('Not theirs.');
  });

  it('changes a status with its line of history, already in the index when it answers', async () => {
    await mounted();
    expect((await setStatus(OFFER, 'Applied', 'Found')).status).toBe(200);
    expect(files.contents[OFFER]).toMatch(
      /^---\nstatus: Applied\n[^]*history:\n {2}- "?\d{4}-\d\d-\d\d Applied"?\n---\nSee /,
    );
    const { body } = await ask('listNotes');
    expect(body).toMatchObject({ notes: [{ path: OFFER, properties: { status: 'Applied' } }, {}] });
  });

  it("dates that line in the vault's format, which it is told", async () => {
    await mounted(2, { 'templates.json': JSON.stringify({ dateFormat: 'DD-MM-YYYY' }) });
    await setStatus(OFFER, 'Applied', 'Found');
    expect(files.contents[OFFER]).toMatch(/\n {2}- \d\d-\d\d-\d{4} Applied\n/);
    expect((await ask('listNotes')).body).toMatchObject({ dateFormat: 'DD-MM-YYYY' });
  });

  it('is refused a change of what changed meanwhile, with what is there now', async () => {
    await mounted();
    const before = files.contents[OFFER];
    expect(await setStatus(OFFER, 'Applied', 'Rejected')).toMatchObject({
      status: 409,
      body: { properties: { status: 'Found' } },
    });
    expect(files.contents[OFFER]).toBe(before);
  });

  it('writes a text against the version it read, and leaves the properties alone', async () => {
    await mounted();
    const { body } = await ask('readNote', { path: OFFER });
    const { version } = body as { version: string };
    expect((await ask('setBody', { path: OFFER, text: 'Mine.\n', version })).status).toBe(200);
    expect(files.contents[OFFER]).toBe('---\nstatus: Found\nlink: https://example.com\n---\nMine.\n');
    expect(await ask('setBody', { path: OFFER, text: 'Late.\n', version })).toMatchObject({
      status: 409,
      body: { body: 'Mine.\n' },
    });
  });

  it('creates a note in its folder, reads it at once, and never replaces one', async () => {
    await mounted();
    expect((await ask('createNote', { name: 'Week', text: 'Table' })).status).toBe(200);
    expect(await ask('readNote', { path: 'Offers/Week.md' })).toMatchObject({ status: 200, body: { body: 'Table' } });
    expect((await ask('createNote', { name: 'week', text: 'Other' })).status).toBe(409);
    expect((await ask('createNote', { name: '../Out', text: '' })).status).toBe(400);
    expect(files.contents['Offers/Week.md']).toBe('Table');
  });

  it('opens a note with the click it was asked by, and the one a link leads to', async () => {
    await mounted();
    const click = { metaKey: true } as MouseEvent;
    mount.clicked(click);
    expect((await ask('openNote', { path: OFFER })).status).toBe(200);
    expect(openNote).toHaveBeenLastCalledWith(OFFER, click);
    expect(await ask('openWikilink', { path: OFFER, target: 'Elsewhere' })).toEqual({ status: 200, body: null });
    expect(openNote).toHaveBeenLastCalledWith('Work/Elsewhere.md', click);
    expect((await ask('openWikilink', { path: OFFER, target: 'Nowhere' })).status).toBe(404);
  });

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'obsidian://open', 'data:text/html,x', ''])(
    'opens the web in the browser, and not "%s"',
    async (url) => {
      await mounted();
      expect((await ask('openLink', { url })).status).toBe(400);
      expect(openLink).not.toHaveBeenCalled();
      expect((await ask('openLink', { url: 'https://example.com' })).status).toBe(200);
      expect(openLink).toHaveBeenCalledExactlyOnceWith('https://example.com');
    },
  );

  it('is held to the version of the API it speaks', async () => {
    await mounted(1);
    expect((await ask('createNote', { name: 'Week', text: '' })).status).toBe(400);
    expect(files.contents).not.toHaveProperty('Offers/Week.md');
  });

  it('is always answered, whatever fails', async () => {
    await mounted();
    files.process = () => Promise.reject(new Error('disk full'));
    expect((await setStatus(OFFER, 'Applied', 'Found')).status).toBe(503);
    expect((await ask('somethingElse')).status).toBe(400);
  });
});

describe('the changes of its folder', () => {
  const latest = () => {
    const { index } = liveIndex.getSnapshot();
    if (!index) throw new Error('No index');
    return index;
  };

  it('are told once the index holds them, those of other folders are not', async () => {
    await mounted();
    const changed = vi.fn();
    mount.follow(latest());
    const stop = mount.kasten.onFolderChange?.(changed);
    files.write('Work/Elsewhere.md', 'Changed.');
    files.write('offers list.md', 'Changed.');
    await liveIndex.catchUp();
    mount.follow(latest());
    expect(changed).not.toHaveBeenCalled();
    files.write(OFFER, '---\nstatus: Rejected\n---\n');
    files.delete('Offers/Below/Beta.md');
    await liveIndex.catchUp();
    mount.follow(latest());
    expect(changed).toHaveBeenCalledOnce();
    stop?.();
    files.write(OFFER, '');
    await liveIndex.catchUp();
    mount.follow(latest());
    expect(changed).toHaveBeenCalledOnce();
  });
});
