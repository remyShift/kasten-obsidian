// @vitest-environment jsdom
import { createRequire } from 'node:module';
import { createElement, type ReactNode } from 'react';
import type * as ReactDOM from 'react-dom';
import type * as ReactDOMClient from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.filename);
/** The build the bundle holds, which the package gives to production only: the path goes around its `exports`. */
const PRODUCTION_BUILD = require.resolve('../node_modules/react-dom/cjs/react-dom-client.production.js');
const REFUSED = 'This build of React creates no script element';
const SOURCE = 'https://example.com/code.js';

let dom: typeof ReactDOM;
let client: typeof ReactDOMClient;
/** A new React each time: one that failed while it filled the head draws nothing any more. */
beforeEach(() => {
  delete require.cache[PRODUCTION_BUILD];
  client = require(PRODUCTION_BUILD) as typeof ReactDOMClient;
  dom = require('react-dom') as typeof ReactDOM;
});

/** React reports what fails while it draws, and throws what fails while it fills the head. */
function draw(drawn: ReactNode): { html: string; failure: unknown } {
  let failure: unknown = null;
  const container = document.createElement('div');
  const root = client.createRoot(container, { onUncaughtError: (error) => (failure = error) });
  try {
    dom.flushSync(() => root.render(drawn));
  } catch (error) {
    failure = error;
  }
  return { html: container.innerHTML, failure };
}

describe('React, as the bundle holds it (docs/adr/0008)', () => {
  it('draws what is not a script', () => {
    const drawing = createElement('svg', null, createElement('path'));
    expect(draw(drawing)).toEqual({ html: '<svg><path></path></svg>', failure: null });
  });

  it.each([
    ['a script', createElement('script', null, 'code()')],
    ['a script written in capitals', createElement('SCRIPT', null, 'code()')],
    ['a script React would move to the head', createElement('script', { src: SOURCE, async: true })],
    ['a script in a drawing', createElement('svg', null, createElement('script', { href: SOURCE }))],
    ['a prefixed script in a drawing', createElement('svg', null, createElement('svg:script', { href: SOURCE }))],
  ])('refuses %s', (_, drawn) => {
    expect(draw(drawn)).toMatchObject({ html: '', failure: { message: REFUSED } });
  });

  it('refuses to load one ahead of time', () => {
    expect(() => dom.preinit(SOURCE, { as: 'script' })).toThrow(REFUSED);
    expect(() => dom.preinitModule(SOURCE, { as: 'script' })).toThrow(REFUSED);
    expect(document.querySelector('script')).toBeNull();
  });
});
