import { Fragment, useMemo, type ReactNode } from 'react';
import type { AnswerTextProps } from '@/features/archivist/archivist-host';
import { blocksOf, type Block, type ListItem } from './answer-blocks';
import { noteHref } from './links';

type Drawing = Pick<AnswerTextProps, 'resolveNote'> & { strictLineBreaks: boolean };

/**
 * What a model wrote, from notes that may hold anything. Obsidian's own drawing would hand its code to the other plugins,
 * and load its images: here each part becomes an element that can do neither (docs/adr/0019).
 */
export function AnswerText({ markdown, ...drawing }: AnswerTextProps & { strictLineBreaks: boolean }) {
  const blocks = useMemo(() => blocksOf(markdown), [markdown]);
  return (
    <div className="note-prose">
      <Blocks blocks={blocks} drawing={drawing} />
    </div>
  );
}

function Blocks({ blocks, drawing }: { blocks: Block[]; drawing: Drawing }) {
  return blocks.map((block, position) => <OneBlock key={position} block={block} drawing={drawing} />);
}

function OneBlock({ block, drawing }: { block: Block; drawing: Drawing }) {
  switch (block.kind) {
    case 'heading': {
      const Title = `h${block.level}` as 'h1';
      return <Title>{inline(block.text, drawing)}</Title>;
    }
    case 'paragraph':
      return <p>{inline(block.text, drawing)}</p>;
    case 'code':
      return (
        <pre>
          <code>{block.text}</code>
        </pre>
      );
    case 'rule':
      return <hr />;
    case 'quote':
      return (
        <blockquote>
          <Blocks blocks={block.blocks} drawing={drawing} />
        </blockquote>
      );
    case 'list':
      return <List start={block.start} items={block.items} drawing={drawing} />;
    case 'table':
      return <Table header={block.header} rows={block.rows} drawing={drawing} />;
  }
}

function List({ start, items, drawing }: { start: number | null; items: ListItem[]; drawing: Drawing }) {
  const drawn = items.map((item, position) => <Item key={position} item={item} drawing={drawing} />);
  if (start === null) return <ul>{drawn}</ul>;
  return <ol start={start === 1 ? undefined : start}>{drawn}</ol>;
}

/** The first paragraph of an item is its line, without the space around a paragraph. */
function Item({ item: { blocks, isDone }, drawing }: { item: ListItem; drawing: Drawing }) {
  const [first, ...others] = blocks;
  const line = first?.kind === 'paragraph' ? first.text : null;
  return (
    <li className={isDone === null ? undefined : 'task-list-item'}>
      {isDone !== null && <input type="checkbox" checked={isDone} disabled readOnly />}
      {line !== null && inline(line, drawing)}
      <Blocks blocks={line === null ? blocks : others} drawing={drawing} />
    </li>
  );
}

function Table({ header, rows, drawing }: { header: string[]; rows: string[][]; drawing: Drawing }) {
  return (
    <table>
      <thead>
        <tr>
          {header.map((cell, column) => (
            <th key={column}>{inline(cell, drawing)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((cells, row) => (
          <tr key={row}>
            {cells.map((cell, column) => (
              <td key={column}>{inline(cell, drawing)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** No mark reaches further than this: past it, one that is never closed would have the whole text looked through again. */
const REACH = 2000;
const ADDRESS = String.raw`https?:\/\/(?:[^\s<>()]|\([^\s<>()]*\))+`;
const MARKS = new RegExp(
  [
    String.raw`\\(?<escaped>[!-/:-@[-\`{-~])`,
    String.raw`(?<ticks>\`+)(?<code>[^\`](?:[^]{0,${REACH}}?[^\`])??)\k<ticks>(?!\`)`,
    String.raw`!?\[\[(?<note>[^\]\n]{1,${REACH}})\]\]`,
    String.raw`!\[(?<picture>[^\]\n]{0,${REACH}})\]\([^\s()]*(?:\([^\s()]*\)[^\s()]*)*\)`,
    String.raw`\[(?<label>[^\]\n]{1,${REACH}})\]\((?<address>[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+"[^"\n]*")?\)`,
    String.raw`\*\*(?=\S)(?<strong>[^]{1,${REACH}}?)(?<=\S)\*\*`,
    String.raw`(?<![\w])__(?=\S)(?<strongToo>[^]{1,${REACH}}?)(?<=\S)__(?![\w])`,
    String.raw`\*(?=[^\s*])(?<em>[^*]{1,${REACH}}?)(?<=\S)\*(?![\w*])`,
    String.raw`(?<![\w])_(?=[^\s_])(?<emToo>[^_]{1,${REACH}}?)(?<=\S)_(?![\w])`,
    String.raw`~~(?=\S)(?<struck>[^]{1,${REACH}}?)(?<=\S)~~`,
    `<?(?<bare>${ADDRESS})>?`,
  ].join('|'),
  'g',
);

function inline(text: string, drawing: Drawing): ReactNode[] {
  const drawn: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(MARKS)) {
    drawn.push(plain(text.slice(end, match.index), drawing), marked(match, drawing));
    end = match.index + match[0].length;
  }
  drawn.push(plain(text.slice(end), drawing));
  return drawn.map((part, position) => <Fragment key={position}>{part}</Fragment>);
}

function plain(text: string, { strictLineBreaks }: Drawing): ReactNode {
  if (strictLineBreaks || !text.includes('\n')) return text;
  return text.split('\n').map((line, position) => (
    <Fragment key={position}>
      {position > 0 && <br />}
      {line}
    </Fragment>
  ));
}

function marked({ groups = {} }: RegExpExecArray, drawing: Drawing): ReactNode {
  const { escaped, code, note, picture, label, address, struck, bare } = groups;
  const strong = groups.strong ?? groups.strongToo;
  const em = groups.em ?? groups.emToo;
  if (escaped !== undefined) return escaped;
  if (code !== undefined) return <code>{code}</code>;
  if (note !== undefined) return <NoteLink link={note} drawing={drawing} />;
  if (picture !== undefined) return picture;
  if (label !== undefined) return <OutsideLink address={address ?? ''}>{inline(label, drawing)}</OutsideLink>;
  if (strong !== undefined) return <strong>{inline(strong, drawing)}</strong>;
  if (em !== undefined) return <em>{inline(em, drawing)}</em>;
  if (struck !== undefined) return <del>{inline(struck, drawing)}</del>;
  return <BareAddress address={bare ?? ''} />;
}

/** `Note`, `Note#Title` or either with `|` and the text to show. */
function NoteLink({ link, drawing }: { link: string; drawing: Drawing }) {
  const [place = '', shown] = link.replace(String.raw`\|`, '|').split('|');
  const [target = '', heading] = place.split('#').map((part) => part.trim());
  const text = shown?.trim() || [target, heading].filter(Boolean).join(' › ');
  const path = drawing.resolveNote(target);
  return path === null ? <a className="is-unresolved">{text}</a> : <a href={noteHref(path)}>{text}</a>;
}

function OutsideLink({ address, children }: { address: string; children: ReactNode }) {
  if (!/^https?:\/\//i.test(address)) return children;
  return (
    <a href={address} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

/** The point that ends a sentence is not in the address before it. */
function BareAddress({ address }: { address: string }) {
  const [after = ''] = /[.,;:!?'"]*$/.exec(address) ?? [];
  const whole = address.slice(0, address.length - after.length);
  return (
    <>
      <OutsideLink address={whole}>{whole}</OutsideLink>
      {after}
    </>
  );
}
