# The index lives in memory and follows the vault's events

The plugin runs on Obsidian's only thread, where a rebuild at every save is felt. It keeps Kasten's index in an SQLite database in memory, filled once from the Vault API when Obsidian's layout is ready, then updated by Kasten's `applyNoteChanges` (Kasten's ADR 0037). Nothing is written, neither in the vault nor beside it.

Events wait up to 500 ms after the first one, then leave together. A renamed folder, which sends one event per note, makes one update. The delay starts at the first event and is not pushed back by the next ones: a vault that never goes quiet still reaches the index. `planChanges` turns the batch into what changed. A note saved ten times is read once, one created then renamed is only read, one moved into an excluded folder is deleted. The notes to leave out follow the rules of Kasten's own scan, and a test compares the two on the same folders. Symbolic links are the one difference: Kasten's scan skips them, while the plugin holds every note Obsidian lists, those of a linked folder included.

Updates and rebuilds run one after another. An update that fails changes nothing in the index: the last one stays on screen, the pane says it is out of date and why, and a full rebuild follows at once. If the rebuild fails too, the message stays, with a button to try again, and the next event starts another rebuild.

Measured in Obsidian 1.15.1 on an Apple laptop, on 1,400 generated notes holding 9,800 links, with `pnpm measure`. The time is how long the index holds the thread; drawing the pane again adds about 1 ms. Two runs, and their difference is the processor's: in the slower one it was left idle between edits, as when someone writes; in the faster one a heartbeat kept it awake.

| What happens | Thread held, median |
| --- | --- |
| The vault read whole | 39 to 59 ms |
| A note modified | 2 to 7 ms |
| A note created or renamed | 7 to 16 ms |
| A folder of 70 notes renamed | 11 to 24 ms |

The first index is ready about 120 ms after the plugin is turned on.

## Considered Options

- **A database file beside the vault, kept between sessions:** rejected. It would have to be checked against the vault at every start, which costs the reading it saves, and a vault synced between machines would carry it along.
- **Waiting for the events to stop:** rejected. A sync that keeps writing would hold the index back for as long as it runs.
- **Keeping a note that cannot be read out of the index, and going on:** rejected. The desk would show a vault with a note missing and say nothing.
- **Skipping symbolic links, as Kasten's scan does:** rejected. Notes the reader sees in Obsidian would be missing from the desk. Kasten skips links because they could point outside the vault, and its guard on writes relies on that (its ADR 0012); the plugin only shows what Obsidian already opens, writes nothing, and Obsidian's documentation says it ignores a link to a folder of the same vault.

## Consequences

- One note that cannot be read stops the index from following the vault until it can be, and the pane shows its path.
- In a vault with a linked folder, the pane counts notes that Kasten's site does not show. A plugin that comes to write into notes has to look at links again.
- The settings are read at each rebuild only. A templates folder chosen in Obsidian counts after "Read the whole vault again" or a restart.
- Each update and rebuild leaves a measure in DevTools' performance timeline, `kasten:update` and `kasten:rebuild`.
- `node:sqlite` has to exist in Obsidian's Electron. Obsidian updates itself without replacing Electron, so someone who installed it long ago may have to run its installer again.
