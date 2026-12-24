import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messagesFor } from '../../node_modules/@kasten-plugins/timetable/src/i18n/messages';
import { paneMessagesFor } from '../pane/messages';
import { API_VERSIONS } from '../pane/PluginPage';

describe("what is written here of Kasten's two plugins", () => {
  it.each(['tracking', 'timetable'] as const)('is what %s says of itself', (id) => {
    const manifest = readFileSync(`node_modules/@kasten-plugins/${id}/public/manifest.json`, 'utf8');
    expect(JSON.parse(manifest)).toMatchObject({ id, apiVersion: API_VERSIONS[id] });
  });

  it.each(['fr', 'en'] as const)('names the note of the timetable as it does, in %s', (language) => {
    expect(paneMessagesFor(language).timetableNote).toBe(messagesFor(language).noteName);
  });
});
