import { Component, finishRenderMath, getLinkpath, MarkdownRenderer, type App } from 'obsidian';
import type { TextDrawer } from '../pane/note-text';
import { noteAt } from './vault-files';

/** Where Obsidian keeps the rules of the formulas it has drawn. It is not in its public API (docs/adr/0013). */
const MATH_STYLES = '#MJX-CHTML-styles';

/** The text of a note as Obsidian draws it, for the panel of a project. */
export function textDrawer(app: App): TextDrawer {
  /** As Obsidian spells it: it looks a link up from the folder of the note that holds it. */
  const spelled = (path: string) => noteAt(app.vault, path)?.path ?? path;
  return {
    draw: ({ path, markdown }) => {
      const component = new Component();
      component.load();
      const element = createDiv();
      const drawn = MarkdownRenderer.render(app, markdown, element, spelled(path), component);
      return { element, mathCss: () => drawn.then(() => mathCssOf(app, element)), close: () => component.unload() };
    },
    linkedNote: (link, from) => {
      const note = app.metadataCache.getFirstLinkpathDest(getLinkpath(link), spelled(from));
      return note?.path.normalize('NFC') ?? null;
    },
  };
}

/** Obsidian adds a rule the first time a formula needs it: all of them are read again after each text. */
async function mathCssOf(app: App, element: HTMLElement): Promise<string> {
  if (!element.querySelector('mjx-container')) return '';
  await finishRenderMath();
  const styles = app.workspace.containerEl.ownerDocument.querySelector<HTMLStyleElement>(MATH_STYLES);
  return [...(styles?.sheet?.cssRules ?? [])].map(({ cssText }) => cssText).join('\n');
}
