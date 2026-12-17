# Only one folder touches the Obsidian API

The `obsidian` package holds types and no code: what it declares exists only inside Obsidian, so a module that imports it cannot run in a test. Only those of `src/obsidian/` do. They register the view, the commands and the vault's events, turn Obsidian's files into the plugin's own (`VaultFile`, `VaultEvent` in `src/live-index/vault-notes.ts`), draw the text of a note, ask Obsidian's questions, and hand everything else over. The index, the settings, the daily and the pane take what they need as arguments and are tested without Obsidian. A lint rule refuses the import anywhere else in `src`, and refuses there to import that folder too. `src/main.ts`, where Obsidian enters, only gives its plugin.

It was one module, `src/main.ts`, until it reached the limit of 300 lines a file. Nearly all of it was calls to Obsidian, which no other module could take.

What only Obsidian can answer is checked in Obsidian: `pnpm e2e` opens the built plugin in a second one, with a profile made for the run and a copy of `e2e/vault`. It turns community plugins on in that profile only, and reads neither the user's Obsidian nor their vault.

## Considered Options

- **One module still, with a higher limit for it:** rejected by the owner. The panel of a task added a hundred lines, and the next page would have asked again.
- **One module still, with what does not depend on Obsidian moved out:** not enough. That was some twenty lines.
- **A stand-in for the `obsidian` package in the tests:** rejected. It would check the plugin against what we believe Obsidian does. That a renamed folder sends one event per note, that a tab moved to its own window changes document: these were found out by asking Obsidian.
- **Running the Obsidian specs in CI:** rejected at first, since it means installing a closed application with a window on a runner. Done since, in a container (0014).

## Consequences

- `src/obsidian/` has no unit test. It stays thin: a decision worth testing belongs in another folder.
- The tests CI requires do not prove the plugin loads. `pnpm e2e` has to pass before a pull request that changes `src` or the build.
- The specs drive a few parts of Obsidian outside its public API (turning a plugin on, changing the theme). An Obsidian update can break them without breaking the plugin.
