import { NotACheckboxError, tickLine, untickLine } from '@/authoring/checkboxes';
import { bodyOf } from '@/authoring/properties';
import { NoteNotFoundError } from '@/authoring/vault-access';
import { answered, type ProjectsVault } from './answer';

export interface BoxTick {
  path: string;
  markdown: string;
  drawn: number;
  position: number;
  checked: boolean;
}

export type TickRefusal = 'changed' | 'gone' | 'failed';
export type TickOutcome = { ok: true; markdown: string } | { ok: false; refused: TickRefusal };

class TextMovedOnError extends Error {}

const REFUSALS = [
  [TextMovedOnError, 'changed'],
  [NotACheckboxError, 'changed'],
  [NoteNotFoundError, 'gone'],
] as const;

/**
 * Obsidian draws them in the order it lists them, so the one clicked is found by its position, once the text and the
 * list are known to be those of what was drawn.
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

function areIn(raw: string, boxes: number[]): boolean {
  const lines = raw.split('\n');
  return boxes.every((line) => CHECKBOX.test(lines[line] ?? ''));
}

const CHECKBOX = /^(?:[ \t]*>)*[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[.\]/;

const linesBefore = (raw: string, body: string) => raw.slice(0, raw.length - body.length).split('\n').length - 1;
