import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Language } from '@/shared/i18n/language';
import { pageHref } from './links';
import { withoutPanel, type Page } from './pages';
import { Pane, type PaneProps } from './Pane';

export interface MountedPane {
  /** Nothing is drawn before the first page: Obsidian opens the view, then says where the tab was. */
  show: (page: Page) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  /** Everything on screen is written again, where it was. */
  speak: (language: Language) => void;
  /** Obsidian moved the tab to another window, as it does without telling what is drawn in it. */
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
  let shown: Page | null = null;
  let { language } = props;
  let moves = 0;
  let visits = 0;
  const draw = () => {
    if (!shown) return;
    root.render(
      <>
        <style>{css}</style>
        <Scroller page={shown}>
          <Pane {...props} language={language} page={shown} moves={moves} visits={visits} />
        </Scroller>
      </>,
    );
  };
  return {
    show: (page) => {
      shown = page;
      visits += 1;
      draw();
    },
    speak: (next) => {
      language = next;
      draw();
    },
    moved: () => {
      moves += 1;
      draw();
    },
    setTheme: (theme) => host.setAttribute('data-theme', theme),
    unmount: () => root.unmount(),
  };
}

/** What scrolls is the pane's and not its page's: another page starts at its top, as on the site. */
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
