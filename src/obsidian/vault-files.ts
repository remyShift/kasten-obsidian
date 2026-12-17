import { MarkdownView, type App, type TFile, type Vault } from 'obsidian';
import { creationTimeMs } from '@/vault-index/vault-files';
import type { VaultFile } from '../live-index/vault-notes';
import type { VaultFiles } from '../vault-access/vault-access';

/** The note the index names by its composed (NFC) path, which Obsidian spells as the disk does. */
export function noteAt(vault: Vault, path: string): TFile | undefined {
  return vault.getFileByPath(path) ?? vault.getMarkdownFiles().find((note) => note.path.normalize('NFC') === path);
}

/** All the plugin reads and writes by path, through Obsidian's own API (docs/adr/0010). */
export function vaultFiles({ vault, workspace }: App): VaultFiles {
  const fileAt = (path: string) => {
    const file = vault.getFileByPath(path);
    if (!file) throw new Error(`No file at ${path}`);
    return file;
  };
  return {
    files: () => vault.getFiles().map(({ path }) => path),
    folders: () => vault.getAllFolders().map(({ path }) => path),
    read: async (path) => await vault.cachedRead(fileAt(path)),
    process: async (path, change) => {
      const file = fileAt(path);
      // What is typed and not saved yet would be merged with the change, letter by letter.
      const views = workspace.getLeavesOfType('markdown').map(({ view }) => view);
      for (const view of views) if (view instanceof MarkdownView && view.file === file) await view.save();
      await vault.process(file, change);
    },
    create: async (path, text) => void (await vault.create(path, text)),
    createFolder: async (path) => void (await vault.createFolder(path)),
  };
}

/** A note as the index reads it. */
export function vaultFile(vault: Vault, file: TFile): VaultFile {
  const path = file.path.normalize('NFC');
  return {
    path,
    read: async () => {
      if (vault.getFileByPath(file.path) !== file) return null;
      return {
        relativePath: path,
        raw: await vault.cachedRead(file),
        mtimeMs: file.stat.mtime,
        birthtimeMs: creationTimeMs({ birthtimeMs: file.stat.ctime, mtimeMs: file.stat.mtime }),
      };
    },
  };
}
