import { buildApp } from './app.js';
import { config } from './config.js';
import { runMigrations } from './db.js';

async function main(): Promise<void> {
  await runMigrations();
  const app = await buildApp();
  await app.listen({ port: config.port, host: '0.0.0.0' });
  app.log.info(`FitClass listening on ${config.port}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
