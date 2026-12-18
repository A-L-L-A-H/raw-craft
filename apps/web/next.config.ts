import path from 'node:path';
import type { NextConfig } from 'next';

const fastifyApiOrigin =
  (process.env.CRAFT_API_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');

const repoRoot = path.resolve(import.meta.dirname, '..', '..');

/**
 * The origins the development server of the interface answers to.
 *
 * The framework blocks a request that comes from an origin it does not
 * know — and it does not know an address that is not `localhost`.
 *
 * So a person who reached the workspace at the address of the machine
 * (`http://163.61.134.104:3001`) was shown nothing but
 * "BOOTING CRAFT 99 BELLUM UNIVERSE…" — for ever, because the
 * javascript of the interface never arrived.
 *
 * So the origins are named here — and the address of the deployment is
 * one of them, because the environment says which it is.
 */
const allowedDevOrigins = [
  'localhost',
  '127.0.0.1',
  ...(process.env.CRAFT_PUBLIC_WEB_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)
    .map((origin) => {
      try {
        return new URL(origin).hostname;
      } catch {
        return origin;
      }
    }),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The folder of the build.
  //
  // It is the folder of the framework — and it can be named by the
  // environment, so a second build can run beside the first one
  // without the two of them fighting over the same folder. The gate of
  // the assets needs that: it starts a server of its own, and the
  // server that is running must not be disturbed by it.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // The origins the development server answers to — so the interface is
  // reachable at the address of the machine, and not only at localhost.
  allowedDevOrigins,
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
