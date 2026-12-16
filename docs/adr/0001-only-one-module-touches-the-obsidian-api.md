# Only one module touches the Obsidian API

The `obsidian` package holds types and no code: what it declares exists only inside Obsidian, so a module that imports it cannot run in a test. `src/main.ts` is the only one that does. It registers the view, the commands and the vault's events, turns Obsidian's files into the plugin's own (`VaultFile`, `VaultEvent` in `src/live-index/vault-notes.ts`), and hands everything else over. The index, the settings, the daily and the pane take what they need as arguments and are tested without Obsidian. A lint rule refuses the import anywhere else in `src`.

What only Obsidian can answer is checked in Obsidian: `pnpm e2e` opens the built plugin in a second one, with a profile made for the run and a copy of `e2e/vault`. It turns community plugins on in that profile only, and reads neither the user's Obsidian nor their vault.

## Considered Options

- **A stand-in for the `obsidian` package in the tests:** rejected. It would check the plugin against what we believe Obsidian does. That a renamed folder sends one event per note, that a tab moved to its own window changes document: these were found out by asking Obsidian.
- **Running the Obsidian specs in CI:** rejected for now. It means installing a closed application with a window on a runner, for a plugin one person works on.

## Consequences

- `src/main.ts` has no unit test. It stays thin: a decision worth testing belongs in another module.
- CI does not prove the plugin loads. `pnpm e2e` has to pass on the author's machine before a pull request that changes `src` or the build.
- The specs drive a few parts of Obsidian outside its public API (turning a plugin on, changing the theme). An Obsidian update can break them without breaking the plugin.
