# Today's daily is the only note the plugin writes

The desk's daily button opens today's daily, and creates it when it is missing. That is the one thing the plugin writes in the vault, on a click and never by itself. It goes through Obsidian's API (`Vault.create`, which refuses to write over a file), so Obsidian and its other plugins see the note arrive like any other.

Which note is today's, where it goes and what it holds follow Kasten's rules (`findTodaysDaily`, `dailyNotePath`, `renderDailyTemplate`), from the folder, the format and the template set in Obsidian: the site and the plugin then agree on what the daily is. Obsidian's settings are read again at the click, since they decide what is written. A daily already there is found wherever it was filed under its folder, whatever the case of its name, before anything is created. When the template set in Obsidian is not in the vault, or the format leads outside its visible folders, nothing is written and the card says why.

Kasten writes dates with dayjs and knows the names of months and days in French and English. Anywhere else, `MMMM` would create a folder named in English in a vault that names them in German. The plugin hands dayjs the names of the moment.js Obsidian carries, already set to its language (`src/settings/date-locale.ts`).

Every other click only opens. A link of the desk leads to a path, looked up with `getFileByPath`: `openLinkText` would create a note deleted a moment before.

## Considered Options

- **Running Obsidian's own command, "Open today's daily note":** rejected. It is reached through `app.commands`, outside the public API, does not exist when the core plugin is off and Periodic Notes keeps the dailies, and says nothing of why it failed.
- **Kasten's `openTodaysDaily`:** rejected. It writes with Node's file system, under Obsidian's feet.
- **Creating an empty daily when its template is missing, as the site does:** rejected. The reader would notice once their note is written without it.
- **All of dayjs's languages in the bundle:** rejected. They weigh more than the desk, for names Obsidian already holds.

## Consequences

- A vault with no daily notes set up gets no button: the card says to turn them on in Obsidian.
- Once today's daily is there, the button leaves the card, whose own link opens it.
- The settings are read in `.obsidian`. A vault whose configuration folder has another name looks as if it had no daily notes: Kasten's `readObsidianSettings` has that name written in.
- Templater's own commands in a daily template run only if Templater is set to run on new files, as for any note another plugin creates.
