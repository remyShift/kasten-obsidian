import type { TextDrawer } from '../pane/note-text';

export const NO_TEXTS: TextDrawer = {
  draw: () => {
    throw new Error('No panel is open here');
  },
  linkedNote: () => null,
  linesOfBoxes: () => Promise.resolve([]),
};
