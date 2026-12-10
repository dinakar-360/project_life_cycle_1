import { defineConfig } from 'tsup';

// One bundle for the server and one for the first-run CLI. The shared package and the generated
// Prisma client are bundled in; everything in node_modules stays external.
export default defineConfig({
  entry: { index: 'src/index.ts', 'create-admin': 'src/cli/create-admin.ts', seed: 'prisma/seed.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node24',
  noExternal: ['@cycle360/shared'],
  clean: true,
  sourcemap: true,
});
