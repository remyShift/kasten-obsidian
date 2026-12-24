# The tabs are moved and hidden by name in the settings

The pane showed Kasten's six pages in a fixed order, then the pinned folders (0018). The settings tab now lists every tab, to drag into place and to switch off, as on the site (Kasten's ADR 0032), whose own code arranges them. `data.json` holds the same thing as its config: `tabs`, with the names of the tabs in `order` and in `hidden`.

A page's tab is named after it (`desk`, `drawer`, `corkboard`, `projects`, `archivist`, `registers`), and a pinned one after its folder (`pinned:Work/Clients`). A name says what the tab is, so renaming it or unpinning another leaves it in place. A tab of Kasten's plugins is named after it, `plugin:tracking` or `plugin:timetable` (0023), as on the site.

Hiding a tab takes it off the header and nothing else. Its page still opens from its command, from a link, from Back, or in a tab left on it, and no tab is then the current one. All of them can be hidden: the plate still leads to the desk, and the settings are Obsidian's.

`tabsOf` (`src/pane/tabs.ts`) lists the tabs there are, each with its name, its label and its page, and `tabIdOf` says which one a page is under. The header and the settings both start from there.

The header takes its tabs from the settings the index was read with, like the pages do. Before the vault is read, it takes them from the settings themselves: a hidden tab would otherwise show for an instant each time Obsidian starts.

## Considered Options

- **A switch in the list of pinned folders, and another list for the pages:** rejected. The order is one for all of them.
- **A handle in the list of pinned folders too:** taken away. Once the order is saved, it would move nothing.
- **Hiding a tab by a menu on it:** left out. The site has none, and it would take a second place to bring the tab back from.
- **The tabs always taken from the settings, so that a change shows at once:** rejected. A tab just pinned would lead to a page that does not know its folder yet, until the vault is read again.

## Consequences

- A tab the order does not name, such as a folder just pinned, comes last and shows.
- A name no tab has any more is left out by the header. It leaves the file at the next change made in the list, which writes the names of the tabs there are.
- A folder unpinned then pinned again finds its place, unless the list was changed meanwhile.
