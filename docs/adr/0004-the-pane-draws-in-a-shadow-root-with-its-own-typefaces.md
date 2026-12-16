# The pane draws in a shadow root, with its own typefaces

Kasten's stylesheet resets every element and styles `html` and `body`. Obsidian's themes style anything they like. The pane draws in a shadow root, so neither reaches the other. What is inherited across it, such as the font size, is reset on the host.

`scripts/pane-tailwind.pcss` imports Kasten's stylesheet unchanged, then `src/pane/pane.css`, which holds the rules a pane needs. It keeps what only Tailwind reads, and the reset of the host. Breakpoints follow the pane's width, through container queries that redefine the variants of the same names. The build then splits the result. The rules for `html`, `body` and the dark theme are aimed at what stands for them in the pane. `@property` and `@font-face`, which a shadow root ignores, go to `styles.css`, the file Obsidian loads in its own document. A rule the build does not know how to place, such as a width of the window, stops it. The pane is dark when Obsidian is.

The typefaces are Kasten's four, taken from Fontsource's npm packages at exact versions, latin only as on the site, and written into `styles.css`, since Obsidian installs no other file. They are under the SIL Open Font License, which asks that each copy carries their copyright notices and its text: the build writes both at the top of `styles.css`. The package of Source Serif 4 names the wrong copyright holder, so its notice is the one written in the font file.

## Considered Options

- **The typefaces in Kasten's package:** rejected. Next downloads them at build time under hashed names that change from one build to the next.
- **Prefixing every rule with a class, without a shadow root:** rejected. Obsidian's themes would still style the pane's headings, lists and buttons.
- **An adopted stylesheet rather than a `<style>` element:** rejected. It belongs to one document, and is lost when the tab moves to a window of its own.
- **Editing the compiled stylesheet with regular expressions:** rejected. It worked in the trial, but a change in how Tailwind prints a rule would go unseen.

## Consequences

- `styles.css` weighs 289 KB, nearly all of it typefaces. The plugin's own names for them (`Kasten Caveat`) keep them apart from another plugin's.
- `styles.css` holds one rule of style, on the plugin's own view. Everything else in it only names things.
- A new breakpoint in Kasten has to be added in `scripts/pane-tailwind.pcss`. The build fails until it is.
