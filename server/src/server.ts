import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

try {
  // Node 20.12+/24 built-in .env loader; no extra dependency needed. Missing .env is fine.
  process.loadEnvFile(path.join(serverRoot, '.env'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
    console.error('Failed to load server/.env. Check its format and try again.');
    process.exit(1);
  }
}

let config;
try {
  config = loadConfig(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid server configuration.');
  process.exit(1);
}

const app = createApp({ config });
const server = app.listen(config.port, () => {
  console.log(
    JSON.stringify({
      level: 'info',
      message: 'server_started',
      port: config.port,
      sarvamConfigured: Boolean(config.sarvamApiKey),
    }),
  );
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
