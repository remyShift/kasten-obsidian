import { describe, expect, it } from 'vitest';
import { userConfigSchema } from '@/settings/user-config';
import { scanVaultFiles } from '@/vault-index/vault-files';
import { tempVault } from '../testing/temp-vault';
import { DEFAULT_CONFIG, indexedNotes, readVaultSettings } from './vault-settings';

const VAULT_DIR = '/vault';

describe('the settings of the vault', () => {
  it("start from the defaults of Kasten's config", () => {
    expect({ ...DEFAULT_CONFIG, vaultDir: VAULT_DIR }).toEqual(userConfigSchema.parse({ vaultDir: VAULT_DIR }));
  });

  it("exclude the templates Obsidian's own settings name", async () => {
    const vaultDir = tempVault({
      '.obsidian/templates.json': JSON.stringify({ folder: 'Templates' }),
      '.obsidian/daily-notes.json': JSON.stringify({ template: 'Meta/Daily' }),
    });
    const { exclude } = await readVaultSettings(vaultDir);
    expect(exclude).toEqual(['Templates/**', 'Meta/Daily.md']);
  });

  it('exclude nothing in a vault without settings', async () => {
    expect((await readVaultSettings(tempVault({}))).exclude).toEqual([]);
  });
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
