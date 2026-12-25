import { describe, expect, it } from 'vitest';
import type { ConfigFileReader } from '@/settings/obsidian-settings';
import { userConfigSchema } from '@/settings/user-config';
import { scanVaultFiles } from '@/vault-index/vault-files';
import { tempVault } from '../testing/temp-vault';
import { NO_OWN_SETTINGS } from './own-settings';
import { DEFAULT_CONFIG, indexedNotes, readVaultSettings } from './vault-settings';

const VAULT_DIR = '/vault';
const NOTHING_CHOSEN = { locale: 'en', own: NO_OWN_SETTINGS };

/** Reads Obsidian's own settings from these files, by their path in its folder. */
const configFiles =
  (files: Record<string, string>): ConfigFileReader =>
  (path) =>
    Promise.resolve(files[path] ?? null);

describe('the settings of the vault', () => {
  it("start from the defaults of Kasten's config", () => {
    expect({ ...DEFAULT_CONFIG, vaultDir: VAULT_DIR }).toEqual(userConfigSchema.parse({ vaultDir: VAULT_DIR }));
  });

  it("exclude the templates Obsidian's own settings name", async () => {
    const read = configFiles({
      'templates.json': JSON.stringify({ folder: 'Templates' }),
      'daily-notes.json': JSON.stringify({ template: 'Meta/Daily' }),
    });
    const { exclude } = await readVaultSettings(read, NOTHING_CHOSEN);
    expect(exclude).toEqual(['Templates/**', 'Meta/Daily.md']);
  });

  it('count a file Obsidian cannot read as absent', async () => {
    const read = () => Promise.reject(new Error('ENOENT'));
    expect(await readVaultSettings(read, NOTHING_CHOSEN)).toMatchObject({ daily: null, exclude: [] });
  });

  it('exclude nothing in a vault without settings', async () => {
    expect((await readVaultSettings(configFiles({}), NOTHING_CHOSEN)).exclude).toEqual([]);
  });
});

