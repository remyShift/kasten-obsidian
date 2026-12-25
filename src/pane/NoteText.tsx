import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { BoxTick, TickRefusal } from '../projects/tick-box';
import { boxesIn, forReading, type TextDrawer } from './note-text';
import { usePanelTab } from './panel-tab';

interface NoteTextProps {
  path: string;
  markdown: string;
  texts: TextDrawer;
}

/**
 * A note's text, drawn by Obsidian in the style of Kasten's notes. It is drawn again only when it changed. Its
 * checkboxes are ticked in the note.
 */
export function NoteText({ path, markdown, texts }: NoteTextProps) {
  const place = useRef<HTMLDivElement>(null);
  const { tickOf, refused } = useBoxes({ path, markdown });
  const mathCss = useDrawnText(place, { path, markdown, texts }, tickOf);
  return (
    <>
      {refused && (
        <p role="alert" className="mb-2 border-2 border-stamp bg-card px-3.5 py-2 text-14 text-ink">
          {refused}
        </p>
      )}
      {mathCss && <style>{mathCss}</style>}
      <div ref={place} data-formulas={mathCss === null ? 'awaited' : undefined} />
    </>
  );
}

type TickOf = (text: Element, box: HTMLInputElement) => void;

/** Puts the text in its place. Gives the rules its formulas need, null until they are known. */
function useDrawnText(
  place: React.RefObject<HTMLDivElement | null>,
  { path, markdown, texts }: NoteTextProps,
  onTick: TickOf,
) {
  /** The formulas are hidden meanwhile, since a fraction without its rules reads as two numbers. */
  const [mathCss, setMathCss] = useState<string | null>(null);
  const ticked = useEffectEvent(onTick);
  useEffect(() => {
    const { element, mathCss: readMathCss, close } = texts.draw({ path, markdown });
    let isClosed = false;
    const makeReady = () => {
      forReading(element, { path, linkedNote: texts.linkedNote });
      // No rule yet, and perhaps a first formula: hidden until its rules are read.
      setMathCss((known) => known || null);
      void readMathCss().then((css) => {
        if (!isClosed) setMathCss(css);
      });
    };
    const late = new MutationObserver(makeReady);
    makeReady();
    late.observe(element, { childList: true, subtree: true });
    element.classList.add('note-prose');
    element.addEventListener('change', ({ target }) => {
      const box = boxesIn(element).find((one) => one === target);
      if (box) ticked(element, box);
    });
    if (place.current) replaceText(place.current, element);
    return () => {
      isClosed = true;
      late.disconnect();
      close();
    };
  }, [place, path, markdown, texts]);
  return mathCss;
}

/** A box ticked from the keyboard keeps the focus in the text drawn again. */
function replaceText(place: HTMLElement, element: HTMLElement): void {
  const { activeElement } = place.getRootNode() as Document | ShadowRoot;
  const focused = boxesIn(place).findIndex((box) => box === activeElement);
  place.replaceChildren(element);
  boxesIn(element)[focused]?.focus();
}

/**
 * The ticks wait for one another. One that wrote nothing takes the box back to what the note has, and says why.
 */
function useBoxes({ path, markdown }: Pick<BoxTick, 'path' | 'markdown'>) {
  const { tick, notTicked } = usePanelTab();
  const [refusal, setRefusal] = useState<TickRefusal | null>(null);
  const last = useRef(Promise.resolve());
  const written = useRef(new OwnTexts());
  const send = async (drawn: Element, box: HTMLInputElement) => {
    const boxes = boxesIn(drawn);
    const position = boxes.indexOf(box);
    const { checked } = box;
    await last.current;
    const tickIn = (text: string) => tick({ path, markdown: text, drawn: boxes.length, position, checked });
    const latest = written.current.latestFrom(markdown);
    let outcome = await tickIn(latest);
    // The note can have gone back, elsewhere, to the text on screen, which a tick had changed.
    if (!outcome.ok && outcome.refused === 'changed' && latest !== markdown) outcome = await tickIn(markdown);
    if (outcome.ok) written.current.add(outcome.markdown);
    else {
      written.current = new OwnTexts();
      const [ticked] = boxes.slice(position);
      if (ticked) ticked.checked = !checked;
    }
    setRefusal(outcome.ok ? null : outcome.refused);
  };
  return {
    tickOf: (drawn: Element, box: HTMLInputElement) => {
      last.current = send(drawn, box);
    },
    refused: refusal && notTicked[refusal],
  };
}

/** The texts the ticks wrote. The one on screen can be a former one of them, until it is drawn again. */
class OwnTexts {
  readonly #texts: string[] = [];

  add(text: string): void {
    this.#texts.push(text);
  }

  latestFrom(drawn: string): string {
    if (this.#texts.length === 0) this.#texts.push(drawn);
    if (!this.#texts.includes(drawn)) this.#texts.splice(0, Infinity, drawn);
    return this.#texts.at(-1) ?? drawn;
  }
}
