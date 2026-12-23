/** The parts of a text a model wrote, in the markdown models write. */
export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'rule' }
  | { kind: 'quote'; blocks: Block[] }
  | { kind: 'list'; start: number | null; items: ListItem[] }
  | { kind: 'table'; header: string[]; rows: string[][] };

export interface ListItem {
  blocks: Block[];
  /** Null when it is no task. */
  isDone: boolean | null;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*)$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^(\s*)(?:[-*+]|(\d{1,9})[.)])(?:\s+|$)/;
const TASK = /^\[([ xX])\]\s+/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
/** A quote or a list deeper than this is drawn as a paragraph: no answer is, but a text can be made to be. */
const DEEPEST = 12;

/** What one kind of block takes of the lines, from the first one; null when they start with something else. */
type Reader = (lines: string[], depth: number) => { block: Block; taken: number } | null;

export function blocksOf(text: string): Block[] {
  return blocksIn(text.split('\n'), 0);
}

function blocksIn(lines: string[], depth: number): Block[] {
  const blocks: Block[] = [];
  let at = 0;
  while (at < lines.length) {
    if (isBlank(lines[at])) {
      at += 1;
      continue;
    }
    const { block, taken } = nextBlock(lines.slice(at), depth);
    blocks.push(block);
    at += taken;
  }
  return blocks;
}

function nextBlock(lines: string[], depth: number) {
  const readers = depth < DEEPEST ? [...FLAT, readQuote, readList] : FLAT;
  for (const read of readers) {
    const found = read(lines, depth);
    if (found) return found;
  }
  return paragraph(lines);
}

const isBlank = (line: string | undefined) => !line?.trim();
const linesUntil = (lines: string[], isEnd: (line: string, position: number) => boolean) => {
  const end = lines.findIndex((line, position) => position > 0 && isEnd(line, position));
  return end === -1 ? lines : lines.slice(0, end);
};

const readCode: Reader = ([first = '', ...rest]) => {
  const fence = FENCE.exec(first)?.[1];
  if (!fence) return null;
  const closing = rest.findIndex((line) => line.trim().startsWith(fence) && !line.trim().slice(fence.length).trim());
  const code = closing === -1 ? rest : rest.slice(0, closing);
  return { block: { kind: 'code', text: code.join('\n') }, taken: 1 + code.length + (closing === -1 ? 0 : 1) };
};

const readHeading: Reader = ([first = '']) => {
  const [, marks, text = ''] = HEADING.exec(first) ?? [];
  return marks ? { block: { kind: 'heading', level: marks.length, text: withoutClosing(text) }, taken: 1 } : null;
};
const withoutClosing = (title: string) =>
  title
    .trimEnd()
    .replace(/(^|\s)#+$/, '')
    .trimEnd();

const readRule: Reader = ([first = '']) => (RULE.test(first) ? { block: { kind: 'rule' }, taken: 1 } : null);

const readTable: Reader = (lines) => {
  if (!startsTable(lines[0], lines[1])) return null;
  const [first = '', , ...under] = lines;
  const end = under.findIndex((line) => !line.includes('|'));
  const table = end === -1 ? under : under.slice(0, end);
  const header = cellsOf(first);
  const rows = table.map((line) => {
    const cells = cellsOf(line);
    return header.map((_, column) => cells[column] ?? '');
  });
  return { block: { kind: 'table', header, rows }, taken: lines.length - under.length + table.length };
};
const startsTable = (first = '', second = '') => first.includes('|') && second.includes('|') && TABLE_RULE.test(second);
const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replaceAll(String.raw`\|`, '|').trim());

const FLAT: Reader[] = [readCode, readHeading, readRule, readTable];

const readQuote: Reader = (lines, depth) => {
  if (!QUOTE.test(lines[0] ?? '')) return null;
  const quoted = linesUntil(lines, (line) => !QUOTE.test(line));
  const inside = quoted.map((line) => line.replace(QUOTE, ''));
  return { block: { kind: 'quote', blocks: blocksIn(inside, depth + 1) }, taken: quoted.length };
};

const readList: Reader = (lines, depth) => {
  const [marker, , number] = ITEM.exec(lines[0] ?? '') ?? [];
  if (marker === undefined) return null;
  const items: ListItem[] = [];
  let taken = 0;
  while (isItemOf(lines[taken], number === undefined ? 'bullets' : 'numbers')) {
    const item = itemLines(lines.slice(taken));
    items.push(itemFrom(item, depth));
    taken += item.length;
  }
  return { block: { kind: 'list', start: number === undefined ? null : Number(number), items }, taken };
};

/** A numbered list ends where bullets start, and the other way round. */
const isItemOf = (line: string | undefined, list: 'bullets' | 'numbers') => {
  const item = ITEM.exec(line ?? '');
  return item !== null && (item[2] === undefined ? 'bullets' : 'numbers') === list && !RULE.test(line ?? '');
};

/** The line of the marker, and those under it that are set further in, with the blank ones between. */
function itemLines(lines: string[]): string[] {
  const own = indentOf(lines[0] ?? '');
  const isOutside = (line: string) => !isBlank(line) && indentOf(line) <= own;
  return linesUntil(lines, isOutside);
}
const indentOf = (line: string) => line.length - line.trimStart().length;

function itemFrom([first = '', ...rest]: string[], depth: number): ListItem {
  const marker = ITEM.exec(first)?.[0] ?? '';
  const text = first.slice(marker.length);
  const task = TASK.exec(text);
  const under = rest.map((line) => line.slice(Math.min(indentOf(line), marker.length)));
  return {
    blocks: blocksIn([task ? text.slice(task[0].length) : text, ...under], depth + 1),
    isDone: task ? task[1] !== ' ' : null,
  };
}

function paragraph(lines: string[]) {
  const startsAnother = (line: string, position: number) =>
    STARTS_ANOTHER.some((start) => start.test(line)) || startsTable(line, lines[position + 1]);
  const text = linesUntil(lines, (line, position) => isBlank(line) || startsAnother(line, position));
  return { block: { kind: 'paragraph' as const, text: text.join('\n').trim() }, taken: text.length };
}
const STARTS_ANOTHER = [FENCE, HEADING, RULE, QUOTE, ITEM];
