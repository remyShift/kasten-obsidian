import type { TextDrawer } from '../pane/note-text';

/** For a test that opens no panel: there is no Obsidian to draw a note's text. */
export const NO_TEXTS: TextDrawer = {
  draw: () => {
    throw new Error('No panel is open here');
  },
  linkedNote: () => null,
  linesOfBoxes: () => Promise.resolve([]),
};
