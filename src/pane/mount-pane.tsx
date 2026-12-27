import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Language } from '@/shared/i18n/language';
import { pageHref } from './links';
import { withoutPanel, type Page } from './pages';
import type { CardDialog } from './NewCard';
import { Pane, type PaneProps, type ShownPaneProps } from './Pane';

export interface MountedPane {
  show: (page: Page) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  speak: (language: Language) => void;
  writeCard: () => void;
  moved: () => void;
  unmount: () => void;
}

/**
 * Draws the pane in a shadow root of `host`: neither Obsidian's theme nor Kasten's stylesheet reaches the other
 * (docs/adr/0004). The stylesheet is a `<style>`, since an adopted one is lost when Obsidian moves the tab to a window
 * of its own, which has its own document.
 */
export function mountPane(host: HTMLElement, { css, ...props }: PaneProps & { css: string }): MountedPane {
  const root = createRoot(host.attachShadow({ mode: 'open' }));
  let page: Page | null = null;
  let state = { language: props.language, moves: 0, visits: 0, isWritingCard: false };
  const writeCard = () => change({ isWritingCard: true });
  const cardDialog = { open: writeCard, close: () => change({ isWritingCard: false }) };
  const change = (changed: Partial<typeof state>) => {
    state = { ...state, ...changed };
    if (page) root.render(<Drawn {...props} {...state} {...{ css, page, cardDialog }} />);
  };
  return {
    show: (next) => {
      page = next;
      change({ visits: state.visits + 1 });
    },
    speak: (language) => change({ language }),
    writeCard,
    moved: () => change({ moves: state.moves + 1 }),
    setTheme: (theme) => host.setAttribute('data-theme', theme),
    unmount: () => root.unmount(),
  };
}

interface DrawnProps extends Omit<ShownPaneProps, 'cardDialog'> {
  css: string;
  isWritingCard: boolean;
  cardDialog: Omit<CardDialog, 'isOpen'>;
}

function Drawn({ css, isWritingCard, cardDialog, ...props }: DrawnProps) {
  return (
    <>
      <style>{css}</style>
      <Scroller page={props.page}>
        <Pane {...props} cardDialog={{ ...cardDialog, isOpen: isWritingCard }} />
      </Scroller>
    </>
  );
}

function Scroller({ page, children }: { page: Page; children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const place = pageHref(withoutPanel(page));
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [place]);
  return (
    <div ref={scroller} className="kasten-scroll">
      <div className="kasten-page">{children}</div>
    </div>
  );
}
