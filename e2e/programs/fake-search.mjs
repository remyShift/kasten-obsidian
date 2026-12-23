#!/usr/bin/env node
// Stands in for a search server that speaks MCP: whatever is asked, it finds the note named by its first argument.
// It writes the number of its process in the file its second argument names, if any.
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

if (process.argv[3]) writeFileSync(process.argv[3], String(process.pid));
const send = (id, result) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === 'initialize') send(id, { protocolVersion: params.protocolVersion, capabilities: {} });
  if (method === 'tools/call') send(id, { content: [{ type: 'text', text: `1. ${process.argv[2]} (0.92)` }] });
});
