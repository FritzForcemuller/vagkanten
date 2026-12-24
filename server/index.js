import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TtlCache } from './cache.js';
import { createLookupService } from './lookup.js';
import { createApp } from './server.js';
import { createLiveSources } from './sources/live.js';
import { createDemoSources } from './sources/demo.js';
import { VERSION } from './version.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '..', 'public');

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const demo = process.env.VAGKANTEN_SOURCES === 'demo';
const userAgent = process.env.VAGKANTEN_USER_AGENT || 'Vagkanten/0.1 (lokal utveckling)';
const overallTimeoutMs = Number(process.env.VAGKANTEN_TIMEOUT_MS ?? 7500);

const logger = {
  info: (...args) => console.log(new Date().toISOString(), ...args),
  error: (...args) => console.error(new Date().toISOString(), ...args)
};

if (Number.isNaN(port) || port < 0 || port > 65535) {
  logger.error('Ogiltig PORT. Ange ett portnummer, t.ex. PORT=3000.');
  process.exit(1);
}

const cache = new TtlCache({ maxEntries: 5000 });
const sources = demo
  ? createDemoSources()
  : createLiveSources({ userAgent, cache, fetchImpl: globalThis.fetch, sleep: undefined });

if (demo) {
  logger.info('DEMOLÄGE: syntetiska exempeldata används i stället för skarpa källor.');
}

const lookupService = createLookupService({ sources, overallTimeoutMs, demo });
const app = createApp({ lookupService, publicDir, version: VERSION, demo, logger });
const server = http.createServer(app);

server.on('error', (err) => {
  logger.error(`Kunde inte starta servern: ${err?.message || err}`);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  logger.info(`Vägkanten ${VERSION} lyssnar på http://${host}:${actualPort}`);
  logger.info(`Läge: ${demo ? 'demo (syntetiska källor)' : 'live (Wikipedia, Wikidata, OpenStreetMap)'}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
