import { describe, expect, it } from 'vitest';
import { userConfigSchema } from '@/settings/user-config';
import { scanVaultFiles } from '@/vault-index/vault-files';
import { tempVault } from '../testing/temp-vault';
import { NO_OWN_SETTINGS } from './own-settings';
import { DEFAULT_CONFIG, indexedNotes, readVaultSettings } from './vault-settings';

const VAULT_DIR = '/vault';
const CONFIG_DIR = '.obsidian';
const NOTHING_CHOSEN = { configDir: CONFIG_DIR, locale: 'en', own: NO_OWN_SETTINGS };

describe('the settings of the vault', () => {
  it("start from the defaults of Kasten's config", () => {
    expect({ ...DEFAULT_CONFIG, vaultDir: VAULT_DIR }).toEqual(userConfigSchema.parse({ vaultDir: VAULT_DIR }));
  });

  it("exclude the templates Obsidian's own settings name", async () => {
    const vaultDir = tempVault({
      '.obsidian/templates.json': JSON.stringify({ folder: 'Templates' }),
      '.obsidian/daily-notes.json': JSON.stringify({ template: 'Meta/Daily' }),
    });
    const { exclude } = await readVaultSettings(vaultDir, NOTHING_CHOSEN);
    expect(exclude).toEqual(['Templates/**', 'Meta/Daily.md']);
  });

  it('come from the configuration folder the vault uses, whatever its name', async () => {
    const vaultDir = tempVault({
      '.obsidian/daily-notes.json': JSON.stringify({ folder: 'Old journal' }),
      '.obsidian-work/daily-notes.json': JSON.stringify({ folder: 'Journal' }),
      '.obsidian-work/templates.json': JSON.stringify({ folder: 'Templates' }),
    });
    const settings = await readVaultSettings(vaultDir, { ...NOTHING_CHOSEN, configDir: '.obsidian-work' });
    expect(settings.daily).toMatchObject({ folder: 'Journal' });
    expect(settings.exclude).toEqual(['Templates/**']);
  });

  it('exclude nothing in a vault without settings', async () => {
    expect((await readVaultSettings(tempVault({}), NOTHING_CHOSEN)).exclude).toEqual([]);
  });
});

describe('what the user chose in the plugin', () => {
  it('goes to the drawers and the shelves, and the daily notes are named in the language of Obsidian', async () => {
    const vaultDir = tempVault({ '.obsidian/daily-notes.json': JSON.stringify({ format: 'D MMMM' }) });
    const own = {
      drawers: [{ folder: 'Work', label: 'Work', key: 'W' }],
      excludedFolders: [],
      shelves: [{ folder: 'To publish', label: 'Posts', dateFormat: 'DD-MM-YYYY' }],
    };
    const settings = await readVaultSettings(vaultDir, { configDir: CONFIG_DIR, locale: 'fr', own });
    expect(settings.drawers).toEqual(own.drawers);
    expect(settings.shelves).toEqual(own.shelves);
    expect(settings.daily).toEqual({ folder: '', pathFormat: 'D MMMM', locale: 'fr' });
  });

  it('makes one drawer per folder at the root while no drawer is chosen', async () => {
    expect((await readVaultSettings(tempVault({}), NOTHING_CHOSEN)).drawers).toBe('auto');
  });

  it.each(['Archive', 'Archive/2025', 'Notes [old] (2024)', '{Draft}', 'What?', '!Later', 'A+B @ C'])(
    'leaves out the folder "%s" and all it holds, read as a name and not as a pattern',
    async (folder) => {
      const own = { ...NO_OWN_SETTINGS, excludedFolders: [folder] };
      const { exclude } = await readVaultSettings(tempVault({}), { ...NOTHING_CHOSEN, own });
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
