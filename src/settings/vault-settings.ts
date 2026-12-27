import picomatch from 'picomatch';
import { obsidianSettingsFrom, type ConfigFileReader } from '@/settings/obsidian-settings';
import { resolveSettings, type VaultSettings } from '@/settings/settings';
import type { UserConfig } from '@/settings/user-config';
import type { OwnSettings } from './own-settings';
import { pluginsOf } from './plugin-choices';
import { TIMELINE, type ProjectChoices } from './project-choices';
import { languageOfVault, type VaultChoices } from './vault-choices';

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
  projects: { templateMode: 'merged', timeline: TIMELINE, pinned: [] },
  plugins: {},
  tabs: { order: [], hidden: [] },
};

const NO_FOLDER = '';

export interface ChosenSettings {
  locale: string;
  own: OwnSettings;
}

export async function readVaultSettings(
  readConfigFile: ConfigFileReader,
  { locale, own }: ChosenSettings,
): Promise<VaultSettings> {
  const config = {
    ...DEFAULT_CONFIG,
    vaultDir: NO_FOLDER,
    locale: languageOfVault(own, locale),
    owner: own.owner,
    drawers: own.drawers.length > 0 ? own.drawers : DEFAULT_CONFIG.drawers,
    exclude: [...own.excludedFolders.map(everythingIn), ...own.excludedPatterns],
    daily: dailyConfig(own),
    shelves: own.shelves,
    projects: projectsConfig(own),
    tabs: own.tabs,
    plugins: Object.fromEntries(pluginsOf(own).map(({ id, ...plugin }) => [id, plugin])),
    ...(own.captureFolder && { captureFolder: own.captureFolder }),
    ...(own.captureTemplate && { captureTemplate: own.captureTemplate }),
    ...(own.dateFormat && { dateFormat: own.dateFormat }),
  };
  return resolveSettings(config, NO_FOLDER, await obsidianSettingsFrom(readConfigFile));
}

const dailyConfig = ({ dailyFolder, dailyFormat }: VaultChoices): UserConfig['daily'] => ({
  ...(dailyFolder && { folder: dailyFolder }),
  ...(dailyFormat && { pathFormat: dailyFormat }),
});

function projectsConfig({ pinned, ...chosen }: ProjectChoices & Pick<OwnSettings, 'pinned'>): UserConfig['projects'] {
  const { projectsFolder, tasksFolder, taskTemplate, templateMode, columns, timelineStart, timelineEnd } = chosen;
  return {
    ...DEFAULT_CONFIG.projects,
    pinned,
    templateMode,
    timeline: { start: timelineStart || TIMELINE.start, end: timelineEnd || TIMELINE.end },
    ...(projectsFolder && { folder: projectsFolder }),
    ...(tasksFolder && { tasksFolder }),
    ...(taskTemplate && { template: taskTemplate }),
    ...(columns.length > 0 && { columns }),
  };
}

/** Kasten's config excludes patterns: a folder's name may hold what means something in one. */
const everythingIn = (folder: string) => `${folder.replaceAll(/[\\!*?+@|()[\]{}]/g, String.raw`\$&`)}/**`;

/**
 * By the rules of Kasten's scan (`vault-files.ts`), which also skips symbolic links: the plugin keeps them on purpose
 * (docs/adr/0002).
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