describe('what the user chose in the plugin', () => {
  it('goes to the drawers and the shelves, and the daily notes are named in the language of Obsidian', async () => {
    const read = configFiles({ 'daily-notes.json': JSON.stringify({ format: 'D MMMM' }) });
    const own = {
      ...NO_OWN_SETTINGS,
      drawers: [{ folder: 'Work', label: 'Work', key: 'W' }],
      excludedFolders: [],
      shelves: [{ folder: 'To publish', label: 'Posts', dateFormat: 'DD-MM-YYYY' }],
    };
    const settings = await readVaultSettings(read, { locale: 'fr', own });
    expect(settings.drawers).toEqual(own.drawers);
    expect(settings.shelves).toEqual(own.shelves);
    expect(settings.daily).toEqual({ folder: '', pathFormat: 'D MMMM', locale: 'fr' });
  });

  it('gives the pinned folders their tabs, in the order chosen', async () => {
    const pinned = [
      { folder: 'Work/Clients', label: 'Clients' },
      { folder: 'Home', label: 'At home' },
    ];
    const own = { ...NO_OWN_SETTINGS, pinned };
    expect((await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own })).projects.pinned).toEqual(pinned);
  });

  it('leaves out the notes of a pattern, beside the folders, which stay names', async () => {
    const own = {
      ...NO_OWN_SETTINGS,
      excludedFolders: ['Notes [old]'],
      excludedPatterns: ['**/_*.md', 'Work/*/Log.md'],
    };
    const { exclude } = await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own });
    const left = ['Work/Plan.md', 'Work/Log.md', 'Notes o/Kept.md'];
    const out = ['_template.md', 'Work/_template.md', 'Work/Site/Log.md', 'Notes [old]/Gone.md'];
    expect([...out, ...left].filter(indexedNotes(exclude))).toEqual(left);
  });

  it.each([
    { locale: 'fr', language: 'en' as const, tasksFolder: 'Tâches' },
    { locale: 'en', language: 'fr' as const, tasksFolder: 'Tasks' },
  ])('reads and names what is in the vault in $locale, though the plugin speaks $language', async (chosen) => {
    const { locale, language, tasksFolder } = chosen;
    const read = configFiles({ 'daily-notes.json': JSON.stringify({ format: 'YYYY/MMMM/DD' }) });
    const settings = await readVaultSettings(read, { locale, own: { ...NO_OWN_SETTINGS, language } });
    expect(settings).toEqual(await readVaultSettings(read, { locale, own: NO_OWN_SETTINGS }));
    expect(settings).toMatchObject({ locale, daily: { locale }, projects: { tasksFolder } });
  });

  it("reads and names what is in the vault in its own language, whichever is Obsidian's", async () => {
    const read = configFiles({ 'daily-notes.json': JSON.stringify({ format: 'YYYY/MMMM/DD' }) });
    const own = { ...NO_OWN_SETTINGS, vaultLanguage: 'fr' as const };
    const settings = await readVaultSettings(read, { locale: 'en', own });
    expect(settings).toEqual(await readVaultSettings(read, { locale: 'fr', own: NO_OWN_SETTINGS }));
  });

  it("puts the daily notes where the user says, and leaves the rest of them to Obsidian's settings", async () => {
    const read = configFiles({
      'daily-notes.json': JSON.stringify({ folder: 'Journal', format: 'DD-MM-YYYY', template: 'Meta/Daily' }),
    });
    const own = { ...NO_OWN_SETTINGS, dailyFormat: 'YYYY/MMMM/DD-MM-YYYY' };
    expect(await readVaultSettings(read, { ...NOTHING_CHOSEN, own })).toMatchObject({
      daily: { folder: 'Journal', pathFormat: 'YYYY/MMMM/DD-MM-YYYY' },
      dailyTemplate: 'Meta/Daily',
    });
    const moved = { ...NO_OWN_SETTINGS, dailyFolder: 'Diary' };
    expect(await readVaultSettings(read, { ...NOTHING_CHOSEN, own: moved })).toMatchObject({
      daily: { folder: 'Diary', pathFormat: 'DD-MM-YYYY' },
    });
  });

  it('gives the tracking and the timetable their folder, once they have one', async () => {
    const chosen = { timetableOn: true, timetableFolder: 'Week', timetableNote: 'Term', trackingLabel: 'Offers' };
    const own = { ...NO_OWN_SETTINGS, ...chosen };
    expect((await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own })).plugins).toEqual([
      { id: 'timetable', folder: 'Week', tabLabel: '', hash: '', settings: { note: 'Term' } },
    ]);
  });

  it('names who the vault belongs to', async () => {
    const own = { ...NO_OWN_SETTINGS, owner: 'Sam' };
    expect((await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own })).owner).toBe('Sam');
  });

  it('gives a card its folder and its template, which is no card itself', async () => {
    const read = configFiles({
      'app.json': JSON.stringify({ newFileLocation: 'folder', newFileFolderPath: 'New' }),
    });
    const own = { ...NO_OWN_SETTINGS, captureFolder: 'Inbox', captureTemplate: 'Meta/Capture' };
    expect(await readVaultSettings(read, { ...NOTHING_CHOSEN, own })).toMatchObject({
      captureFolder: 'Inbox',
      captureTemplate: 'Meta/Capture',
      exclude: ['Meta/Capture.md'],
    });
    const left = await readVaultSettings(read, NOTHING_CHOSEN);
    expect(left).toMatchObject({ captureFolder: 'New', captureTemplate: null });
  });

  it('orders and hides the tabs', async () => {
    const tabs = { order: ['registers', 'pinned:Home'], hidden: ['corkboard'] };
    const own = { ...NO_OWN_SETTINGS, tabs };
    expect((await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own })).tabs).toEqual(tabs);
  });

  it('leaves to Kasten what is not chosen of the projects, named in the language of Obsidian', async () => {
    const { projects } = await readVaultSettings(configFiles({}), { locale: 'fr', own: NO_OWN_SETTINGS });
    expect(projects).toEqual({
      folder: null,
      columns: null,
      template: null,
      templateMode: 'merged',
      timeline: { start: 'start', end: 'due' },
      tasksFolder: 'Tâches',
      pinned: [],
    });
  });

  it('goes to the projects', async () => {
    const own = {
      ...NO_OWN_SETTINGS,
      projectsFolder: 'Work/Projects',
      tasksFolder: 'To do',
      taskTemplate: 'Templates/Task.md',
      templateMode: 'single' as const,
      columns: ['Open', 'Closed'],
      timelineStart: 'begins',
    };
    const { projects } = await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own });
    expect(projects).toEqual({
      folder: 'Work/Projects',
      columns: ['Open', 'Closed'],
      template: 'Templates/Task.md',
      templateMode: 'single',
      timeline: { start: 'begins', end: 'due' },
      tasksFolder: 'To do',
      pinned: [],
    });
  });

  it('goes to the format of the dates, which is left to the notes otherwise', async () => {
    const own = { ...NO_OWN_SETTINGS, dateFormat: 'DD-MM-YYYY' };
    expect((await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own })).dateFormat).toBe('DD-MM-YYYY');
    expect((await readVaultSettings(configFiles({}), NOTHING_CHOSEN)).dateFormat).toBeNull();
  });

  it('puts the tasks straight into the folder of their project when told to', async () => {
    const own = { ...NO_OWN_SETTINGS, tasksFolder: '/' };
    expect((await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own })).projects.tasksFolder).toBe('');
  });

  it('makes one drawer per folder at the root while no drawer is chosen', async () => {
    expect((await readVaultSettings(configFiles({}), NOTHING_CHOSEN)).drawers).toBe('auto');
  });

  it.each(['Archive', 'Archive/2025', 'Notes [old] (2024)', '{Draft}', 'What?', '!Later', 'A+B @ C'])(
    'leaves out the folder "%s" and all it holds, read as a name and not as a pattern',
    async (folder) => {
      const own = { ...NO_OWN_SETTINGS, excludedFolders: [folder] };
      const { exclude } = await readVaultSettings(configFiles({}), { ...NOTHING_CHOSEN, own });
      const paths = [`${folder}/Note.md`, `${folder}/Deeper/Note.md`, 'Note.md', 'Other/Note.md', `${folder}s/Note.md`];
      expect(paths.filter(indexedNotes(exclude))).toEqual(['Note.md', 'Other/Note.md', `${folder}s/Note.md`]);
    },
  );
});

describe('the notes the index holds', () => {
  const paths = [
    'Root.md',
    'Image.png',
    'Archive/Old.md',
    'Archive/2025/Older.md',
    'Templates/Daily.md',
    'Templates/Work/Meeting.md',
    'Work/Templates/Kept.md',
    'Work/.draft.md',
    '.trash/Gone.md',
  ];

  it.each([
    { exclude: [] },
    { exclude: ['Templates/**'] },
    { exclude: ['Templates'] },
    { exclude: ['Templates/'] },
    { exclude: ['Archive/*'] },
    { exclude: ['**/Templates/**', 'Root.md'] },
    { exclude: ['*.md'] },
  ])("are those the site's scan finds with $exclude", async ({ exclude }) => {
    const vaultDir = tempVault(Object.fromEntries(paths.map((path) => [path, ''])));
    const scanned = (await scanVaultFiles(vaultDir, exclude)).map((file) => file.relativePath);
    expect(paths.filter(indexedNotes(exclude)).toSorted()).toEqual(scanned.toSorted());
  });
});
