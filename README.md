# Kasten for Obsidian

[Kasten](https://github.com/remyShift/kasten) shows an Obsidian vault as an old library card catalogue. This plugin brings its desk into an Obsidian tab, with no server to run.

It is being built: for now the tab shows how many notes the vault holds, the last changed ones and the drawers, kept up to date as you write. There is no release to install yet.

- Desktop only.
- It reads the vault and writes nothing into it. It sends nothing anywhere.
- Notes in your templates folder are left out.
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
