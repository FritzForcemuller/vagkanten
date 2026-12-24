import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/server.js';
import { createLookupService } from '../server/lookup.js';
import { createDemoSources } from '../server/sources/demo.js';
import { SourceError } from '../server/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const NOW = new Date('2026-12-23T12:00:00Z');

const MIN_CARD = {
  id: 'page:1',
  type: 'place',
  title: 'Testplatsen',
  kind: 'kyrka',
  kindLabel: 'Kyrka',
  lat: 59,
  lon: 15,
  history: { short: ['En mening.'], long: null, updatedAt: null, sources: ['wikipedia'] },
  today: [],
  practical: [],
  sources: [{ id: 'wikipedia', name: 'Wikipedia', url: 'https://sv.wikipedia.org/wiki/Test', license: 'CC BY-SA 4.0' }],
  meta: { fetchedAt: NOW.toISOString(), accessedAt: '2026-12-23', aiSummarized: false, textSource: 'utdrag' }
};

function makeStubService() {
  const calls = { lookup: [], getPlace: [] };
  const state = {
    lookupResult: {
      selection: 'object',
      message: null,
      anchor: { locality: 'Test' },
      anchorSource: { id: 'osm' },
      candidates: [],
      showCandidates: false,
      card: MIN_CARD,
      meta: { fetchedAt: NOW.toISOString(), latencyMs: 1, failedSources: [], partial: false, aiSummarized: false }
    },
    placeResult: { card: MIN_CARD, meta: { fetchedAt: NOW.toISOString(), latencyMs: 1, failedSources: [], partial: false, aiSummarized: false } },
    throwLookup: null,
    throwPlace: null
  };
  const service = {
    async lookup(params) {
      calls.lookup.push(params);
      if (state.throwLookup) throw state.throwLookup;
      return typeof state.lookupResult === 'function' ? state.lookupResult(params) : state.lookupResult;
    },
    async getPlace(id) {
      calls.getPlace.push(id);
      if (state.throwPlace) throw state.throwPlace;
      return typeof state.placeResult === 'function' ? state.placeResult(id) : state.placeResult;
    }
  };
  return { service, calls, state };
}

function makeApp({ service, demo = false, logger } = {}) {
  const logs = [];
  const log = logger || {
    info: (message) => logs.push(String(message)),
    error: (message) => logs.push(`ERR ${message}`)
  };
  const app = createApp({ lookupService: service, publicDir: PUBLIC_DIR, version: '0.1.0', demo, logger: log });
  return { app, logs };
}

async function withApp(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('statisk server levererar index med säkerhetsrubriker och svenska', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/html; charset=utf-8/);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
    assert.equal(res.headers.get('content-language'), 'sv');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(res.headers.get('permissions-policy'), /geolocation=\(self\)/);
    assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
    assert.match(res.headers.get('content-security-policy'), /script-src 'self'/);
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    const html = await res.text();
    assert.match(html, /<html lang="sv">/);
    assert.match(html, /id="btn-ask"/);
    assert.match(html, /<title>Vägkanten – Var är jag\?<\/title>/);
    assert.doesNotMatch(html, /<script[^>]*>[^<]/i, 'inga inline-skript');
  });
});

