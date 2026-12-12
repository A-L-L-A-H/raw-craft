import { startCraftFastifyServer } from './apps/api/src/index.ts';

startCraftFastifyServer().catch((err) => {
  console.error('Failed to start CRAFT Fastify Data Plane server:', err);
  process.exit(1);
});
