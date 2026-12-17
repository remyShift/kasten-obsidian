# One tab goes from page to page

Kasten's pages, the desk, the projects and each project, are drawn in one kind of tab. The page is the tab's state, in Obsidian's sense: `getState` gives it, `setState` takes it. Obsidian then does the rest. It keeps the page in the tab's history, so Back and Forward go from page to page and to the notes opened between them, and it saves it with the workspace, so a tab opens again where it was, in a window of its own too. `setState` tells Obsidian to add to the history only when the page changes: the same one twice adds nothing.

Above every page are the site's plate and tabs, taken from Kasten as they are. They leave out what Obsidian already has: the search, the new note, the theme, the language and the settings. The arrangement was approved by the owner on captures.

A click on a link goes to its page in the same tab. With Cmd or Ctrl held down, or the middle button, it opens a new one, as a note does. The pages draw plain links whose address is never followed (`src/pane/links.ts`): it holds a note's path, or a page after `#/`, which starts no note's address since their slashes are encoded.

"Open the desk", behind the ribbon's icon, and "Open the projects" take the tab already on that page, else the first Kasten tab there is, where Back returns to the page it left. They open a tab only when there is none.

Obsidian opens a view before it says what its state is. The pane waits for it and draws nothing meanwhile: a tab left on the projects would otherwise show the desk for an instant.

## Considered Options

- **A kind of tab per page:** rejected. Going from the desk to the projects would replace one view with another, with the index read again by each, and a tab open since 0.1.3 would be the desk's only.
- **The page kept by the pane, with its own Back button:** rejected. Obsidian's would leave Kasten altogether, and the page would be lost at each start.
- **The ribbon's icon bringing forward the tab as it is:** rejected. It is named "Open the desk", and would open a project.
- **The name of the page above the pane too:** not possible. Obsidian reads `getDisplayText` again for the tab, not for the title under it, and its public API has nothing to ask for it: that one stays "Kasten".

## Consequences

- A state the plugin does not know opens the desk: the empty one of a tab saved by 0.1.3, or a page only a later version has.
- A project renamed in Obsidian is not followed by the tabs open on it, nor by their history.
- The history of a tab starts again with each session, as for a note: that is Obsidian's.
- Only the page shown is worked out, at each update of the index.
