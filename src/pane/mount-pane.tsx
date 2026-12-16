import { createRoot } from 'react-dom/client';
import { Pane, type PaneProps } from './Pane';

export interface MountedPane {
  setTheme: (theme: 'light' | 'dark') => void;
  unmount: () => void;
}

/**
 * Draws the pane in a shadow root of `host`: neither Obsidian's theme nor Kasten's stylesheet reaches the other
 * (docs/adr/0004). The stylesheet is a `<style>`, since an adopted one is lost when Obsidian moves the tab to a window
 * of its own, which has its own document.
 */
export function mountPane(host: HTMLElement, { css, ...props }: PaneProps & { css: string }): MountedPane {
  const shadow = host.attachShadow({ mode: 'open' });
  const { ownerDocument } = host;
  const style = ownerDocument.createElement('style');
  style.textContent = css;
  const scroll = ownerDocument.createElement('div');
  scroll.className = 'kasten-scroll';
  const page = ownerDocument.createElement('div');
  page.className = 'kasten-page';
  scroll.append(page);
  shadow.append(style, scroll);

  const root = createRoot(page);
  root.render(<Pane {...props} />);
  return {
    setTheme: (theme) => host.setAttribute('data-theme', theme),
    unmount: () => root.unmount(),
  };
}
