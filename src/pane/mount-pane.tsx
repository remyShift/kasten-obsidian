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
  const root = createRoot(host.attachShadow({ mode: 'open' }));
  root.render(
    <>
      <style>{css}</style>
      <div className="kasten-scroll">
        <div className="kasten-page">
          <Pane {...props} />
        </div>
      </div>
    </>,
  );
  return {
    setTheme: (theme) => host.setAttribute('data-theme', theme),
    unmount: () => root.unmount(),
  };
}
