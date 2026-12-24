# The index lives in memory and follows the vault's events

The plugin runs on Obsidian's only thread, where a rebuild at every save is felt. It keeps Kasten's index in an SQLite database in memory, filled once from the Vault API when Obsidian's layout is ready, then updated by Kasten's `applyNoteChanges` (Kasten's ADR 0037). The index is written nowhere, neither in the vault nor beside it.

Events wait up to 500 ms after the first one, then leave together. A renamed folder, which sends one event per note, makes one update. What the plugin writes itself does not wait (0010). The delay starts at the first event and is not pushed back by the next ones: a vault that never goes quiet still reaches the index. `planChanges` turns the batch into what changed. A note saved ten times is read once, one created then renamed is only read, one moved into an excluded folder is deleted. The notes to leave out follow the rules of Kasten's own scan, and a test compares the two on the same folders. Symbolic links are the one difference: Kasten's scan skips them, while the plugin holds every note Obsidian lists, those of a linked folder included.

A note that cannot be read (no permission, a file a sync has not brought down yet) is left out, and the index goes on without it: one such note used to hold back all the others, and at startup the pane stayed empty. The desk then lacks a note, so the pane says it: how many are missing, the first ones by their path, with a button to read the whole vault again. They are tried again with each batch of events, so a passing trouble heals with the next change anywhere. A note already in the index leaves it too when its new content cannot be read: the index holds what a rebuild would. When not one note can be read, the trouble is the vault's, and the rebuild fails.

Updates and rebuilds run one after another. An update that fails changes nothing in the index: the last one stays on screen, the pane says it is out of date and why, and a full rebuild follows at once. If the rebuild fails too, the message stays, with a button to try again, and the next event starts another rebuild.

Obsidian's settings decide what the index leaves out and what the daily card says, and no public event tells that they changed. They are looked at again when the user comes back to the desk: when the window the desk is in takes the focus, as it does when Obsidian's settings close, and when the desk's tab becomes the active one. The vault is read again only if they changed. Before that, the card asked to turn daily notes on, and went on asking once they were.

Measured in Obsidian 1.15.1 on an Apple laptop, on 1,400 generated notes holding 9,800 links, with `pnpm measure`. The time is how long the index holds the thread. Two runs, and their difference is the processor's: in the slower one it was left idle between edits, as when someone writes; in the faster one a heartbeat kept it awake. While a desk is in sight, working out what it shows takes about 10 ms more after each update. A desk out of sight, behind another tab or in a collapsed sidebar, keeps what it showed and is worked out once, when it is shown again: Obsidian hides it with `display: none`, which leaves it no size, and a `ResizeObserver` tells it.

| What happens | Thread held, median |
| --- | --- |
| The vault read whole | 39 to 59 ms |
| A note modified | 2 to 7 ms |
| A note created or renamed | 7 to 16 ms |
| A folder of 70 notes renamed | 11 to 24 ms |

The first index is ready about 120 ms after the plugin is turned on.

With the board of a project of 100 tasks open instead of the desk, on the same 1,400 notes, a modified note holds the thread for 7 ms, board included, whether it is one of its tasks or not, and 11 at the longest. When the board changes, the browser then paints it and collects memory, in pieces of their own.

With the whole vault on the corkboard, the same 1,400 notes, a modified note holds the thread for 16 ms, 10 of them for the board, and 22 at the longest. This was measured in the container of the specs (0014), on the same laptop, where the project board above takes 9 ms instead of 7. Laying the board out is in pieces (0016): the longest hold is 48 ms, when 1,400 cards are drawn around another centre.

## Considered Options

- **A database file beside the vault, kept between sessions:** rejected. It would have to be checked against the vault at every start, which costs the reading it saves, and a vault synced between machines would carry it along.
- **Waiting for the events to stop:** rejected. A sync that keeps writing would hold the index back for as long as it runs.
- **Stopping the index at a note that cannot be read:** tried first, and rejected. It kept the desk from showing a vault with a note missing and saying nothing; naming the note does that without holding back the others.
- **Keeping the last content of a note that can no longer be read:** rejected. The index would hold something no rebuild gives, and the desk would show a text that is not the note's any more.
- **Working the desk out after each update, in sight or not:** done until 0.2.0. A note modified then held the thread for 15 ms on 1,400 notes, over the 14 ms aimed at, even when the desk was behind the note being written.
- **Knowing the tab is hidden from Obsidian's events (`active-leaf-change`, `layout-change`):** rejected. A tab is also hidden by a sidebar that collapses or a split that is closed, each with its own event or none, where its size says it in every case.
- **Following the files of Obsidian's settings with Node's `fs.watch`, or with the vault's `raw` event:** rejected. The first is one more thing to keep alive and close, on a folder Obsidian writes to at every move between tabs. The second is not in the public API.
- **Skipping symbolic links, as Kasten's scan does:** rejected. Notes the reader sees in Obsidian would be missing from the desk. Kasten skips links because they could point outside the vault, and its guard on writes relies on that (its ADR 0012); the plugin only shows what Obsidian already opens, and Obsidian's documentation says it ignores a link to a folder of the same vault.

## Consequences

- The format of the dates is the one thing an update leaves as the last rebuild found it (0020).
- Permissions given back to a note send no event: it returns with the next change in the vault, or with the button.
- In a vault with a linked folder, the pane counts notes that Kasten's site does not show. The plugin writes into them as Obsidian does (0010).
- Obsidian's settings are read at each rebuild, and when the daily button is pressed. A change made while the desk stays in sight, by a sync for example, waits for the user to leave it and come back.
- Each update and rebuild leaves a measure in DevTools' performance timeline, `kasten:update` and `kasten:rebuild`, the desk leaves `kasten:desk`, the corkboard `kasten:corkboard`, and a small board laid out at once `kasten:layout`.
- `node:sqlite` has to exist in Obsidian's Electron. Obsidian updates itself without replacing Electron, so someone who installed it long ago may have to run its installer again.
