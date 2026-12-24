# The date format is read in the notes with the vault

The timeline and the panel of a task read dates in the format of the vault, and the panel writes a new one in it (Kasten's ADR 0048). Until then a vault that writes `15-12-2026` had every task listed as undated. The settings have a field for that format, kept as `dateFormat` in `data.json` (0006). Empty, as it starts, the format is deduced from the notes by Kasten's `deduceDateFormat`, and the field shows it in grey. The plugin writes nothing of what it deduced.

The deduction looks through the properties of every note. On 1,400 notes, outside Obsidian, it takes 1 ms when a hundred tasks hold the dates, and 36 ms when every note holds two: too long to run each time a note changes, where 14 ms is the limit aimed at for the whole update (0002). So it runs when the vault is read whole, and its answer is kept with the index:

- **Once a format is found, changes to the notes leave it alone** until the vault is read again: when Obsidian starts, when a setting changes, Obsidian's templates format included, or with **Read the whole vault again**.
- **While no note holds a date, each update looks again**, so the first date written in a new vault gives its format. There is then no date to parse, and it takes 7 ms in the worst case tried, where each of the 1,400 notes holds two texts with digits.

## Considered Options

- **At each update, as the site does:** rejected, for the time above. The site reads its whole vault again at each change, on a server.
- **Only when a project page asks for it:** rejected. The page is worked out again at each update while it is in sight, so the time would come back there, and the settings need the format too.
- **Counting the dates of the notes that change, to keep the votes up to date:** rejected. It would copy into the plugin the rules by which Kasten counts them (0003).
- **Writing the format found in `data.json`:** rejected. Nobody asked for that write, and it would freeze a guess, as Kasten's ADR 0048 says of its own config.

## Consequences

- A vault whose dates are all rewritten in another format keeps the one before until it is read again.
- In a new vault, a first date that reads both ways, such as `03-04-2026`, is taken with its day first, and a later `12-15-2026` does not change it before the vault is read again. The field settles it.
- Obsidian draws the settings from what the plugin last gave it, the first time before the notes are read: the tab is given again each time another format is found.
