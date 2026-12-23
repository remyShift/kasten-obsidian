#!/usr/bin/env node
// Stands in for a search server that speaks MCP: whatever is asked, it finds the note named by its first argument, after
// a moment on FAKE_SLOW. At each search, it adds the number of its process to the file its second argument names, if any.
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [, , note, processes] = process.argv;
const send = (id, result) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
const input = createInterface({ input: process.stdin });
// Even in the middle of a search, which Kasten then asks of a new server.
input.on('close', () => process.exit());
input.on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === 'initialize') send(id, { protocolVersion: params.protocolVersion, capabilities: {} });
  if (method !== 'tools/call') return;
  if (processes) appendFileSync(processes, `${process.pid}\n`);
  const answer = () => send(id, { content: [{ type: 'text', text: `1. ${note} (0.92)` }] });
  setTimeout(answer, JSON.stringify(params).includes('FAKE_SLOW') ? 300 : 0);
});
