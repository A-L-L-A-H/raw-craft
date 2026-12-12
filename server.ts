import 'dotenv/config';
import { startCraftFastifyServer } from './apps/api/src/index.ts';

startCraftFastifyServer().catch((err) => {
  console.error('[craft] Failed to start CRAFT Fastify server:', err);
  process.exit(1);
});
