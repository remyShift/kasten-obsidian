import { isPropertyName } from '@/features/projects/property-types';
import { TEMPLATE_MODES, type TemplateMode } from '@/settings/config-values';
import { isDayFormat } from '@/shared/dates';
import { MAX_COLUMNS } from '@/shared/limits';
import { vaultSegments } from '@/shared/vault-path';
import { folderFrom, RefusedSetting, textOf, valueOrRefusal } from './setting-rules';

/** What the user chose for the projects. Empty, a setting is left to Kasten. */
export interface ProjectChoices {
  /** Left to Kasten: the folder named Projects or Projets. */
  projectsFolder: string;
  /** The folder of each project its new tasks go in; `/` for the project's own. */
  tasksFolder: string;
  /** The path of the general template. */
  taskTemplate: string;
  templateMode: TemplateMode;
  columns: string[];
  /** The names of the date properties a task's bar runs between on the timeline. */
  timelineStart: string;
  timelineEnd: string;
  /** How the notes write a date, in Obsidian's tokens. Left to Kasten: deduced from them. */
  dateFormat: string;
}

export const NO_PROJECT_CHOICES: ProjectChoices = {
  projectsFolder: '',
  tasksFolder: '',
  taskTemplate: '',
  templateMode: 'merged',
  columns: [],
  timelineStart: '',
  timelineEnd: '',
  dateFormat: '',
};

/** What Kasten reads when the two properties are left to it, as its config says. */
export const TIMELINE = { start: 'start', end: 'due' };
const PROJECT_FOLDER_ITSELF = '/';

type Rules = { [Key in keyof ProjectChoices]: (value: unknown) => ProjectChoices[Key] };

const RULES: Rules = {
  projectsFolder: (value) => textOf(value) && folderFrom(value, []),
  tasksFolder: (value) =>
    /^\/+$/.test(textOf(value)) ? PROJECT_FOLDER_ITSELF : textOf(value) && folderFrom(value, []),
  taskTemplate: templateFrom,
  templateMode: modeFrom,
  columns: columnsFrom,
  timelineStart: datePropertyFrom,
  timelineEnd: datePropertyFrom,
  dateFormat: dayFormatFrom,
};

/** The choices with this one made; throws the `RefusedSetting` of the rule it breaks. */
export function withChoice(choices: ProjectChoices, key: keyof ProjectChoices, value: unknown): ProjectChoices {
  const changed = checked(choices, key, value);
  if (hasOneDate(changed)) throw ONE_DATE;
  return changed;
}

export interface ReadChoices {
  choices: ProjectChoices;
  /** Where each value left out was, and the rule it broke. */
  refusals: { place: string; setting: RefusedSetting }[];
}

const KEYS = Object.keys(NO_PROJECT_CHOICES) as (keyof ProjectChoices)[];

/** Those of a file, where one that is refused does not take the others down. */
export function readProjectChoices(saved: Record<string, unknown>): ReadChoices {
  const { refusals, ...read } = readEach(saved);
  // Only once both are read: each could be the name the other has when it is left to Kasten.
  if (!hasOneDate(read.choices)) return { ...read, refusals };
  const { timelineStart, timelineEnd } = NO_PROJECT_CHOICES;
  return {
    choices: { ...read.choices, timelineStart, timelineEnd },
    refusals: [...refusals, { place: 'timelineStart, timelineEnd', setting: ONE_DATE }],
  };
}

function readEach(saved: Record<string, unknown>): ReadChoices {
  const read: ReadChoices = { choices: NO_PROJECT_CHOICES, refusals: [] };
  for (const key of KEYS.filter((known) => saved[known] !== undefined)) {
    const changed = valueOrRefusal(() => checked(read.choices, key, saved[key]));
    if (changed instanceof RefusedSetting) read.refusals.push({ place: key, setting: changed });
    else read.choices = changed;
  }
  return read;
}

const checked = (choices: ProjectChoices, key: keyof ProjectChoices, value: unknown): ProjectChoices => ({
  ...choices,
  [key]: RULES[key](value),
});

const ONE_DATE = new RefusedSetting((messages) => messages.sameDates);

const hasOneDate = ({ timelineStart, timelineEnd }: ProjectChoices) =>
  (timelineStart || TIMELINE.start) === (timelineEnd || TIMELINE.end);

function templateFrom(value: unknown): string {
  const path = textOf(value).normalize('NFC');
  if (path && !vaultSegments(path)) throw new RefusedSetting((messages) => messages.noSuchNote(path));
  return path;
}

function modeFrom(value: unknown): TemplateMode {
  const mode = TEMPLATE_MODES.find((known) => known === value);
  if (!mode) throw new RefusedSetting((messages) => messages.notAChoice);
  return mode;
}

function columnsFrom(value: unknown): string[] {
  if (!Array.isArray(value)) throw new RefusedSetting((messages) => messages.notAList);
  const columns = value.map(textOf).filter(Boolean);
  const twice = columns.find((column, position) => columns.indexOf(column) !== position);
  if (twice !== undefined) throw new RefusedSetting((messages) => messages.columnTwice(twice));
  if (columns.length > MAX_COLUMNS) throw new RefusedSetting((messages) => messages.tooManyColumns(MAX_COLUMNS));
  return columns;
}

/** Those Kasten writes in a task for something else. */
const NOT_DATES = new Set(['status', 'history', 'parent']);

function datePropertyFrom(value: unknown): string {
  const name = textOf(value);
  if (name && !isPropertyName(name)) throw new RefusedSetting((messages) => messages.notAProperty(name));
  if (NOT_DATES.has(name)) throw new RefusedSetting((messages) => messages.notADate(name));
  return name;
}

function dayFormatFrom(value: unknown): string {
  const format = textOf(value);
  if (format && !isDayFormat(format)) throw new RefusedSetting((messages) => messages.notADayFormat(format));
  return format;
}
