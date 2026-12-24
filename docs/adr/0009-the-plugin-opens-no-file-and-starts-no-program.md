# The plugin opens no file and starts no program

> Since 0019, the archivist starts the programs the user names, and since 0024, the days are counted from git when the user names its program. The rest stands.

Obsidian's directory shows, on a plugin's page, what its `main.js` could do. 0.1.2 was listed there as able to read and write any file, to run any command, and to run code made from text. Little of it was used: six settings files were read, `git log` counted the notes created each month, and the library that read the frontmatter could have run JavaScript found in it. A reader cannot tell that from the page, and has no reason to trust it.

Everything now goes through Obsidian's API. The settings of Obsidian are read by its vault's adapter, since `getFileByPath` does not see the configuration folder. Kasten gives the functions this needs (its ADR 0039): one takes the settings from any reader, one counts the notes by the dates of their files, and the frontmatter is read by a YAML library that runs nothing.

Some of Kasten's modules still hold functions that read files, beside those the plugin takes. The build marks Node's modules as free of side effects, so one that nothing uses is left out. A test fails if `main.js` asks Node for anything but `path`, `util` and `sqlite`, or holds an `eval`.

## Considered Options

- **Keeping `git` for the loan card:** rejected by the owner. It counted better in a vault that was cloned, for the price of a warning that the plugin has full control over the system.
- **Reading the history in `.git` without the program:** rejected. It takes a whole library, which unpacks git's objects, for one card, in a `main.js` close to its limit.
- **Listing the notes folder by folder, so the review no longer sees the plugin list them all:** rejected. The plugin would read as much, and hide it. The index holds every note: the review is right to say so.

## Consequences

- The loan card counts by the dates of the files. After a `git clone`, or a sync that does not keep dates, every note can seem created the same day. The README says so.
- The review still recommends to look at one thing: the plugin lists every note of the vault.
- A few slips the former library let through, such as `rating: ?`, now make the whole frontmatter of a note unreadable. The note itself stays on the desk.
