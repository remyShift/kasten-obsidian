# The plugin writes on a gesture, through Obsidian's API

The plugin wrote one thing in the vault, today's daily (0005). It now shows the projects, and a project is also where its tasks are created and moved: the plugin creates projects and tasks, and changes the notes of the tasks that move and of the projects whose columns are set. Three rules hold for all it writes. It writes only on a click or a key of the user's, never by itself. It goes through Obsidian's API, so Obsidian and its other plugins see the change like any other. It never writes over a file: what it creates goes through `Vault.create`, which refuses a name already taken.

| Gesture | What is written |
| --- | --- |
| The daily button | Today's daily (0005) |
| "Create the project" | The project's folder, its empty project note and its Bases file, and the projects folder in a vault without one |
| A card dropped in another column | The `status` of its note, and a dated line in its `history`; no other byte |
| "Add", in a column | The task's note, from the templates, and the folder for tasks in a project without one |
| "Save" or Cmd+S, in the panel of a task or of a note | The properties that changed in its note, a dated line in its `history` when its status did, and its text when it was edited (0026); no other byte |
| A checkbox of the text, in that panel (0026) | The character between its brackets |
| "+ sub-task", in the panel of a task | A task's note, as "Add" in a column, with its `parent` |
| "Delete the task", in its panel | Its note goes where Obsidian's settings send what is deleted, after Obsidian's own question |
| "Save", in the dialog of the columns | The `columns` and `colors` that changed in the project's note, which is created when there is none |
| "Create the Obsidian view" | The project's Bases file |
| "Create a template for this project" | The template's note, and the link to it in the project's note |
| "Create" the general template | Its note, at the root of the projects folder |
| A status chosen in the tracking (0023) | The `status` of its note, and a dated line in its `history`; no other byte |
| The date of a status set in the tracking (0023) | The property its project note names for it; no other byte |
| "Create the timetable" (0023) | Its note, with an empty table, in the folder chosen |
| A slot of the timetable added, changed, dragged, removed or put back (0023) | The rows of the table it touches; no other byte |
| "File it", in the dialog of a new card or under a draft of the archivist (0019) | A note with that title and that text, from the capture template when there is one, in the captures folder or where Obsidian puts new notes (0006) |

What is written, and what is refused, is decided by Kasten's own authoring (its ADR 0040), the same as on the site. It reaches the vault through a `VaultAccess`, which `src/vault-access/vault-access.ts` makes of a few calls to Obsidian given by `src/obsidian/vault-files.ts`. The daily goes through it too. It does what Kasten asks of its caller and Obsidian does not do:

- A path is looked for whatever its case and its Unicode form, and a new file goes into the folders already there. macOS and Windows take `projects` and `Projects` for one folder, which Obsidian would then fail to create. A path outside the vault or in a hidden folder is refused.
- A note is changed by `Vault.process`, which reads it again on the disk and writes nothing when the change is refused. Before that, the note is saved in every editor where it is open: Obsidian saves two seconds after the last key, and merges what was not saved letter by letter, so that a status changed by hand and by the plugin at once ended as `Doneing`.
- A byte order mark is taken off before the change and put back after. With it, Kasten would not see the frontmatter and would write a second one.
- A note holding U+FFFD is refused. Obsidian reads a file that is not UTF-8 without a word and leaves that character where it could not: written back, the note would lose its accents.

An action answers once the index holds what it wrote. `LiveIndex.catchUp` takes the events there are without their delay (0002): Obsidian has told them by the time its own call answers. On a board, it answers once the page is drawn from that index, or from the change that made it refuse: until then Kasten holds the card in its new column, and letting go sooner would show it back in the old one for an instant. The page is worked out again even when the index did not change, since it holds neither the Bases files nor the templates folder.

A deletion is Obsidian's from end to end: `FileManager.promptForDeletion` asks, then follows the setting that chooses between the system's trash, the vault's and none. A user who told Obsidian not to ask again is not asked here either. The plugin only refuses, before any question, a task that still has sub-tasks, as the site does (Kasten's ADR 0019): it looks at the vault as it is then, not as the page shows it.

A symbolic link in the vault is followed. The index holds the notes of a linked folder (0002), and the plugin writes into them as Obsidian does when the user types there. Kasten's site refuses to, since it opens files itself and its guard is the only one; here Obsidian opens them, and shows them as part of the vault.

## Considered Options

- **Kasten's question before a deletion, as on the site:** rejected. The site has to say where the note goes, since it moves it there itself. Obsidian says it, in its own words, and the two could differ.
- **Leaving the notes of a linked folder alone:** rejected. The user sees one vault: a card that can be opened and edited in Obsidian, but not moved in Kasten, would look broken. Obsidian's API does not say that a folder is a link either.
- **Obsidian's `processFrontMatter`:** rejected, for the reason of Kasten's ADR 0010. It writes the whole frontmatter again, where Kasten changes only the lines of the properties that change.
- **Telling the index of each write, rather than waiting for Obsidian's event:** rejected. The event is already there, and two accounts of one write could differ.
- **Calling the site's routes from the plugin:** rejected. Kasten's ADR 0041 says why.

## Consequences

- A note that really holds U+FFFD is refused by the plugin and not by the site, which looks at the bytes.
- Cmd+Z in a note open beside Kasten undoes a change of the plugin's too, since Obsidian puts it in the editor's history.
- A gesture that writes something new adds a line to the table above, and to the README when it is released.
