import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const CONTROLLERS_DIR = path.join(ROOT, 'apps', 'server', 'src', 'controllers');

/**
 * The routes the Rust core server answers, read out of its source.
 *
 * The server writes its routes in the syntax of axum, which is `{name}`,
 * and the contract writes them the way a URL is written, which is `:name`.
 * They are the same path, so they are read in the same shape here — the
 * shape the contract uses.
 */
export function readLiveCoreServerRoutes(): Map<string, string[]> {
  const live = new Map<string, string[]>();

  for (const file of fs.readdirSync(CONTROLLERS_DIR)) {
    if (!file.endsWith('.rs') || file === 'mod.rs') continue;
    const source = fs.readFileSync(path.join(CONTROLLERS_DIR, file), 'utf8');

    const start = source.indexOf('pub fn routes() -> Routes');
    if (start === -1) continue;
    const block = source.slice(start, source.indexOf('\n}', start));

    const addPattern = /\.add\(\s*"([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = addPattern.exec(block)) !== null) {
      const routePath = match[1].replace(/\{([a-zA-Z_]+)\}/g, ':$1');

      // The handlers of the route are the ones between this `.add(` and the
      // next `.add(` or the end of the block.
      const rest = block.slice(match.index + match[0].length);
      const nextAdd = rest.indexOf('.add(');
      const segment = nextAdd === -1 ? rest : rest.slice(0, nextAdd);

      const methods: string[] = [];
      for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
        if (new RegExp(`\\b${method}\\(`).test(segment)) methods.push(method.toUpperCase());
      }

      live.set(routePath, methods);
    }
  }

  return live;
}

/**
 * The path of a route, the way the contract writes it.
 *
 * The Rust source writes `{name}` and the contract writes `:name`, and a
 * check that compares them without this says a route is missing when it
 * is there.
 */
export function toContractPath(routePath: string): string {
  return routePath.replace(/\{([a-zA-Z_]+)\}/g, ':$1');
}
