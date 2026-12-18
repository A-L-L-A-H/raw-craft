import fs from 'node:fs';
import path from 'node:path';
import { buildBrainIndex } from '../packages/brain-engine/src/index.ts';

/**
 * The root of the workspace.
 *
 * It is the folder the tool lives in — and not the folder the command
 * was run from. The command was run from a subfolder once — and the
 * brain of the workspace was written into that subfolder, and the
 * workspace kept the brain of a day that was not there.
 */
const ROOT = path.resolve(import.meta.dirname, '..');
const BRAIN_DIR = path.join(ROOT, 'brain');
const INDEX_PATH = path.join(BRAIN_DIR, 'index.json');
const GRAPH_PATH = path.join(BRAIN_DIR, 'graph.json');

const verifyOnly = process.argv.includes('--verify');
const { index, graph } = buildBrainIndex(BRAIN_DIR);

if (graph.cycles.length > 0) {
  console.error('[craft:brain] ERROR: Dependency cycles detected:', JSON.stringify(graph.cycles));
  process.exit(1);
}

const indexSerialized = `${JSON.stringify(index, null, 2)}\n`;
const graphSerialized = `${JSON.stringify(graph, null, 2)}\n`;

if (verifyOnly) {
  if (!fs.existsSync(INDEX_PATH) || !fs.existsSync(GRAPH_PATH)) {
    console.error('[craft:brain] ERROR: brain/index.json or brain/graph.json missing. Run `npm run brain:index`.');
    process.exit(1);
  }
  const currentIndex = fs.readFileSync(INDEX_PATH, 'utf8');
  const currentGraph = fs.readFileSync(GRAPH_PATH, 'utf8');
  if (currentIndex !== indexSerialized || currentGraph !== graphSerialized) {
    console.error('[craft:brain] ERROR: Brain index is stale. Run `npm run brain:index` and commit updates.');
    process.exit(1);
  }
  console.log(
    `[craft:brain] VERIFIED OK — ${index.stats.totalTasks} tasks, ${index.stats.decisionsCount} ADRs, 0 cycles (checksum ${index.checksum.slice(0, 12)}).`
  );
} else {
  fs.writeFileSync(INDEX_PATH, indexSerialized, 'utf8');
  fs.writeFileSync(GRAPH_PATH, graphSerialized, 'utf8');
  console.log(
    `[craft:brain] Indexed ${index.stats.totalTasks} tasks, ${index.stats.decisionsCount} ADRs, ${index.stats.contextPacksCount} context packs (ready queue: ${graph.readyQueue.join(', ') || 'none'}).`
  );
}
