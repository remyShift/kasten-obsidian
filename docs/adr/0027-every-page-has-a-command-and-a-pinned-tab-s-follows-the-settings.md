# Every page has a command, and a pinned tab's follows the settings

The desk, the projects and the archivist had a command. The drawers, the corkboard, the registers and the pinned tabs had none, though 0021 says that a hidden tab still opens from its command. Each page now has one, and so does each pinned tab, hidden or not. `src/pane/page-commands.ts` lists them, and a test holds that no page with a tab is left out.

A command leads where its tab does. The corkboard's goes to the most cited note, looked for when it is used, as at a click on the tab (0015): asked for twice, it adds nothing to the history. Tracking and Timetable keep theirs, which the palette lists once they have a folder (0023).

**A pinned tab's command is known by its folder**, `open-pinned:Work/Clients`, as its tab is (0021), and named after its label. Obsidian keeps a hotkey under the id of the command: a new label leaves it in place, and a folder unpinned then pinned again finds it.

**These commands come and go while the plugin runs**, through `Plugin.addCommand` and `Plugin.removeCommand`, which Obsidian has had since 1.7.2. They follow the settings the vault was last read with, as the header does, whether these come from the settings tab or from a file synced. So a name being typed gives one command, once it stops, and no command leads to a page that does not know its folder yet. Before the vault is read, they follow the settings themselves.

They are named in the language the plugin started with, like the other commands (0022).

The id of a command never changes, whatever its name becomes. The pages are shown under plainer names than those of the glossary, `Graph` for the corkboard, and `open-corkboard` stays.

## Considered Options

- **One command that asks which pinned tab to open:** rejected. No hotkey would open one of them.
- **Commands numbered by place, "Open the first pinned tab":** rejected. Moving a tab would send its hotkey to another folder.
- **An id made from the label:** rejected. A new label would lose the hotkey, without a word.
- **Following the settings at each key:** rejected, for the page that does not know its folder yet.

## Consequences

- A pinned folder renamed in Obsidian is not followed (0018): picked again under its new name, it has a new command, without the hotkey.
- Obsidian keeps the hotkey of a folder no longer pinned. It does nothing.
