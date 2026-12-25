# The plugin asks only what Obsidian does not know

The settings tab asks for fifteen things: its language (0022), the language of the vault, where its daily notes go (0025), the name on the plate, the drawers, the excluded folders, the patterns of the excluded notes, the folder and the template of the cards the plugin files, the shelves, the folders with a tab of their own (0018), the order of the tabs and those hidden (0021), how the projects are kept, and the folder of the tracking and that of the timetable (0023). They are kept in the plugin's `data.json`, through Obsidian's `saveData`. The template of the daily notes, the templates folder and the theme come from Obsidian's own settings, and so do the language of the vault and the path of its daily notes while none is chosen. The rest of Kasten's config either belongs to pages the plugin does not have, or keeps its default.

The tab is described as data (`src/settings/settings-page.ts`) in the shape of Obsidian's declarative settings, which it draws, searches and reorders by itself; `src/obsidian/settings-tab.ts` only hands it over. The folder of a drawer, of a shelf, of a pinned tab or left out is picked in a list of the vault's, never typed, so it exists and is spelled as the vault spells it.

A pattern leaves out notes a folder's name cannot: `**/_template.md` is every note of that name, wherever it is. The patterns are a field of their own, one per line, in the syntax of Kasten's config. They go to Kasten beside the folders, whose names are still escaped. One that starts with `!` is refused: in a list of what to leave out, it would leave out every note but those it names.

The captures folder and the capture template are the site's too, and Kasten's functions fill the template. Obsidian has a folder for new notes, which is where a card goes while none is chosen, but no template for them: its templates are inserted by hand.

The projects have the settings the site has for them: their folder, the folder of their tasks, the general template, whether a project's own template completes it, the columns, the two date properties of the timeline, and the format of the dates. Each is one field of Obsidian's own, checked as it is typed and kept by its name in `data.json` (`src/settings/projects-group.ts`). Empty, it is left to Kasten, which finds the folder by its name or names the rest in Obsidian's language, whichever the plugin speaks; the field shows in grey what that gives. The format of the dates is found in the notes instead (0020). The folder of the tasks is asked for because of that language: an Obsidian in English on a vault in French would start a `Tasks` beside the `Tâches` already there.

Every value goes through the same rules (`src/settings/setting-rules.ts` and `project-choices.ts`), typed in the tab or read from the file. In the tab, one that breaks a rule stays in its field with the reason, and the one before it stays in force. In the file, written by hand, by a sync or by another version, an entry that breaks a rule is left out, the others count, and the tab lists what was refused. The keys the plugin does not know are kept when it saves.

## Considered Options

- **Kasten's `userConfigSchema`:** rejected. It would bring zod into the bundle (0003), and its messages are not written for the person filling a form.
- **Excluded folders as patterns, in one list, as in Kasten's config:** rejected. A folder named `Notes [2024]` is also a pattern, which does not match it. The plugin takes names and escapes them, and has the patterns apart.
- **A page per drawer, opened from its row:** tried, and rejected. Obsidian gives such rows neither a handle nor a cross: only the Backspace key removed one.
- **Refusing the whole file for one mistake, as the site does with its config:** rejected. A mistake in a shelf would put back the excluded folders.
- **The columns in a list with a row each, as the drawers:** rejected. Obsidian adds a row empty, where a column needs a name, and the order reads better on one line. A name with a comma in it is for a project's own columns, set on its board.
- **Refusing two fields at once, when a pair does not go together:** rejected. The start and the end of the timeline cannot be one property: the one typed last is refused. In the file, both go.
- **Reading the site's config:** left out of this version. Its settings are typed once more.

## Consequences

- The vault is read again once a change to the settings has settled, half a second after the last key.
- With no drawer chosen, there is one per folder at the root of the vault. Choosing one replaces them all.
- A chosen folder renamed afterwards is not followed: its drawer, shelf or pinned tab is empty until it is picked again. For the projects, the field says the vault has no such folder.
- The next change made in the tab saves the settings in force: the entries refused in the file are then gone from it.
