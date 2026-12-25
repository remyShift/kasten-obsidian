# The plugin's language is chosen apart from the vault's

> Since 0025, the language of the vault can be chosen too. Where this says Obsidian's, read the vault's, which is Obsidian's until then.

The plugin spoke Obsidian's language, French or else English, and left no choice. The owner asked for one: Obsidian's stays the default, and the settings can name French or English. The choice is kept in `data.json`, as `language`.

There were always two languages, and they went together. One is what the plugin shows: its pages with their dates, its settings, its questions and messages. The other is what the vault holds. Obsidian's language, `moment.locale()`, names the months in the path of a daily note (0005), the tasks folder a project gets, the projects folder, the task template and the columns of a board that names none. **The choice changes the first and never the second.** With the second, choosing English on a French vault would lose the columns `À faire, En cours, Fait`, start a `Tasks` folder beside `Tâches`, and look for today's daily under `December`.

So the settings of the projects show in grey the names Kasten takes in Obsidian's language, even in a tab written in the other one.

The change shows at once: the tabs are drawn again where they are, with what is being typed in them, and the settings with them. The names of the commands and of the ribbon's icon are given to Obsidian once, when the plugin starts. The setting says they follow the next time.

An entry the settings refuse is kept with the rule it broke, not with a sentence, so that the reason is told in the language of the moment.

## Considered Options

- **One language for both, chosen in the settings:** rejected, for what it would do to the vault.
- **Two settings, one for each:** left out. The language of the vault is Obsidian's, which Periodic Notes follows too: a daily of another language would be one Obsidian does not find.
- **Commands taken away and given again under their new name:** left out. The ribbon's icon has no such way: Obsidian knows it by its name, and would forget where the user put it.
- **Starting the plugin again by itself:** rejected. It would close its tabs, and what is typed in them.

## Consequences

- Between the change and the next start, the commands are in the former language.
- The ribbon's icon is a new one for Obsidian once its name has changed, as when Obsidian's own language does: hidden or moved, it comes back at its first place.
- A test holds that the settings of the vault are the same whichever language is chosen.
