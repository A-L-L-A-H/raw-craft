import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.resolve(__dirname, 'apps/web'),
  publicDir: path.resolve(__dirname, 'public'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'apps/web/src'),
      '@craft/addons/core': path.resolve(__dirname, 'packages/addons/src/core.ts'),
      '@craft/addons/business': path.resolve(__dirname, 'packages/addons/src/business.ts'),
      '@craft/addons/frontier': path.resolve(__dirname, 'packages/addons/src/frontier.ts'),
      '@craft/addons': path.resolve(__dirname, 'packages/addons/src/index.ts'),
      '@craft/blocks': path.resolve(__dirname, 'packages/blocks/src/index.ts'),
      '@craft/brain-engine': path.resolve(__dirname, 'packages/brain-engine/src/index.ts'),
      '@craft/compute-bridge': path.resolve(__dirname, 'packages/compute-bridge/src/index.ts'),
      '@craft/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@craft/kernel': path.resolve(__dirname, 'packages/kernel/src/index.ts'),
      '@craft/sdk': path.resolve(__dirname, 'packages/sdk/src/index.ts'),
      '@craft/sfx': path.resolve(__dirname, 'packages/sfx/src/index.ts'),
      '@craft/sync-client': path.resolve(__dirname, 'packages/sync-client/src/index.ts'),
      '@craft/theme': path.resolve(__dirname, 'packages/theme/src/index.ts'),
      '@craft/ui': path.resolve(__dirname, 'packages/ui/src/index.ts'),
      '@craft/ts-addon-i18n/manifest': path.resolve(__dirname, 'packages/ts-addon-i18n/src/manifest.ts'),
      '@craft/ts-addon-i18n': path.resolve(__dirname, 'packages/ts-addon-i18n/src/index.ts'),
      '@craft/ts-observability': path.resolve(__dirname, 'packages/ts-observability/src/index.ts'),
      '@craft/ts-types': path.resolve(__dirname, 'packages/ts-types/src/index.ts'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
});
