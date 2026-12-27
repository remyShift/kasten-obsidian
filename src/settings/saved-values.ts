import { RefusedSetting, valueOrRefusal } from './setting-rules';

export interface Refusal {
  place: string;
  setting: RefusedSetting;
}

export function readList<Entry>(
  place: string,
  list: unknown,
  entryFrom: (entry: unknown, kept: Entry[]) => Entry,
): { kept: Entry[]; refusals: Refusal[] } {
  if (list === undefined) return { kept: [], refusals: [] };
  if (!Array.isArray(list)) return { kept: [], refusals: [{ place, setting: NOT_A_LIST }] };
  const kept: Entry[] = [];
  const refusals: Refusal[] = [];
  list.forEach((entry: unknown, position) => {
    const read = valueOrRefusal(() => entryFrom(entry, kept));
    if (read instanceof RefusedSetting) refusals.push({ place: `${place}, ${position + 1}`, setting: read });
    else kept.push(read);
  });
  return { kept, refusals };
}

const NOT_A_LIST = new RefusedSetting((messages) => messages.notAList);

export type Rules<Choices> = { [Key in keyof Choices]: (value: unknown) => Choices[Key] };

export interface ReadChoices<Choices> {
  choices: Choices;
  refusals: Refusal[];
}

export function readChoices<Choices extends object>(
  rules: Rules<Choices>,
  none: Choices,
  saved: Record<string, unknown>,
): ReadChoices<Choices> {
  const read: ReadChoices<Choices> = { choices: none, refusals: [] };
  const keys = Object.keys(none) as (keyof Choices & string)[];
  for (const key of keys.filter((known) => saved[known] !== undefined)) {
    const value = valueOrRefusal(() => rules[key](saved[key]));
    if (value instanceof RefusedSetting) read.refusals.push({ place: key, setting: value });
    else read.choices = { ...read.choices, [key]: value };
  }
  return read;
}