test('statiska filer har rätt innehållstyper', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const css = await fetch(`${base}/styles.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /^text\/css; charset=utf-8/);
    const cssText = await css.text();
    assert.match(cssText, /\.btn-huge/);
    assert.match(cssText, /prefers-color-scheme: dark/);

    const manifest = await fetch(`${base}/manifest.webmanifest`);
    assert.equal(manifest.status, 200);
    assert.match(manifest.headers.get('content-type'), /^application\/manifest\+json; charset=utf-8/);
    const manifestJson = await manifest.json();
    assert.equal(manifestJson.short_name, 'Vägkanten');
    assert.equal(manifestJson.lang, 'sv-SE');
    assert.equal(manifestJson.start_url, '/');
    assert.equal(manifestJson.display, 'standalone');
    assert.equal(manifestJson.icons.length, 4);

    const sw = await fetch(`${base}/sw.js`);
    assert.equal(sw.status, 200);
    assert.match(sw.headers.get('content-type'), /^text\/javascript; charset=utf-8/);
    const swText = await sw.text();
    assert.match(swText, /vagkanten-shell/);
    assert.match(swText, /PRECACHE/);

    const appJs = await fetch(`${base}/js/app.js`);
    assert.equal(appJs.status, 200);
    assert.match(appJs.headers.get('content-type'), /^text\/javascript; charset=utf-8/);

    const icon = await fetch(`${base}/icons/icon-192.png`);
    assert.equal(icon.status, 200);
    assert.equal(icon.headers.get('content-type'), 'image/png');
    const iconBytes = await icon.arrayBuffer();
    assert.ok(iconBytes.byteLength > 200);

    const favicon = await fetch(`${base}/favicon.svg`);
    assert.equal(favicon.status, 200);
    assert.match(favicon.headers.get('content-type'), /^image\/svg\+xml/);
  });
});

test('gzip-komprimering används när klienten accepterar det', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const res = await fetch(`${base}/`, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-encoding'), 'gzip');
    assert.match(res.headers.get('vary'), /Accept-Encoding/);
    const html = await res.text();
    assert.match(html, /Vägkanten/);
  });
});

test('/api/health svarar med version och demoläge', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service, demo: false });
  await withApp(app, async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.version, '0.1.0');
    assert.equal(data.demo, false);
  });

  const stubDemo = makeStubService();
  const { app: demoApp } = makeApp({ service: stubDemo.service, demo: true });
  await withApp(demoApp, async (base) => {
    const data = await (await fetch(`${base}/api/health`)).json();
    assert.equal(data.demo, true);
  });
});

test('/api/lookup skickar vidare parametrar och svarar med JSON', async () => {
  const stub = makeStubService();
  const { app, logs } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const res = await fetch(`${base}/api/lookup?lat=59.0433&lon=15.8733&accuracy=15&speed=30&heading=90`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^application\/json; charset=utf-8/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const data = await res.json();
    assert.equal(data.selection, 'object');
    assert.equal(data.card.title, 'Testplatsen');
    assert.deepEqual(stub.calls.lookup, [
      { lat: 59.0433, lon: 15.8733, accuracyM: 15, speedKmh: 30, heading: 90 }
    ]);

    await new Promise((resolve) => setTimeout(resolve, 20));
    const line = logs.find((entry) => entry.includes('GET /api/lookup 200'));
    assert.ok(line, `logg saknades: ${logs.join(' | ')}`);
    assert.doesNotMatch(logs.join('|'), /59\.0433|lat=|lon=/);
  });
});

test('/api/lookup saknade frivilliga parametrar blir null och heading normaliseras', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    await fetch(`${base}/api/lookup?lat=59.0433&lon=15.8733`);
    await fetch(`${base}/api/lookup?lat=59.0433&lon=15.8733&heading=370`);
    await fetch(`${base}/api/lookup?lat=59.0433&lon=15.8733&heading=-90`);
    assert.deepEqual(stub.calls.lookup[0], { lat: 59.0433, lon: 15.8733, accuracyM: null, speedKmh: null, heading: null });
    assert.equal(stub.calls.lookup[1].heading, 10);
    assert.equal(stub.calls.lookup[2].heading, 270);
  });
});

test('/api/lookup avvisar ogiltiga parametrar med 400', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const invalid = [
      '/api/lookup',
      '/api/lookup?lat=59',
      '/api/lookup?lat=&lon=15',
      '/api/lookup?lat=91&lon=15',
      '/api/lookup?lat=59&lon=181',
      '/api/lookup?lat=abc&lon=15',
      '/api/lookup?lat=59&lon=15&accuracy=-1',
      '/api/lookup?lat=59&lon=15&accuracy=100001',
      '/api/lookup?lat=59&lon=15&speed=-2',
      '/api/lookup?lat=59&lon=15&heading=1000'
    ];
    for (const path of invalid) {
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 400, path);
      const body = await res.json();
      assert.equal(body.error.code, 'invalid_position', path);
      assert.equal(typeof body.error.message, 'string');
    }
    assert.equal(stub.calls.lookup.length, 0);
  });
});

test('/api/lookup stödjer HEAD utan kropp', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const res = await fetch(`${base}/api/lookup?lat=59&lon=15`, { method: 'HEAD' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(await res.text(), '');
  });
});

test('/api/place hanterar giltiga, ogiltiga och saknade platser', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const ok = await fetch(`${base}/api/place?id=507810`);
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).card.title, 'Testplatsen');
    assert.deepEqual(stub.calls.getPlace, [507810]);

    for (const path of ['/api/place', '/api/place?id=', '/api/place?id=abc', '/api/place?id=12345678901', '/api/place?id=-1']) {
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 400, path);
      const body = await res.json();
      assert.equal(body.error.code, 'invalid_id', path);
    }

    stub.state.placeResult = null;
    const missing = await fetch(`${base}/api/place?id=999`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, 'not_found');

    stub.state.throwPlace = new SourceError('wikipedia', 'http_error', 'nere');
    const failed = await fetch(`${base}/api/place?id=999`);
    assert.equal(failed.status, 502);
    const failedBody = await failed.json();
    assert.equal(failedBody.error.code, 'source_error');
    assert.equal(failedBody.error.message, 'Kunde inte hämta platsen just nu. Försök igen.');

    stub.state.throwPlace = new Error('oönskat fel');
    const crash = await fetch(`${base}/api/place?id=999`);
    assert.equal(crash.status, 500);
    const crashBody = await crash.json();
    assert.equal(crashBody.error.code, 'internal_error');
    assert.equal(crashBody.error.message, 'Något gick fel. Försök igen.');
  });
});

test('/api/place med API-fel från lookup-tjänsten blir 502', async () => {
  const stub = makeStubService();
  stub.state.throwLookup = new SourceError('wikipedia', 'http_error', 'nere');
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const res = await fetch(`${base}/api/lookup?lat=59&lon=15`);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error.code, 'source_error');
  });
});

test('okända API-sökvägar och statiska filer ger 404', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const api = await fetch(`${base}/api/nope`);
    assert.equal(api.status, 404);
    assert.match(api.headers.get('content-type'), /application\/json/);
    assert.equal((await api.json()).error.code, 'not_found');

    const static404 = await fetch(`${base}/finns-inte.html`);
    assert.equal(static404.status, 404);
    assert.match(static404.headers.get('content-type'), /text\/plain; charset=utf-8/);
    assert.equal(await static404.text(), 'Sidan hittades inte.');
  });
});

test('andra HTTP-metoder än GET och HEAD ger 405 med Allow', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await fetch(`${base}/api/lookup?lat=59&lon=15`, { method });
      assert.equal(res.status, 405, method);
      assert.equal(res.headers.get('allow'), 'GET, HEAD');
      const body = await res.json();
      assert.equal(body.error.code, 'method_not_allowed');
    }
  });
});

test('path traversal och dolda filer blockeras', async () => {
  const stub = makeStubService();
  const { app } = makeApp({ service: stub.service });
  await withApp(app, async (base) => {
    const attempts = [
      '/..%2fpackage.json',
      '/js/..%2f..%2fpackage.json',
      '/%2e%2e/package.json',
      '/....//package.json',
      '/.env',
      '/.git/config',
      '/%00',
      '/%ZZ'
    ];
    for (const attempt of attempts) {
      const res = await fetch(`${base}${attempt}`);
      assert.ok([400, 404].includes(res.status), `${attempt} gav ${res.status}`);
      const text = await res.text();
      assert.doesNotMatch(text, /"devDependencies"|"name":\s*"vagkanten"/, attempt);
    }
  });
});

test('demoläge ger fungerande svar för Sverige, Åland, områdeskort och fel', async () => {
  const sources = createDemoSources();
  const lookupService = createLookupService({ sources, now: () => NOW, demo: true });
  const { app, logs } = makeApp({ service: lookupService, demo: true });

  await withApp(app, async (base) => {
    const vingaker = await (await fetch(`${base}/api/lookup?lat=59.0433&lon=15.8733&accuracy=10`)).json();
    assert.equal(vingaker.selection, 'object');
    assert.equal(vingaker.meta.demo, true);
    assert.equal(vingaker.card.title, 'Vingåker');
    assert.equal(vingaker.anchor.locality, 'Vingåker');
    assert.equal(vingaker.anchorSource.id, 'osm');
    assert.equal(vingaker.candidates.length, 4);
    assert.equal(vingaker.showCandidates, true);

    const aland = await (await fetch(`${base}/api/lookup?lat=60.2333&lon=20.08&accuracy=5`)).json();
    assert.equal(aland.selection, 'object');
    assert.equal(aland.card.title, 'Kastelholms slott');
    assert.equal(aland.anchor.isAland, true);
    assert.equal(aland.anchor.region, 'Åland');
    assert.equal(aland.showCandidates, false);

    const area = await (await fetch(`${base}/api/lookup?lat=57.6&lon=14.15&accuracy=20`)).json();
    assert.equal(area.selection, 'area');
    assert.equal(area.card.type, 'area');
    assert.equal(area.card.title, 'Vaggeryd');

    const none = await (await fetch(`${base}/api/lookup?lat=62.2&lon=15.3`)).json();
    assert.equal(none.selection, 'none');
    assert.equal(none.card, null);
    assert.ok(none.meta.failedSources.includes('geocoder'));

    const unsupported = await (await fetch(`${base}/api/lookup?lat=55.6761&lon=12.5683`)).json();
    assert.equal(unsupported.selection, 'unsupported');
    assert.equal(unsupported.message, 'Vägkanten täcker Sverige och Åland.');

    const far = await (await fetch(`${base}/api/lookup?lat=48.8566&lon=2.3522`)).json();
    assert.equal(far.selection, 'unsupported');

    const place = await (await fetch(`${base}/api/place?id=507810`)).json();
    assert.equal(place.card.title, 'Skräddartorget');
    assert.equal(place.meta.demo, true);

    const place404 = await fetch(`${base}/api/place?id=999999`);
    assert.equal(place404.status, 404);

    await new Promise((resolve) => setTimeout(resolve, 20));
    // Loggen får aldrig innehålla position eller query-strängar.
    assert.doesNotMatch(logs.join('\n'), /lat=|lon=|59\.04|60\.23/);
    assert.doesNotMatch(logs.join('\n'), /GET \/api\/lookup\?/);
  });
});
