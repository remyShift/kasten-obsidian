# The vault's language and its daily notes can differ from Obsidian's

What the vault is written in was Obsidian's language, and where its daily notes go was Obsidian's settings (0005, 0022). Neither has to be so. A vault in French is often read in an Obsidian in English, where Kasten started a `December` folder beside `décembre` and a `Tasks` one beside `Tâches`. And the site lets its config name the path of the daily notes, so the same vault had its dailies in one place from the site and in another from here.

Three settings are added, kept in `data.json` with the others (0006): the language of the vault, French or English, and the folder and the format of the daily notes. Left alone, each is Obsidian's, as before. They go to Kasten as `locale` and `daily`, the keys the site's config has for them.

The language of the vault is not the plugin's: 0022 still holds, and choosing one leaves the other. The names shown in grey in the settings follow it at once, since they say what Kasten takes.

The format of the daily notes has to stay in the folders the vault shows, and the name of the note, after the last `/`, to say the whole day: Kasten dates a daily by its name alone. The time goes nowhere in the format, folders included, since each hour would have a daily of its own. `YYYY/MM/DD` is refused, though Obsidian takes it. Its template is still the one set in Obsidian: the site has no setting for it either.

## Considered Options

- **Obsidian's settings alone, as before:** rejected by the owner, who has the same vault on the site.
- **Writing the path in the settings of Obsidian or of Periodic Notes:** rejected. The plugin reads them and never writes them.
- **Any language for the vault:** left out. Obsidian only holds the names of the months in its own, and Kasten knows French and English. A vault in German is read in an Obsidian in German.

## Consequences

- With a format of its own, a daily created here is not where Obsidian's command, or a calendar plugin, looks for it. The setting says so.
- A daily already there is found wherever it is under its folder, by its name alone: changing the folders of the format loses none. Without a daily folder, Kasten only takes a note as deep as the folders of the format: the dailies left where the former one put them are no longer found.
- `main.js` had just reached its limit of 720 KB, and gains 2. The limit goes to 730.
