import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.resolve(repoRoot, 'apps/web'),
  publicDir: path.resolve(repoRoot, 'public'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(repoRoot, 'apps/web/src'),
      '@craft/addons': path.resolve(repoRoot, 'packages/addons/src/index.ts'),
      '@craft/blocks': path.resolve(repoRoot, 'packages/blocks/src/index.ts'),
      '@craft/brain-engine': path.resolve(repoRoot, 'packages/brain-engine/src/index.ts'),
      '@craft/compute-bridge': path.resolve(repoRoot, 'packages/compute-bridge/src/index.ts'),
      '@craft/contracts': path.resolve(repoRoot, 'packages/contracts/src/index.ts'),
      '@craft/kernel': path.resolve(repoRoot, 'packages/kernel/src/index.ts'),
      '@craft/sdk': path.resolve(repoRoot, 'packages/sdk/src/index.ts'),
      '@craft/sfx': path.resolve(repoRoot, 'packages/sfx/src/index.ts'),
      '@craft/sync-client': path.resolve(repoRoot, 'packages/sync-client/src/index.ts'),
      '@craft/theme': path.resolve(repoRoot, 'packages/theme/src/index.ts'),
      '@craft/ui': path.resolve(repoRoot, 'packages/ui/src/index.ts'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  build: {
    outDir: path.resolve(repoRoot, 'dist'),
    emptyOutDir: true,
  },
});
