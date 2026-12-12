import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const repoRoot = import.meta.dirname;
  const webRoot = path.resolve(repoRoot, 'apps/web');
  const distDir = path.resolve(repoRoot, 'dist');

  return {
    root: webRoot,
    publicDir: path.resolve(repoRoot, 'public'),
    plugins: [
      react(),
      tailwindcss(),
      // Copies apps/web/src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const srcAssets = path.resolve(webRoot, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      outDir: distDir,
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](motion|framer-motion)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-query',
                test: /node_modules[\\/]@tanstack[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': webRoot,
        '@craft/contracts': path.resolve(repoRoot, 'packages/contracts/src/index.ts'),
        '@craft/kernel': path.resolve(repoRoot, 'packages/kernel/src/index.ts'),
        '@craft/addons': path.resolve(repoRoot, 'packages/addons/src/index.ts'),
        '@craft/sync-client': path.resolve(repoRoot, 'packages/sync-client/src/index.ts'),
        '@craft/compute-bridge': path.resolve(repoRoot, 'packages/compute-bridge/src/index.ts'),
        '@craft/brain-engine': path.resolve(repoRoot, 'packages/brain-engine/src/index.ts'),
        '@craft/ui': path.resolve(repoRoot, 'packages/ui/src/index.ts'),
        '@craft/sfx': path.resolve(repoRoot, 'packages/sfx/src/index.ts'),
        '@craft/theme': path.resolve(repoRoot, 'packages/theme/src/index.ts'),
        '@craft/sdk': path.resolve(repoRoot, 'packages/sdk/src/index.ts'),
        '@craft/blocks': path.resolve(repoRoot, 'packages/blocks/src/index.ts'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
