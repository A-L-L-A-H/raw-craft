import path from 'node:path';
import type { NextConfig } from 'next';

const fastifyApiOrigin =
  (process.env.CRAFT_API_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');

const repoRoot = path.resolve(import.meta.dirname, '..', '..');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@craft/contracts',
    '@craft/kernel',
    '@craft/addons',
    '@craft/sync-client',
    '@craft/compute-bridge',
    '@craft/brain-engine',
    '@craft/ui',
    '@craft/sfx',
    '@craft/theme',
    '@craft/sdk',
    '@craft/blocks',
    '@craft/ts-addon-i18n',
    '@craft/ts-types',
  ],
  turbopack: {
    root: repoRoot,
    resolveAlias: {
      '@/*': './src/*',
      '@craft/contracts': '../../packages/contracts/src/index.ts',
      '@craft/kernel': '../../packages/kernel/src/index.ts',
      '@craft/addons': '../../packages/addons/src/index.ts',
      '@craft/sync-client': '../../packages/sync-client/src/index.ts',
      '@craft/compute-bridge': '../../packages/compute-bridge/src/index.ts',
      '@craft/brain-engine': '../../packages/brain-engine/src/index.ts',
      '@craft/ui': '../../packages/ui/src/index.ts',
      '@craft/sfx': '../../packages/sfx/src/index.ts',
      '@craft/theme': '../../packages/theme/src/index.ts',
      '@craft/sdk': '../../packages/sdk/src/index.ts',
      '@craft/blocks': '../../packages/blocks/src/index.ts',
      '@craft/ts-addon-i18n': '../../packages/ts-addon-i18n/src/index.ts',
      '@craft/ts-types': '../../packages/ts-types/src/index.ts',
    },
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${fastifyApiOrigin}/api/:path*`,
      },
    ];
  },
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      '@': path.resolve(import.meta.dirname, 'src'),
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
      '@craft/ts-addon-i18n': path.resolve(repoRoot, 'packages/ts-addon-i18n/src/index.ts'),
      '@craft/ts-types': path.resolve(repoRoot, 'packages/ts-types/src/index.ts'),
    };
    return config;
  },
};

export default nextConfig;
