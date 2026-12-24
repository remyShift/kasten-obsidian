import {
  InvalidNotePathError,
  NoteEncodingError,
  NoteExistsError,
  NoteNotFoundError,
  type NoteEditingAccess,
} from '@/authoring/vault-access';
import { vaultSegments } from '@/shared/vault-path';

/**
 * What reading and writing need of Obsidian, which `src/obsidian/` gives. Paths are those Obsidian lists, spelled the
 * same; nothing under a hidden folder is listed.
 */
export interface VaultFiles {
  files: () => string[];
  folders: () => string[];
  read: (path: string) => Promise<string>;
  /** Writes what `change` makes of the file as it is on the disk, or nothing when it throws. */
  process: (path: string, change: (text: string) => string) => Promise<void>;
  /** Fails when the file exists, or when its folder is missing. */
  create: (path: string, text: string) => Promise<void>;
  createFolder: (path: string) => Promise<void>;
}

const BYTE_ORDER_MARK = '\uFEFF';
/** What Obsidian leaves where the bytes of a file are not UTF-8: writing the text back would damage the note. */
export const UNDECODED = '\uFFFD';

/** The vault as Kasten's authoring reads and writes it (its ADR 0040), over Obsidian's API (docs/adr/0010). */
export function vaultAccess(vault: VaultFiles): NoteEditingAccess {
  return {
    readNote: (path) => readNote(vault, path),
    readForEdit: (path) => readForEdit(vault, path),
    changeNote: (path, change) => changeNote(vault, path, change),
    createNote: (path, text) => createFile(vault, path, text),
    createBase: (path, text) => createFile(vault, path, text),
    findPath: (path) => Promise.resolve(samePath([...vault.files(), ...vault.folders()], path) ?? null),
  };
}

async function readNote(vault: VaultFiles, path: string): Promise<string | null> {
  const file = samePath(vault.files(), path);
  if (file === undefined) return null;
  const text = await vault.read(file).catch(() => null);
  return text === null ? null : withoutMark(text);
}

/** Refused as a change would be, where `readNote` gives null or a damaged text. */
async function readForEdit(vault: VaultFiles, path: string): Promise<string> {
  const file = samePath(vault.files(), path);
  if (file === undefined) throw new NoteNotFoundError(path);
  const text = await vault.read(file);
  if (text.includes(UNDECODED)) throw new NoteEncodingError(path);
  return withoutMark(text);
}

async function changeNote(vault: VaultFiles, path: string, change: (text: string) => string): Promise<void> {
  const file = samePath(vault.files(), path);
  if (file === undefined) throw new NoteNotFoundError(path);
  await vault.process(file, (raw) => {
    if (raw.includes(UNDECODED)) throw new NoteEncodingError(path);
    const text = withoutMark(raw);
    return raw.slice(0, raw.length - text.length) + change(text);
  });
}

async function createFile(vault: VaultFiles, path: string, text: string): Promise<string> {
  const segments = vaultSegments(path);
  if (!segments) throw new InvalidNotePathError(path);
  const taken = samePath(vault.files(), path);
  if (taken !== undefined) throw new NoteExistsError(taken);
  const created = [...(await folderFor(vault, segments.slice(0, -1))), ...segments.slice(-1)].join('/');
  await vault.create(created, text);
  return created;
}

/** The segments of the folder, each as the one already there spells it, created where there is none. */
async function folderFor(vault: VaultFiles, segments: string[]): Promise<string[]> {
  let folder: string[] = [];
  for (const segment of segments) {
    const wanted = [...folder, segment].join('/');
    const existing = samePath(vault.folders(), wanted);
    if (existing === undefined) await vault.createFolder(wanted);
    folder = (existing ?? wanted).split('/');
  }
  return folder;
}

/**
 * The path among these that names the same file. The index writes paths composed (NFC), Obsidian as the disk does.
 * macOS and Windows take two names that differ by their case for the same file: creating the second would fail.
 */
function samePath(paths: string[], wanted: string): string | undefined {
  const composed = wanted.normalize('NFC');
  const exact = paths.find((path) => path.normalize('NFC') === composed);
  return exact ?? paths.find((path) => path.normalize('NFC').toLowerCase() === composed.toLowerCase());
}

const withoutMark = (text: string) => (text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text);
