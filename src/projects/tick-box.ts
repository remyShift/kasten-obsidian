import { NotACheckboxError, tickLine, untickLine } from '@/authoring/checkboxes';
import { bodyOf } from '@/authoring/properties';
import { NoteNotFoundError } from '@/authoring/vault-access';
import { answered, type ProjectsVault } from './answer';

/** A click on one of the checkboxes of a text drawn in the panel. */
export interface BoxTick {
  path: string;
  /** The text that was drawn, without the properties. */
  markdown: string;
  /** How many checkboxes were drawn, and which of them it is, from 0. */
  drawn: number;
  position: number;
  checked: boolean;
}

export type TickRefusal = 'changed' | 'gone' | 'failed';
/** With the text as it is once written, for the next box: the one drawn may still be the former. */
export type TickOutcome = { ok: true; markdown: string } | { ok: false; refused: TickRefusal };

/** The note is no longer the one that was drawn, or Obsidian has not read it again yet. */
class TextMovedOnError extends Error {}

const REFUSALS = [
  [TextMovedOnError, 'changed'],
  [NotACheckboxError, 'changed'],
  [NoteNotFoundError, 'gone'],
] as const;

/**
 * Ticks a checkbox in its note: one character changes. Obsidian draws them in the order it lists them, so the one
 * clicked is found by its position, once the text and the list are known to be those of what was drawn.
 */
export async function tickBoxIn(
  projects: ProjectsVault,
  linesOfBoxes: (path: string) => Promise<number[]>,
  tick: BoxTick,
): Promise<TickOutcome> {
  const lines = await linesOfBoxes(tick.path);
  let markdown = tick.markdown;
  const change = (raw: string) => {
    const changed = ticked(raw, lines, tick);
    markdown = bodyOf(changed);
    return changed;
  };
  const outcome = await answered(projects, ({ vault }) => vault.changeNote(tick.path, change), REFUSALS);
  return outcome.ok ? { ok: true, markdown } : outcome;
}

function ticked(raw: string, boxes: number[], { markdown, drawn, position, checked }: BoxTick): string {
  const body = bodyOf(raw);
  const line = boxes[position];
  if (body !== markdown || boxes.length !== drawn || line === undefined || !areIn(raw, boxes))
    throw new TextMovedOnError();
  const lineInBody = line - linesBefore(raw, body) + 1;
  return checked ? tickLine(raw, lineInBody) : untickLine(raw, lineInBody);
}

/**
 * Whether each is still on its line, whatever its mark: Obsidian lists them again a moment after a note is written. There
 * are as many as were drawn, so these lines are then those of all the boxes of the text.
 */
function areIn(raw: string, boxes: number[]): boolean {
  const lines = raw.split('\n');
  return boxes.every((line) => CHECKBOX.test(lines[line] ?? ''));
}

/** Quote markers, a list marker, then the box. */
const CHECKBOX = /^(?:[ \t]*>)*[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[.\]/;

const linesBefore = (raw: string, body: string) => raw.slice(0, raw.length - body.length).split('\n').length - 1;
