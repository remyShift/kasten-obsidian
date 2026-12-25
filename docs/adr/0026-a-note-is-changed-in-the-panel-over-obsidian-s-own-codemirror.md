# A note is changed in the panel, over Obsidian's own CodeMirror

The panel showed the text of a note and sent the user to the note to change it (0013). The owner now wants to change it there, as on the site: tick its checkboxes, and edit its text with the colours of its markdown. The weight that ruled it out was measured again. Obsidian gives its plugins the CodeMirror its own editor runs on, so `main.js` only brings the markdown language: about 46 KB.

**The editor is the site's** (Kasten's ADR 0052): `PanelTextEditor` around `MarkdownEditor`. The text is saved with the properties, in one write, against the text it was started from. Changed elsewhere meanwhile, nothing is written, and the panel offers to take the new one or to copy one's own. The build leaves `@codemirror/*` and `@lezer/common`, `highlight` and `lr` to Obsidian. The markdown language asks for those of HTML, CSS and JavaScript, to colour the tags of a note: 139 KB, which the build replaces with a stand-in (`markdownAlone`, in `scripts/bundle.ts`). A tag is then plain text. 0003 rejects a stand-in for zod, which would break unseen: this one does nothing where the real one colours, and only what the editor turns on calls it. Kasten's completes nothing.

**The editor has a shadow root of its own**, in the pane's, made again when the tab goes to another window (`OwnRoot`). A root keeps the selection and the shared stylesheet of the window where they were first asked for. In the pane's root, moving a tab while typing broke the page, or sent the letters anywhere in the text.

**A checkbox is found by its place.** `MarkdownRenderer` does not say which line a box comes from, but it draws them in the order of `MetadataCache`'s list items, embedded notes left out. The box clicked is the one of the same rank (`src/projects/tick-box.ts`). It is written only if the text is the one drawn, if there are as many boxes in the list as on screen, and if each line of the list holds one: these are then all the boxes of the text, in order. Otherwise nothing is ticked, and the panel says so. One character changes, by Kasten's own rule (`authoring/checkboxes.ts`).

- Boxes clicked one after the other wait for one another, each from the text the last one wrote.
- Obsidian knows nothing of a note for a moment after it was written: the list is waited for, two seconds at most.
- A box with another mark, such as `[/]`, those of an embedded note, and those another plugin draws in a block of code, such as a query of Dataview, cannot be ticked.

## Considered Options

- **Obsidian's own editor in the panel:** not possible. Its public API opens a note in a tab, and gives no editor to put elsewhere.
- **CodeMirror in the bundle:** rejected. It weighs 313 KB more, for what Obsidian has loaded already.
- **The languages of HTML, CSS and JavaScript too:** rejected, for their weight.
- **Asking the text for the line of a box, by looking for its words:** rejected. Two tasks can say the same.
- **A tick through `MarkdownView`:** rejected. It takes the note open in a tab.

## Consequences

- An update of Obsidian brings its own CodeMirror: `e2e/panel-text.spec.ts` types, saves, and moves a tab while typing.
- That order of the boxes is not in the public API. If it changes, the checks above refuse the tick, or the specs fail.
- `main.js` goes from 724 to 777 KB. The limit goes from 730 to 790.
