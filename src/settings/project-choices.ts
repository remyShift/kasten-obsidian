import { isPropertyName } from '@/features/projects/property-types';
import { TEMPLATE_MODES, type TemplateMode } from '@/settings/config-values';
import { isDayFormat } from '@/shared/dates';
import { MAX_COLUMNS } from '@/shared/limits';
import { readChoices, type ReadChoices, type Rules } from './saved-values';
import { folderFrom, RefusedSetting, templateFrom, textOf } from './setting-rules';

export interface ProjectChoices {
  projectsFolder: string;
  tasksFolder: string;
  taskTemplate: string;
  templateMode: TemplateMode;
  columns: string[];
  timelineStart: string;
  timelineEnd: string;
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

export const TIMELINE = { start: 'start', end: 'due' };
const PROJECT_FOLDER_ITSELF = '/';

const RULES: Rules<ProjectChoices> = {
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

export function withChoice(choices: ProjectChoices, key: keyof ProjectChoices, value: unknown): ProjectChoices {
  const changed = { ...choices, [key]: RULES[key](value) };
  if (hasOneDate(changed)) throw ONE_DATE;
  return changed;
}

export function readProjectChoices(saved: Record<string, unknown>): ReadChoices<ProjectChoices> {
  const read = readChoices(RULES, NO_PROJECT_CHOICES, saved);
  if (!hasOneDate(read.choices)) return read;
  const { timelineStart, timelineEnd } = NO_PROJECT_CHOICES;
  return {
    choices: { ...read.choices, timelineStart, timelineEnd },
    refusals: [...read.refusals, { place: 'timelineStart, timelineEnd', setting: ONE_DATE }],
  };
}

const ONE_DATE = new RefusedSetting((messages) => messages.sameDates);

const hasOneDate = ({ timelineStart, timelineEnd }: ProjectChoices) =>
  (timelineStart || TIMELINE.start) === (timelineEnd || TIMELINE.end);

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
