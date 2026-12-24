# Git counts the days once the user names its program

The loan card and the registers count the notes by the dates of their files. After a `git clone`, or a sync that does not keep dates, every note can seem created the same day, and nothing says how many were changed on a day gone by. Kasten's site counts from `git log` when the vault is a repository. The plugin did so until 0.1.3, and 0009 took it out for one reason: Obsidian's directory warned that the plugin could run programs. It has said so again since the archivist (0019), so the reason is gone.

A setting now names git's program. It is empty by default, and nothing is started then: the plugin does not look for a repository either. Once it is named, the loan card counts the notes created each month and the registers the notes changed each day, as on the site, from the same reading of the history: Kasten's `readGitHead`, `readGitActivity` and `readGitCreations`, which take the program, the environment and how to stop it from their caller (its ADR 0050).

**The program is named by its whole path and stays on this computer**, in the storage of the archivist's settings and for its reasons (0019): `data.json` is in the vault, and whoever writes there would choose what runs here. Typing the path starts nothing: it is refused until it ends with `git`, since a path half typed can be another program's, and coming back to the window reads the history.

Git runs apart from Obsidian's thread. It is asked for the last commit when the desk or the registers open and, whatever page a tab of Kasten shows, when the user comes back to that tab or to Obsidian's window, and the history is read only when that commit is a new one. Counting what it wrote does hold the thread: 7 ms for 10,000 commits of five notes, 38 ms for 50,000. Past 16 MB of history, some 60,000 commits, or 30 seconds, the reading stops. Until the first reading is done, the dates of the files count.

It only reads: `rev-parse` and `log`. A repository has settings of its own, which can name programs for git to start, as the one that checks signatures, and addresses to fetch what is missing from. Kasten overrules those, and the plugin leaves out of git's environment what would name another repository. A test signs a commit and holds that `git log` starts nothing.

When it fails, the desk and the registers say why above the cards, with a button to try again, and the dates of the files count.

## Considered Options

- **Kasten's `readVaultActivity`, which chooses between git and the files:** rejected. It starts `git` by its name, which an app opened from the Dock may not find or may find elsewhere, looks for the repository with `fs` (0009), and turns to the dates of the files without a word.
- **Turned on by itself in a vault with a `.git` folder, as on the site:** rejected. Nothing starts in Obsidian that the user did not ask for.
- **The setting in `data.json`, with a switch and the program found in the `PATH`:** rejected, for the reasons above.
- **A window of Obsidian's to say it failed:** rejected. It goes away, and the figures stay.
- **Reading the history as it comes, to hold the thread less:** left out. It takes another way to count than Kasten's, for vaults of more than 10,000 commits.

## Consequences

- The days of the registers count the notes changed with git, and the notes created without it. The page says which.
- What is not committed yet does not count.
- The first figures of a session are those of the files, for as long as git takes to answer.
- A vault inside a larger repository counts its own notes alone.
- Without a program, Kasten's readers start the `git` of the `PATH`. The plugin always gives one, which a test holds.
- `main.js` asks Node for nothing more: `child_process` was there for the archivist. A test names the modules that start a program.
