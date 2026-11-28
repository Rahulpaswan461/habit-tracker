import { defineConfig } from 'tsup';

// Bundle the shared workspace package (TypeScript source) into the server build;
// npm dependencies stay external and come from node_modules at runtime.
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: true,
  noExternal: ['@zenith/core'],
});
