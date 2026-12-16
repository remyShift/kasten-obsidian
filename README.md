# Kasten for Obsidian

[Kasten](https://github.com/remyShift/kasten) shows an Obsidian vault as an old library card catalogue. This plugin brings its desk into an Obsidian tab, with no server to run.

![The desk in an Obsidian tab: today's daily, three orphans to file, the notes created each month, the last changed notes, the most cited ones, and a note from six months ago](docs/images/desk.png)

## What is on the desk

- **Daily:** today's daily note, or a button that creates it from your template.
- **To file:** the orphans, notes that no other note links to and that link to none.
- **Loan card:** how many notes were created each month, over a year.
- **On the pile:** the last changed notes.
- **Most cited:** the notes with the most backlinks.
- **On this day:** the daily note of six months ago.
- **Shelves:** the notes of the folders you choose, with those past their date flagged.

The desk follows the vault as you write. A click opens a note in the desk's own tab, and Obsidian's Back returns to it; Cmd or Ctrl and a click opens a new tab. It is in French when Obsidian is, in English otherwise, and dark when Obsidian is.

Open it from the ribbon, or with the command **Kasten: Open the desk**. The command **Kasten: Read the whole vault again** starts its index afresh.

## Install

Kasten runs on desktop only, with Obsidian 1.15.1 or later. So far it has been tried on macOS.

Until it is listed in Obsidian's community plugins, install it by hand:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/remyShift/kasten-obsidian/releases/latest).
2. Put them in `.obsidian/plugins/kasten/`, in your vault.
3. Turn **Kasten** on in **Settings → Community plugins**.

**If the plugin does not load**, download [Obsidian's installer](https://obsidian.md/download) and run it again, over the one you have. Kasten needs the SQLite of a recent Electron, the engine Obsidian runs on, and Obsidian updates itself without updating Electron. Your vaults and settings stay as they are.

## Settings

![The settings tab: two drawers with their name and letter, a shelf with its date format, and an excluded folder](docs/images/settings.png)

- **Drawers:** the folders that sort your notes, each with its name, the letter on its cards and a colour given by its order. With none chosen, each folder at the root of the vault is a drawer.
- **Shelves:** folders whose notes show on the desk. If their names start with a date, give its format to flag those past it.
- **Excluded folders:** left out of everything the desk shows.

The rest comes from Obsidian: daily notes (Periodic Notes if you use it, else the core plugin), the templates folder, which is left out too, the language and the theme.

## What it reads, runs and writes

- **Network:** none. The plugin sends nothing and downloads nothing.
- **Notes:** read through Obsidian, and indexed in memory only. The index is gone when Obsidian closes.
- **Obsidian's settings:** read straight from the files of your vault's configuration folder (`.obsidian`, or the name you gave it), never written: `app.json`, `core-plugins.json`, `daily-notes.json`, `templates.json`, and the `data.json` of Periodic Notes and of Dataview.
- **Programs:** `git`, and only when the vault's folder holds a `.git`, to count the notes created each month. While a desk is open, the plugin runs `git rev-parse HEAD` when the vault has changed, once a minute at most, and `git log` once for each new commit. Both only read. Without git, the desk counts from the dates of the files.
- **Files outside the vault:** the plugin opens none. `git` reads its own configuration.
- **Writing:** today's daily, when you press its button and it does not exist yet, and the plugin's own settings, in its `data.json`. It never writes over a note.

## Working on it

With Node 26 or later and pnpm:

```sh
pnpm install
pnpm build         # main.js, styles.css and manifest.json, in dist/
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test
```

To try it, copy `dist/` to `.obsidian/plugins/kasten/` in a test vault, then turn the plugin on in Obsidian's settings.

```sh
pnpm e2e           # the built plugin, in a second Obsidian
pnpm measure       # how long the index holds Obsidian's thread, on 1,400 generated notes
```

Both open an Obsidian window for a few seconds (`measure`, over a minute), with a throwaway profile and a copy of a test vault. Your own Obsidian, its settings and your vaults are not touched. They look for Obsidian in macOS's `/Applications`, or where `OBSIDIAN_PATH` says. Captures land in `.cache-e2e/captures/`.

The desk and the index are Kasten's own code, from the `@remyshift/kasten` version `package.json` names. To build from a Kasten on your machine instead:

```sh
pnpm kasten local            # ../kasten, or the folder you name after it
pnpm kasten npm              # back to the published one
```

This only moves a link in `node_modules`: there is nothing to undo before a commit.

The decisions are in [docs/adr](docs/adr).

### Releasing

1. In a pull request, set the new version in `manifest.json` and `package.json`. The Obsidian checks workflow then runs the part of the directory's review that Obsidian publishes.
2. Before merging, run the whole review on the branch: **Review branch**, on the plugin's page at [community.obsidian.md](https://community.obsidian.md). An error there keeps the version out of the directory.
3. Once it is merged, tag that commit of `main` with the version alone, and push the tag: `git tag 0.1.0 && git push origin 0.1.0`.
4. The Release workflow checks, builds and drafts the GitHub release. Try its three files in a vault, then publish it.

`gh attestation verify main.js --repo remyShift/kasten-obsidian` says whether a file was built by that workflow.

## Licence

[MIT](LICENSE). The libraries built into `main.js` (React, js-yaml, gray-matter, picomatch, Day.js, Tailwind CSS and those they need) are under the MIT licence too. The typefaces in `styles.css` (Courier Prime, Space Grotesk, Source Serif 4, Caveat) are under the SIL Open Font License. Each file starts with the notices and the licence of what it holds.
