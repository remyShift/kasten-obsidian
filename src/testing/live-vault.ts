import { LiveIndex } from '../live-index/live-index';
import { NO_OWN_SETTINGS, type OwnSettings } from '../settings/own-settings';
import { readVaultSettings } from '../settings/vault-settings';
import { vaultAccess } from '../vault-access/vault-access';
import { FakeVault } from './fake-vault';

interface LiveVaultOptions {
  locale?: string;
  emptyFolders?: string[];
  own?: Partial<OwnSettings>;
  /** Obsidian's own settings, by the name of their file. */
  configFiles?: Record<string, string>;
}

/** A vault in memory with the index that follows it, read once, and what the projects' writes take of both. */
export async function liveVault(notes: Record<string, string>, options: LiveVaultOptions = {}) {
  const { locale = 'en', emptyFolders = [], own, configFiles = {} } = options;
  const files = new FakeVault(notes, emptyFolders);
  const readConfigFile = (path: string) => Promise.resolve(configFiles[path] ?? null);
  const liveIndex = new LiveIndex({
    vault: files,
    readSettings: () => readVaultSettings(readConfigFile, { locale, own: { ...NO_OWN_SETTINGS, ...own } }),
  });
  files.onEvent((event) => liveIndex.record(event));
  await liveIndex.rebuild();
  return { files, liveIndex, projects: { liveIndex, vault: vaultAccess(files) } };
}
