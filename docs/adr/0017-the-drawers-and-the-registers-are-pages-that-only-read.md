# The drawers and the registers are pages that only read

> Since 0024, the calendar stamps the days notes were changed, from the history of git, once the user names its program.

The tab gains two pages, in the site's order: the drawers after the desk, the registers at the end. They draw Kasten's `Drawer` and `Registers`, which take their links and what a day counts from their caller (its ADR 0044). They write nothing.

The folder of the drawers is the tab's state (0011), '' being the whole vault. So Back goes up the folders one came down, and a tab opens again on the folder it was left on. A folder that left the vault says so, with a link to the whole vault, rather than showing an empty drawer.

The calendar of the registers stamps the days notes were created, by the dates of their files, as the loan card of the desk counts them: the plugin does not start git (0009). On the site it stamps the days notes were worked on. Kasten has texts for both, so the page never speaks of visits it did not count.

The registers list the notes that are linked to and do not exist. The index alone cannot tell them from an image, or from a note the settings leave out. `LiveIndex` keeps the list of every file of the vault beside the index, and what is in it is not missing. A file the index leaves out that comes or goes changes that list alone: the registers are worked out again, the other pages are not.

Both follow the index while they are in sight, like the desk (0002). The registers take about 11 ms on 1,400 notes, as much as the desk.

Five tabs do not fit in a narrow pane, where they scroll sideways. The one of the page shown is brought into sight when the page changes.

## Considered Options

- **The registers without their calendar, since the plugin has no history:** rejected. The dates of the files say less, but the page says what it counts.
- **`metadataCache.unresolvedLinks` for the notes to write:** rejected. Obsidian counts there the links of the notes the settings leave out, and the site would give another list for the same vault.
- **Renaming or moving a folder from the drawers:** left out. Obsidian's file list does it.

## Consequences

- After a `git clone`, or a sync that does not keep dates, the calendar can hold a single day. The README says so of the loan card, and of the registers.
- `main.js` may weigh 600 KB, where the limit was 550 (0003).
