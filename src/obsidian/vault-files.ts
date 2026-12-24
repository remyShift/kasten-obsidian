import { FileSystemAdapter, MarkdownView, type App, type TFile, type Vault } from 'obsidian';
import { creationTimeMs } from '@/vault-index/vault-files';
import type { Device } from '../archivist/device';
import type { VaultFile } from '../live-index/vault-notes';
import type { VaultFiles } from '../vault-access/vault-access';

/** The file a link names by its composed (NFC) path, a note or not, however Obsidian spells it. */
export function noteAt(vault: Vault, path: string): TFile | undefined {
  return vault.getFileByPath(path) ?? vault.getFiles().find((file) => file.path.normalize('NFC') === path);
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

/** The vault's folder on this computer: for git alone, since the plugin opens no file (docs/adr/0009, 0022). */
export const folderOf = ({ adapter }: Vault): string | null =>
  adapter instanceof FileSystemAdapter ? adapter.getBasePath() : null;

/** What Obsidian keeps in its own profile on this computer, for this vault. */
export const localDevice = (app: App): Device => ({
  load: (key) => app.loadLocalStorage(key) as unknown,
  save: (key, value) => app.saveLocalStorage(key, value),
});

/** Where Obsidian's settings put a new note. "Beside the current file" is the top of the vault: a Kasten tab has none. */
export const newNoteFolder = ({ fileManager }: App, fileName: string): string =>
  fileManager.getNewFileParent('', fileName).path;
