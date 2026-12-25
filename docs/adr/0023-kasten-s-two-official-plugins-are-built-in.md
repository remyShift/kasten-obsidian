# Kasten's two official plugins are built in

Kasten's site has a marketplace: the user installs a plugin from a registry, and it runs in a sandboxed frame (its ADR 0031 and 0033). Two plugins are the owner's own: Tracking, which follows the notes of a folder from the day they arrive to their follow-ups, and Timetable, a typical week kept as a table in a note. The Obsidian plugin draws these two as pages of its tab. Each has a switch in the settings, off at first, and a folder to choose once it is on. It then has a header tab, `plugin:tracking` or `plugin:timetable`, moved and hidden with the others (0021), a command, and a page kept in the tab's state (0011). Turned off or without a folder it reads nothing and writes nothing, and a tab left on it says so. Turning it off keeps its folder and its name.

**The marketplace stays the site's.** Obsidian's developer policies forbid a plugin to install or update its own dependencies, and a plugin taken from a registry would be code nobody reviewed with this one. The two official ones are in `main.js`, and go through its review.

**They are pinned by commit.** `package.json` names each package of `kasten-plugins` at one commit of GitHub, so nothing more is published on npm for it, and what is built is what was read. Changing the commit is a pull request here. They draw with the React of this repository: both repositories raise it together.

They draw in the pane itself, without a frame: they are reviewed with it, and the frame's opaque origin would need files served to it. All they know of Kasten is an object with a `request`, which `PluginMount` (`src/plugins/plugin-mount.ts`) answers in memory with Kasten's own answers (its ADR 0049): the same folder and no other, the same version of the API, the same refusals. They reach the vault through the access every other write goes through (0010). An address opens in the browser, `http` and `https` only, on a click.

A page is told when its folder changes, once the index holds the change (`src/plugins/folder-watch.ts`): most updates of the index are about other notes. Behind another tab, it hears of it when it is shown again (0002).

Timetable takes the height the header leaves of the pane, and scrolls inside. Tracking goes down as far as it needs, like the other pages.

## The weight of `main.js`

It goes from 642 to 714 KB. The two plugins weigh 55 of them, their stylesheet and what answers them the rest. The limit goes from 650 to 720: that is this, and the days counted from git, already written, some 5 KB.

## Considered Options

- **No switch, the folder alone turning a page on, as in 0.8.0:** given up, at the owner's request. Emptying a field does not read as turning something off, and loses what it held.
- **Installing plugins from Kasten's registry, as the site does:** rejected, for the policy above.
- **A plugin of Obsidian's for each:** rejected. Each would bring React and Kasten's stylesheet again, and its page would not be among the tabs.
- **Publishing the two on npm:** rejected. Each version would need the owner's approval there, for packages nobody else takes.
- **Their sources copied here:** rejected (0003).
- **A frame, as on the site:** rejected. It keeps out code that is not trusted, and this one is reviewed with the plugin.
- **Telling a page of every update of the index:** rejected. Each word typed anywhere would have it read its folder again.

## Consequences

- The site's plugins and these two are the same sources, but not always the same version.
- The note of the timetable, when the settings give it no name, is named in the language of the vault, not in the plugin's (0022, 0025). The names of the days in the table it creates are in the plugin's: it reads both languages.
- 0.8.0 had no switch: a page was on once it had a folder. A file it wrote, which names a folder and no switch, still turns the page on.
- A folder renamed in Obsidian is not followed, as for a drawer (0006).
- Changing the language, the folder or the name of a page opens it again: a slot being typed is lost.
- What the site's server checks of a request, its shape and its size, is held here by the types alone.
