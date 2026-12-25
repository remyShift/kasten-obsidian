# A pinned tab is named by its folder

> Since 0021, the settings order and hide the tabs, and the pinned ones are there before the vault is read. Since 0027, each has a command, which follows the settings.

A folder pinned in the settings gets a tab of its own, as on the site (Kasten's ADR 0012 and 0031): a drawer of that folder, which goes down its subfolders and never above it. It draws Kasten's `PinnedFolder` (its ADR 0045), writes nothing, and follows the index while it is in sight, like the drawers (0017).

The page holds two folders (0011): the one pinned, which names the tab, and the one shown. The label is in neither: it is read in the settings each time, so a tab renamed there keeps its history and opens again. The two are needed, since a folder can be pinned beside one that holds it, and the way back up is not the same in each.

The settings hold a list of folders, each with a name (0006), under `pinned`. The tabs come after the registers, in the order of the list, which is where the site puts them when its config gives no order.

A tab of Obsidian can outlive the pin. It then says its folder has no tab any more, and leads to it in the drawer. When a folder under the pinned one left the vault, the page leads back to the tab. A pinned folder that holds no note yet says so, and shows the first one when it comes.

## Considered Options

- **The site's slug, made from the label:** rejected. It changes with the label, and its package would come into the bundle for an address nobody sees.
- **The drawer opened on the folder, with a tab as a shortcut to it:** rejected. It would show every drawer above the folder, and "The drawer" would be the current tab.
- **Ordering and hiding Kasten's own tabs, as the site does (its ADR 0032):** left out. Nobody asked for it here, and it can be added without changing what is saved.
- **A command for each pinned tab:** left out. Obsidian's commands are named when the plugin starts, and these would change with the settings.

## Consequences

- The pinned tabs appear once the vault is read, since the settings are read with it. The current one is then brought into sight.
- A pinned folder renamed in Obsidian is not followed, as for a drawer (0006): its tab says it holds no note, until it is picked again.
