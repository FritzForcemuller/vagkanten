/*
 * Live-smoke mot riktiga källor (Wikipedia, Wikidata, OSM Nominatim).
 * Körs manuellt: npm run smoke
 * Använder samma artiga köer och cachning som servern, men utan webbläsare.
 */
import { setTimeout as delay } from 'node:timers/promises';
import { TtlCache } from '../server/cache.js';
import { createLiveSources } from '../server/sources/live.js';
import { createLookupService } from '../server/lookup.js';

const userAgent =
  process.env.VAGKANTEN_USER_AGENT ||
  'Vagkanten/0.1 (local smoke test; see README for deployment contact)';

const cache = new TtlCache({ maxEntries: 5000 });
const sources = createLiveSources({
  userAgent,
  cache,
  fetchImpl: globalThis.fetch,
  sleep: delay
});
const lookupService = createLookupService({
  sources,
  now: () => new Date(),
  overallTimeoutMs: Number(process.env.VAGKANTEN_TIMEOUT_MS || 12000)
});

const points = [
  { name: 'Vingåker centrum', lat: 59.0433, lon: 15.8733 },
  { name: 'Vingåker landsbygd', lat: 59.055, lon: 15.9 },
  { name: 'Kastelholm, Åland', lat: 60.2326, lon: 20.0639 },
  { name: 'Mariehamn', lat: 60.0971, lon: 19.9348 },
  { name: 'Sergels torg, Stockholm', lat: 59.3326, lon: 18.0649 }
];

let failures = 0;
const results = [];

function fail(point, message) {
  failures++;
  console.log(`   ✖ ${message}`);
}

for (const point of points) {
  console.log(`\n=== ${point.name} (${point.lat}, ${point.lon})`);
  const started = Date.now();
  let result;
  try {
    result = await lookupService.lookup({ lat: point.lat, lon: point.lon, accuracyM: 15 });
  } catch (error) {
    console.log(`   ✖ kastade fel: ${error?.message || error}`);
    failures++;
    results.push({ point: point.name, ok: false, error: String(error?.message || error) });
    await delay(1200);
    continue;
  }
  const elapsed = Date.now() - started;
  const anchorText = result.anchor
    ? [result.anchor.locality, result.anchor.municipality, result.anchor.region].filter(Boolean).join(' / ')
    : '(inget ankare)';
  console.log(
    `   ${result.selection} · ${elapsed} ms · ankare: ${anchorText} · felkällor: ${
      result.meta.failedSources.length ? result.meta.failedSources.join(', ') : 'inga'
    }`
  );
  console.log(
    `   kandidater: ${
      result.candidates.length
        ? result.candidates
            .map((candidate) => `${candidate.title} [${candidate.kindLabel}, ${Math.round(candidate.distanceM)} m]`)
            .join(' | ')
        : '(inga)'
    } · chips: ${result.showCandidates}`
  );
  if (result.card) {
    console.log(
      `   kort: "${result.card.title}" (${result.card.kindLabel}) · historik: ${
        result.card.history.short.length
      } meningar · nutid: ${result.card.today.map((line) => line.text).join(' ; ') || '(inga rader)'}`
    );
    console.log(
      `   källor: ${result.card.sources.map((source) => `${source.name} (${source.license})`).join(', ') || '(inga)'}`
    );
    if (result.card.history.short.length > 0) {
      console.log(`   historia: ${result.card.history.short.slice(0, 2).join(' ')}`);
    }
  } else {
    console.log(`   kort: (inget) – ${result.message || ''}`);
  }

  let ok = true;
  const problems = [];
  if (result.selection === 'none' || result.selection === 'unsupported') {
    ok = false;
    problems.push(`selektion ${result.selection}`);
  }
  if (!result.anchor) {
    ok = false;
    problems.push('saknar ankare');
  }
  if (!result.card) {
    ok = false;
    problems.push('saknar kort');
  }
  if (result.anchor && result.selection === 'object' && !result.anchorSource) {
    ok = false;
    problems.push('saknar anchorSource');
  }
  if (result.meta.failedSources.length > 0) {
    ok = false;
    problems.push(`felkällor: ${result.meta.failedSources.join(', ')}`);
  }
  if (result.card && result.card.type === 'place' && result.card.sources.length === 0) {
    ok = false;
    problems.push('platskort utan källor');
  }
  if (result.card && result.card.type === 'place' && result.card.history.short.length === 0) {
    ok = false;
    problems.push('platskort utan historik');
  }
  if (!ok) fail(point, problems.join('; '));
  else console.log('   ✔');

  results.push({
    point: point.name,
    ok,
    selection: result.selection,
    elapsedMs: elapsed,
    anchor: result.anchor,
    candidates: result.candidates.map((candidate) => candidate.title),
    card: result.card ? { title: result.card.title, kind: result.card.kind, type: result.card.type } : null,
    failedSources: result.meta.failedSources
  });

  await delay(1200);
}

console.log('\n=== Sammanfattning');
for (const result of results) {
  console.log(`  ${result.ok ? '✔' : '✖'} ${result.point}: ${result.selection || result.error} ${result.elapsedMs ? `${result.elapsedMs} ms` : ''} ${result.card ? `– ${result.card.title}` : ''}`);
}
if (failures > 0) {
  console.log(`\n${failures} kontroll(er) misslyckades.`);
  process.exitCode = 1;
} else {
  console.log('\nAlla live-kontroller lyckades.');
}
