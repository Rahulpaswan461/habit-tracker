import { buildApp } from './app';
import { loadConfig } from './config';

const config = loadConfig();
const app = await buildApp({ config });

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: config.host });

// Shows in the deploy logs whether the store review account is set up (never the code).
const masked = config.review ? config.review.email.replace(/^(.).*@/, '$1***@') : null;
app.log.info(masked ? `Store review account: on (${masked})` : 'Store review account: off');
