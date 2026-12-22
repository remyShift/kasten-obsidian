# The specs run in Obsidian for Linux, in a container

`pnpm e2e` opened a second Obsidian on the owner's screen. Obsidian brings its window to the front by itself each time it shows one, even when macOS starts it in the background, so every run took the screen and the keyboard from whoever was working. CI could not run the specs at all (0001).

They now run in a container: the official Obsidian for Linux, on a screen held in memory. `pnpm e2e` builds the plugin, then the image of `e2e/container/`, and runs the specs there. Nothing shows on the machine, and the `Obsidian specs` workflow does the same on each pull request, on GitHub, where `main` requires its `obsidian` check. Only Docker is needed.

The image downloads the version of Obsidian `manifest.json` asks for at least, from Obsidian's own releases, and checks its sum. It is built where it is used and never published: Obsidian's licence lets anyone run it, and no one hand it on. The repository is only read in the container, whose copies of the test vault go with it. The captures come out, in `.cache-e2e/captures/`, with the state of the window when a spec fails.

`pnpm e2e:window` runs the same specs in the Obsidian of the machine, window included. It is for what only macOS can tell, and is run before a release, or when a change touches windows, keys or the focus. `pnpm measure` stays there too: on a shared machine its figures would mean nothing. `pnpm e2e --project measure` runs it in the container after the specs, a quarter slower, without taking the screen.

## Considered Options

- **Starting Obsidian in the background (`open -g`):** tried by the owner, and the window came to the front all the same.
- **Keeping its windows hidden from its main process:** not possible. Obsidian is built with Electron's ways in turned off.
- **`wdio-obsidian-service`, which runs Obsidian in CI for other plugins:** rejected. It brings another test runner, for specs that already run.
- **Leaving the check optional:** done at first, since it depends on a download and on a window. The owner made it required before 0.2.0, the first version that changes notes already there: nothing else in CI opens the plugin.

## Consequences

- A pull request can be held by a failed download or a slow window rather than by the plugin. The job is then run again.
- What differs on macOS is no longer seen at each run: its menus, its keys, how it hands the focus from window to window.
- Around the pane, the captures have the typefaces of Linux. Those of the README are made with `pnpm e2e:window`.
- Linux never moves the creation of a file back. The test vault dates its notes by their last change there, which Kasten reads when it is the earlier of the two.
- A new `minAppVersion` changes the version and both sums in `e2e/container/Dockerfile`. A test holds the two versions together.
- The specs are quick enough to ask Obsidian for Back while it still opens a note, which it ignores: they ask through `backToPane`.
