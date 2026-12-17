import { useEffect, useRef, useState } from 'react';
import { forReading, type TextDrawer } from './note-text';

interface NoteTextProps {
  path: string;
  markdown: string;
  texts: TextDrawer;
}

/** A note's text, drawn by Obsidian in the style of Kasten's notes. It is drawn again only when it changed. */
export function NoteText({ path, markdown, texts }: NoteTextProps) {
  const place = useRef<HTMLDivElement>(null);
  /** Null until it is known: the formulas are hidden meanwhile, since a fraction without its rules reads as two numbers. */
  const [mathCss, setMathCss] = useState<string | null>(null);
  useEffect(() => {
    const { element, mathCss: rules, close } = texts.draw({ path, markdown });
    const makeReady = () => forReading(element, (link) => texts.linkedNote(link, path));
    const late = new MutationObserver(makeReady);
    makeReady();
    late.observe(element, { childList: true, subtree: true });
    element.classList.add('note-prose');
    place.current?.replaceChildren(element);
    let isClosed = false;
    void rules.then((css) => {
      if (!isClosed) setMathCss(css);
    });
    return () => {
      isClosed = true;
      late.disconnect();
      close();
    };
  }, [path, markdown, texts]);
  return (
    <>
      {mathCss && <style>{mathCss}</style>}
      <div ref={place} data-formulas={mathCss === null ? 'awaited' : undefined} />
    </>
  );
}
