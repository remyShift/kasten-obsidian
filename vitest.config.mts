import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': realpathSync(fileURLToPath(new URL('./node_modules/@remyshift/kasten/src', import.meta.url))) },
    // `pnpm kasten local` brings the React of the other checkout within reach: a second copy breaks hooks.
    dedupe: ['react', 'react-dom'],
  },
  test: {
    environment: 'node',
    setupFiles: ['src/testing/dialogs.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
});
