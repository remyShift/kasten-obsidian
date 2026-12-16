import picomatch from 'picomatch';
import { readObsidianSettings } from '@/settings/obsidian-settings';
import { resolveSettings, type VaultSettings } from '@/settings/settings';
import type { UserConfig } from '@/settings/user-config';
import type { OwnSettings } from './own-settings';

/**
 * What Kasten's config schema gives a config that names only a vault. Written out because the schema needs zod,
 * which would double the bundle (docs/adr/0003); a test holds the two together.
 */
export const DEFAULT_CONFIG: Omit<UserConfig, 'vaultDir'> = {
  owner: '',
  locale: 'en',
  drawers: 'auto',
  exclude: [],
  daily: {},
  shelves: [],
  activity: 'auto',
  projects: { templateMode: 'merged', timeline: { start: 'start', end: 'due' }, pinned: [] },
  plugins: {},
  tabs: { order: [], hidden: [] },
};

export interface ChosenSettings {
  /** The folder of Obsidian's own settings, from the root of the vault: `.obsidian`, unless the user renamed it. */
  configDir: string;
  /** The language of Obsidian, which names the months and the days of the daily notes. */
  locale: string;
  own: OwnSettings;
}

export async function readVaultSettings(
  vaultDir: string,
  { configDir, locale, own }: ChosenSettings,
): Promise<VaultSettings> {
  const config = {
    ...DEFAULT_CONFIG,
    vaultDir,
    locale,
    drawers: own.drawers.length > 0 ? own.drawers : DEFAULT_CONFIG.drawers,
    exclude: own.excludedFolders.map(everythingIn),
    shelves: own.shelves,
  };
  return resolveSettings(config, vaultDir, await readObsidianSettings(vaultDir, configDir));
}

/** Kasten's config excludes patterns: a folder's name may hold what means something in one. */
const everythingIn = (folder: string) => `${folder.replaceAll(/[\\!*?+@|()[\]{}]/g, String.raw`\$&`)}/**`;

/**
 * Whether a file belongs in the index, by the rules of Kasten's scan (`vault-files.ts`): a visible note, with neither
 * its path nor one of its folders excluded. The scan walks folders, where events and Obsidian give whole paths. It also
 * skips symbolic links, which the plugin keeps on purpose (docs/adr/0002).
 */
export function indexedNotes(exclude: string[]): (path: string) => boolean {
  const isExcluded = picomatch(exclude.length > 0 ? exclude : ['!**'], { dot: true });
  return (path) => {
    if (!path.endsWith('.md')) return false;
    const segments = path.split('/');
    if (segments.some((segment) => segment.startsWith('.'))) return false;
    const folders = segments.slice(0, -1).map((_, position) => `${segments.slice(0, position + 1).join('/')}/`);
    return ![...folders, path].some((candidate) => isExcluded(candidate));
  };
}
