# React is patched to create no script element

The review of Obsidian's directory fails a plugin whose `main.js` creates `<script>` elements: they can load and run code nobody reviewed. It failed 0.1.0 for that. The code was React's own: since version 19, `react-dom` hoists the scripts a component renders and those asked for with `preinit`. Neither the plugin nor the cards it takes from Kasten draw a script, but a library cannot be bundled without the code it does not use when that code sits in one function with the rest.

`patches/react-dom@19.3.1.patch` makes React throw in the four places where it made such an element. pnpm applies it at each install, so CI, the directory's own build and every checkout build the same file. Only the production build of `react-dom/client` is patched, the one the bundle holds. A test fails if a script element can be made again.

## Considered Options

- **Writing the same calls in a way the review does not recognise:** rejected. It would keep what the review objects to, and hide it.
- **Changing the code in esbuild, as the bundle is made:** rejected. The change would be a search and replace in our scripts. A patch is read as a diff, and stops the install when it no longer applies.
- **Preact in place of React:** possible later. It would take most of React's 217 KB out of `main.js`, which is close to its limit of 450. But the cards are Kasten's, written and tested with React 19 (0003): each would have to be checked on both.
- **React 18:** rejected. It predates that code, but still makes a script element for a `<script>` a component renders, and Kasten is written for 19.

## Consequences

- An upgrade of React needs its patch made again, with `pnpm patch react-dom`. The install fails until then.
- A component that renders a `<script>` throws in the built plugin, and not in the unit tests, which run React's development build.
