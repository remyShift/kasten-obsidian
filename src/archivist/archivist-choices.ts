import { isAbsolute } from 'node:path';
import type { ArchivistSettings, VaultSettings } from '@/settings/settings';
import type { ArchivistMode } from '@/settings/user-config';
import { isRecord, RefusedSetting, textOf, valueOrRefusal } from '../settings/setting-rules';
import type { Device } from './device';

/** What the user chose for the archivist, as typed: each is a field of the settings. Empty, nothing is started or sent. */
export interface ArchivistChoices {
  /** The mode a question starts in. */
  defaultMode: ArchivistMode;
  /** Added to every question to a model. */
  instructions: string;
  localUrl: string;
  localModel: string;
  /** A JSON object: more fields for each request to the local model. */
  localOptions: string;
  claudeCommand: string;
  claudeModel: string;
  searchCommand: string;
  /** One per line. */
  searchArguments: string;
  searchTool: string;
  /** What the tool calls the text looked for, and how many notes are wanted. */
  queryArgument: string;
  limitArgument: string;
}

export const NO_ARCHIVIST_CHOICES: ArchivistChoices = {
  ...{ defaultMode: 'search', instructions: '' },
  ...{ localUrl: '', localModel: '', localOptions: '' },
  ...{ claudeCommand: '', claudeModel: '' },
  ...{ searchCommand: '', searchArguments: '', searchTool: '', queryArgument: '', limitArgument: '' },
};

/** What Kasten's config takes for a field left empty. */
export const ARCHIVIST_DEFAULTS = { claudeModel: 'sonnet', queryArgument: 'query', limitArgument: 'limit' };

export const isArchivistChoice = (key: string): key is keyof ArchivistChoices =>
  Object.hasOwn(NO_ARCHIVIST_CHOICES, key);

/** The choices with this one made; throws the `RefusedSetting` of the rule it breaks. */
export function withArchivistChoice<Key extends keyof ArchivistChoices>(
  choices: ArchivistChoices,
  key: Key,
  value: unknown,
): ArchivistChoices {
  return { ...choices, [key]: RULES[key](value) };
}

type Rules = { [Key in keyof ArchivistChoices]: (value: unknown) => ArchivistChoices[Key] };

const RULES: Rules = {
  defaultMode: modeFrom,
  instructions: textOf,
  localUrl: addressFrom,
  localModel: textOf,
  localOptions: (value) => (textOf(value) && optionsIn(textOf(value)) ? textOf(value) : ''),
  claudeCommand: programFrom,
  claudeModel: textOf,
  searchCommand: programFrom,
  searchArguments: textOf,
  searchTool: textOf,
  queryArgument: textOf,
  limitArgument: textOf,
};

const MODES: readonly ArchivistMode[] = ['search', 'local', 'claude'];

function modeFrom(value: unknown): ArchivistMode {
  const mode = MODES.find((known) => known === value);
  if (!mode) throw new RefusedSetting((messages) => messages.notAChoice);
  return mode;
}

function addressFrom(value: unknown): string {
  const address = textOf(value);
  if (address && !/^https?:$/.test(URL.parse(address)?.protocol ?? ''))
    throw new RefusedSetting((messages) => messages.notAnAddress);
  return address;
}

/** By its whole path: an app that was not opened from a terminal does not know where the others are. */
function programFrom(value: unknown): string {
  const program = textOf(value);
  if (program && !isAbsolute(program)) throw new RefusedSetting((messages) => messages.notAFullPath);
  return program;
}

function optionsIn(text: string): Record<string, unknown> {
  const options = parsed(text);
  if (!isRecord(options) || Array.isArray(options)) throw new RefusedSetting((messages) => messages.notAnObject);
  return options;
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The choices as Kasten's settings have them. */
export function archivistSettings(choices: ArchivistChoices): Pick<VaultSettings, 'archivist' | 'semanticSearch'> {
  const { instructions, localUrl, localModel, localOptions, claudeCommand, claudeModel } = choices;
  const models: Pick<ArchivistSettings, 'local' | 'claude'> = {
    local: localUrl ? { url: localUrl, model: localModel, options: localOptions ? optionsIn(localOptions) : {} } : null,
    claude: claudeCommand ? { model: claudeModel || ARCHIVIST_DEFAULTS.claudeModel, command: claudeCommand } : null,
  };
  const { defaultMode } = choices;
  const isSetUp = defaultMode === 'search' || models[defaultMode] !== null;
  return {
    archivist: { ...models, instructions, defaultMode: isSetUp ? defaultMode : 'search' },
    semanticSearch: semanticSearchOf(choices),
  };
}

function semanticSearchOf(choices: ArchivistChoices): VaultSettings['semanticSearch'] {
  const { searchCommand, searchArguments, searchTool, queryArgument, limitArgument } = choices;
  if (!searchCommand || !searchTool) return null;
  return {
    command: searchCommand,
    args: searchArguments.split('\n').map(textOf).filter(Boolean),
    tool: searchTool,
    queryArgument: queryArgument || ARCHIVIST_DEFAULTS.queryArgument,
    limitArgument: limitArgument || ARCHIVIST_DEFAULTS.limitArgument,
  };
}

const KEY = 'kasten-archivist';

/** The choices in force, kept on this computer. */
export class ArchivistChoicesStore {
  readonly #device: Device;
  readonly #listeners = new Set<() => void>();
  #choices: ArchivistChoices;

  constructor(device: Device) {
    this.#device = device;
    this.#choices = choicesIn(device.load(KEY));
  }

  get choices(): ArchivistChoices {
    return this.#choices;
  }

  /** Only checked choices get in. */
  change(choices: ArchivistChoices): void {
    this.#choices = choices;
    this.#device.save(KEY, choices);
    for (const listener of this.#listeners) listener();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}

/** A value that breaks a rule is left out, and does not take the others down. */
function choicesIn(saved: unknown): ArchivistChoices {
  let choices = NO_ARCHIVIST_CHOICES;
  for (const [key, value] of Object.entries(isRecord(saved) ? saved : {}).filter(([name]) => isArchivistChoice(name))) {
    const changed = valueOrRefusal(() => withArchivistChoice(choices, key as keyof ArchivistChoices, value));
    if (!(changed instanceof RefusedSetting)) choices = changed;
  }
  return choices;
}
