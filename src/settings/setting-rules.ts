import { isAbsolute } from 'node:path';
import { formatDate } from '@/shared/dates';
import { vaultSegments } from '@/shared/vault-path';
import type { PinnedProject } from '@/settings/settings';
import type { DrawerInput } from '@/vault-index/drawers';
import type { SettingsMessages } from './messages';

export interface ShelfInput {
  label: string;
  folder: string;
  /** Notes whose name starts with a date in this format are flagged once it has passed. */
  dateFormat?: string;
}

/** Thrown by the rules below, which otherwise give a value back as it is kept. */
export class RefusedSetting extends Error {
  constructor(readonly reasonIn: (messages: SettingsMessages) => string) {
    super('Refused setting');
  }
}

export function valueOrRefusal<Value>(rule: () => Value): Value | RefusedSetting {
  try {
    return rule();
  } catch (error) {
    if (error instanceof RefusedSetting) return error;
    throw error;
  }
}

export function drawerFrom(entry: unknown, kept: DrawerInput[]): DrawerInput {
  const fields = fieldsOf(entry);
  const named = namedFolderFrom(fields, kept);
  const key = letterFrom(fields.key);
  return key ? { ...named, key } : named;
}

export function shelfFrom(entry: unknown, kept: ShelfInput[]): ShelfInput {
  const fields = fieldsOf(entry);
  const named = namedFolderFrom(fields, kept);
  const dateFormat = dateFormatFrom(fields.dateFormat);
  return dateFormat ? { ...named, dateFormat } : named;
}

export const pinnedFrom = (entry: unknown, kept: PinnedProject[]): PinnedProject =>
  namedFolderFrom(fieldsOf(entry), kept);

/** Whether a tab still has this name is not looked at: the header leaves out the names no tab has (docs/adr/0021). */
export function tabIdFrom(value: unknown): string {
  const id = textOf(value);
  if (!id) throw new RefusedSetting((messages) => messages.notATab);
  return id;
}

function fieldsOf(entry: unknown): Record<string, unknown> {
  if (!isRecord(entry)) throw new RefusedSetting((messages) => messages.notAnEntry);
  return entry;
}

function namedFolderFrom(fields: Record<string, unknown>, kept: { folder: string; label: string }[]) {
  const folders = kept.map(({ folder }) => folder);
  const labels = kept.map(({ label }) => label);
  return { folder: folderFrom(fields.folder, folders), label: labelFrom(fields.label, labels) };
}

/** Composed (NFC), as the index writes paths: a folder typed or saved decomposed still matches. */
export function folderFrom(value: unknown, taken: string[]): string {
  const path = textOf(value)
    .replace(/^[/\s]+|[/\s]+$/g, '')
    .normalize('NFC');
  if (!path) throw new RefusedSetting((messages) => messages.noFolder);
  if (!vaultSegments(path)) throw new RefusedSetting((messages) => messages.notInVault(path));
  if (taken.includes(path)) throw new RefusedSetting((messages) => messages.alreadyListed(path));
  return path;
}

/** The path of a note; empty when there is none. */
export function templateFrom(value: unknown): string {
  const path = textOf(value).normalize('NFC');
  if (path && !vaultSegments(path)) throw new RefusedSetting((messages) => messages.noSuchNote(path));
  return path;
}

export function labelFrom(value: unknown, taken: string[]): string {
  const label = textOf(value);
  if (!label) throw new RefusedSetting((messages) => messages.noLabel);
  if (taken.includes(label)) throw new RefusedSetting((messages) => messages.labelTaken(label));
  return label;
}

/** Empty when there is none: a drawer then takes the first letter of its label. */
export function letterFrom(value: unknown): string {
  const letter = textOf(value);
  if (letter.length > 1) throw new RefusedSetting((messages) => messages.oneLetter);
  return letter;
}

const ONE_DAY = new Date('2026-01-02T00:00');
const LATER_THAT_DAY = new Date('2026-01-02T13:14:15.016');
/** A day and a month fall on the same day of the week again within eleven years, but for the 29th of February. */
const YEARS_WALKED = 12;
/** Another year, month, day and weekday: a format that writes both the same holds no date. */
const ANOTHER_DAY = new Date('2027-02-03T00:00');

/** Empty when there is none. */
export function dateFormatFrom(value: unknown): string {
  const format = textOf(value);
  if (format && formatDate(ONE_DAY, format) === formatDate(ANOTHER_DAY, format))
    throw new RefusedSetting((messages) => messages.notADateFormat(format));
  return format;
}

/** Empty when there is none. Kasten dates a daily by its name alone, wherever it is: the name has to hold the whole day. */
export function dailyFormatFrom(value: unknown): string {
  const format = textOf(value);
  const nameFormat = format.split('/').at(-1) ?? '';
  const path = formatDate(ONE_DAY, format);
  const saysTheTime = formatDate(LATER_THAT_DAY, format) !== path;
  if (format && (!vaultSegments(path) || saysTheTime || comesBack(nameFormat)))
    throw new RefusedSetting((messages) => messages.notADailyFormat(format));
  return format;
}

/** Whether two days are written the same. */
function comesBack(format: string): boolean {
  const names = new Set<string>();
  const start = ONE_DAY.getFullYear();
  for (let day = new Date(start, 0, 1); day.getFullYear() < start + YEARS_WALKED; day.setDate(day.getDate() + 1)) {
    const name = formatDate(day, format);
    if (names.has(name)) return true;
    names.add(name);
  }
  return false;
}

/**
 * By its whole path: an app that was not opened from a terminal does not know where the others are. A path has to be
 * one of those `expected`, when they are told apart.
 */
export function programFrom(value: unknown, expected = /./): string {
  const program = textOf(value);
  if (program && !(isAbsolute(program) && expected.test(program)))
    throw new RefusedSetting((messages) => messages.notAFullPath);
  return program;
}

/** Empty when it is no text. */
export const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
