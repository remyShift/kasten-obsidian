# The settings are opened by Obsidian's own, unlisted call

The header of a project leads to where its templates are chosen: on the site a page, here the plugin's tab in Obsidian's settings. Obsidian's public API adds a tab there and has nothing to open it. The app does it with `app.setting.open()` and `app.setting.openTabById()`, which `obsidian.d.ts` leaves out, and so does the plugin.

It looks for both functions at the click. When one is missing, a message says where the settings are, "Settings → Kasten", and nothing else happens. With the rules of the formulas (0013), it is one of the two places where the plugin uses something of Obsidian's that is not in its public API.

## Considered Options

- **The message alone:** rejected by the owner. It keeps to the public API, and makes the user walk the way each time.
- **The settings of the projects in a window of the plugin's own:** rejected. They would be drawn twice, and Obsidian draws, checks and searches the ones in its tab (0006).
- **No link:** not possible. Kasten's header draws it, and the plugin takes its components as they are (0003).

## Consequences

- An update of Obsidian can turn the link into the message without a word. `e2e/board.spec.ts` opens the settings both ways, so it fails then.
