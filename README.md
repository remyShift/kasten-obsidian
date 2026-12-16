# Kasten for Obsidian

[Kasten](https://github.com/remyShift/kasten) shows an Obsidian vault as an old library card catalogue. This plugin brings its desk into an Obsidian tab, with no server to run.

The desk shows today's daily, the notes created each month, the orphans to file, the last changed notes, the most cited ones, your shelves, and what you wrote six months ago. It follows the vault as you write. There is no release to install yet.

- Desktop only.
- It writes one thing into the vault: today's daily, when you press its button and it does not exist yet, from the template set in Obsidian. It sends nothing anywhere.
- When the vault is a git repository, it runs `git log` to count the notes created each month. It never changes the repository.
- Its settings choose the drawers, the shelves and the folders to leave out. The daily notes, the templates folder, which is left out too, the language and the theme follow Obsidian's settings.
- It needs the SQLite that comes with recent versions of Electron. If the plugin does not load, download Obsidian's installer again: Obsidian updates itself without updating Electron.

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

## Licence

[MIT](LICENSE). The typefaces in `styles.css` (Courier Prime, Space Grotesk, Source Serif 4, Caveat) are under the SIL Open Font License, whose text and notices are at the top of that file.
