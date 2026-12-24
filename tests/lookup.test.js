import test from 'node:test';
import assert from 'node:assert/strict';
import { createLookupService, finalizeAnchor, mergeGeosearch, areaTitles, isDisambiguationPage, isInServiceBox } from '../server/lookup.js';
import { SourceError } from '../server/errors.js';
import { dateInStockholm } from '../server/dates.js';

const NOW = new Date('2026-12-23T12:00:00Z');

const VINGAKER_ANCHOR = {
  locality: 'Vingåker',
  municipality: 'Vingåkers kommun',
  region: 'Södermanlands län',
  country: 'Sverige',
  isAland: false,
  lat: 59.043147,
  lon: 15.8724376
};

const ALAND_ANCHOR = {
  locality: 'Sund',
  municipality: 'Sund',
  region: 'Åland',
  country: 'Åland',
  isAland: true,
  lat: 60.253,
  lon: 20.1199
};

function page(pageid, title, lat, lon, categories, length, wikibaseItem = null, lastRevision = null) {
  return { pageid, title, lat, lon, categories, length, wikibaseItem, lastRevision };
}

const PAGES = new Map([
  [75861, page(75861, 'Vingåker', 59.04388889, 15.8725, ['Tätorter i Sverige', 'Orter i Vingåkers kommun'], 5000, 'Q777901', '2025-10-01T09:00:00Z')],
  [507810, page(507810, 'Skräddartorget', 59.04305556, 15.87294444, ['Torg i Sverige'], 1200, 'Q10670633', '2025-11-20T10:00:00Z')],
  [9007442, page(9007442, 'Vingåkers station', 59.042092, 15.874165, ['Järnvägsstationer i Sverige'], 900, null, '2025-08-15T12:00:00Z')],
  [377557, page(377557, 'Sävstaholms slott', 59.048, 15.88, ['Slott i Södermanland'], 2500, null, '2025-09-01T08:00:00Z')],
  [507798, page(507798, 'Västra Vingåkers kyrka', 59.033, 15.8775, ['Kyrkor i Södermanlands län'], 3000, null, '2025-07-10T11:00:00Z')],
  [1368454, page(1368454, 'Västra Vingåkers församling', 59.033, 15.8775, ['Svenska kyrkans församlingar'], 800)]
]);

const EXTRACT_VINGAKER =
  'Vingåker är en tätort i Södermanland och centralort i Vingåkers kommun, Södermanlands län. Vingåkersån flyter genom Vingåker. Orten växte fram efter att Västra stambanan öppnades 1862. Vingåkers station ligger i ortens centrala del. I dag är Vingåker en handels- och pendlarort.';
const EXTRACT_TORG = 'Skräddartorget är ett torg i centrala Vingåker i Sörmland. Torget ligger nära Vingåkers station. Här finns butiker och serveringar. Torget är en mötesplats i Vingåker.';

const EXTRACTS = new Map([
  [75861, EXTRACT_VINGAKER],
  [507810, EXTRACT_TORG],
  [9007442, 'Vingåkers station är en järnvägsstation i Vingåker. Stationen ligger vid Västra stambanan. Stationshuset är en del av ortens järnvägsmiljö.'],
  [377557, 'Sävstaholms slott är ett slott i Vingåkers kommun. Slottet har en lång historia.'],
  [507798, 'Västra Vingåkers kyrka är en kyrkobyggnad i Vingåkers kommun.'],
  [1368454, 'Västra Vingåkers församling var en församling.']
]);

const NUTID = new Map([
  ['Q777901', ['Typ: tätort i Sverige']],
  ['Q10670633', ['Typ: torg']]
]);

const GEO_300 = [
  { pageid: 75861, title: 'Vingåker', lat: 59.04388889, lon: 15.8725 },
  { pageid: 507810, title: 'Skräddartorget', lat: 59.04305556, lon: 15.87294444 },
  { pageid: 9007442, title: 'Vingåkers station', lat: 59.042092, lon: 15.874165 }
];
const GEO_2000_EXTRA = [
  { pageid: 377557, title: 'Sävstaholms slott', lat: 59.048, lon: 15.88 },
  { pageid: 507798, title: 'Västra Vingåkers kyrka', lat: 59.033, lon: 15.8775 },
  { pageid: 1368454, title: 'Västra Vingåkers församling', lat: 59.033, lon: 15.8775 }
];

function fixtureSources(options = {}) {
  const calls = [];
  const errors = options.errors || {};
  const pages = options.pages || PAGES;
  const extracts = options.extracts || EXTRACTS;
  const titles = options.titles || new Map();
  const nutid = options.nutid || NUTID;

  const sources = {
    geocoder: {
      async reverse(lat, lon, opts) {
        calls.push(['geocoder', lat, lon, Boolean(opts?.signal)]);
        if (errors.geocoder) throw new SourceError('geocoder', 'unavailable', 'Geokodning nere');
        if (options.geocoder) return options.geocoder(lat, lon, opts);
        return { supported: true, anchor: VINGAKER_ANCHOR };
      }
    },
    wikipedia: {
      async geosearch(lat, lon, radiusM, limit, opts) {
        calls.push(['geosearch', radiusM, limit, Boolean(opts?.signal)]);
        if (errors.geosearch) throw new SourceError('wikipedia', 'cirrussearch-too-busy-error', 'Upptagen');
        if (options.geosearch) return options.geosearch(lat, lon, radiusM, limit);
        return radiusM <= 300 ? GEO_300 : [...GEO_300, ...GEO_2000_EXTRA];
      },
      async getPagesByIds(ids, opts) {
        calls.push(['pages', [...ids], Boolean(opts?.signal)]);
        if (errors.pages) throw new SourceError('wikipedia', 'http_error', 'Nere');
        return ids.map((id) => pages.get(Number(id))).filter(Boolean);
      },
      async getPageMetaByTitle(title, opts) {
        calls.push(['title', title, Boolean(opts?.signal)]);
        if (errors.title) throw new SourceError('wikipedia', 'http_error', 'Nere');
        return titles.get(String(title).trim().toLowerCase()) || null;
      },
      async getExtract(pageid, opts) {
        calls.push(['extract', Number(pageid), Boolean(opts?.signal)]);
        if (errors.extract) throw new SourceError('wikipedia', 'http_error', 'Nere');
        return extracts.has(Number(pageid)) ? extracts.get(Number(pageid)) : null;
      }
    },
    wikidata: {
      async getNutid(qid, opt = {}) {
        calls.push(['nutid', qid, Boolean(opt?.signal)]);
        if (errors.wikidata) throw new SourceError('wikidata', 'http_error', 'Nere');
        const texts = nutid.get(qid) || [];
        const date = dateInStockholm(opt.now || NOW);
        return { qid, lines: texts.map((text) => ({ text, sourceId: 'wikidata', date })) };
      }
    }
  };
  return { sources, calls };
}

function service(options = {}, serviceOptions = {}) {
  const { sources, calls } = fixtureSources(options);
  const svc = createLookupService({ sources, now: () => NOW, ...serviceOptions });
  return { svc, calls };
}

test('isInServiceBox täcker Sverige och Åland men inte övriga världen', () => {
  assert.equal(isInServiceBox(59.0433, 15.8733), true);
  assert.equal(isInServiceBox(60.2326, 20.0639), true);
  assert.equal(isInServiceBox(55.6761, 12.5683), true, 'Köpenhamn ligger inom den grova rutan – avgörs av geokodningen');
  assert.equal(isInServiceBox(48.8566, 2.3522), false);
  assert.equal(isInServiceBox(NaN, 15), false);
  assert.equal(isInServiceBox(59, null), false);
});

test('finalizeAnchor lägger till avstånd, bäring och ungefärlighet', () => {
  const anchor = finalizeAnchor(VINGAKER_ANCHOR, { lat: 59.0433, lon: 15.8733, accuracyM: 15 });
  assert.equal(anchor.locality, 'Vingåker');
  assert.equal(anchor.isAland, false);
  assert.ok(anchor.distanceM > 40 && anchor.distanceM < 60, `avstånd ${anchor.distanceM}`);
  assert.ok(anchor.bearing > 240 && anchor.bearing < 260, `bäring ${anchor.bearing}`);
  assert.equal(anchor.isApproximate, false);

  const approximate = finalizeAnchor(VINGAKER_ANCHOR, { lat: 59.0433, lon: 15.8733, accuracyM: 250 });
  assert.equal(approximate.isApproximate, true);

  const noPoint = finalizeAnchor({ ...VINGAKER_ANCHOR, lat: null, lon: null }, { lat: 59, lon: 15 });
  assert.equal(noPoint.distanceM, null);
  assert.equal(noPoint.bearing, null);
  assert.equal(noPoint.lat, null);

  assert.equal(finalizeAnchor(null, { lat: 59, lon: 15 }), null);
});

test('mergeGeosearch tar bort dubbletter och sorterar efter avstånd', () => {
  const merged = mergeGeosearch(
    [
      [
        { pageid: 1, title: 'A', lat: 59.05, lon: 15.8733 },
        { pageid: 2, title: 'B', lat: 59.0433, lon: 15.86 }
      ],
      [
        { pageid: 2, title: 'B', lat: 59.0434, lon: 15.8733 },
        { pageid: 3, title: 'C', lat: 59.0433, lon: 15.8733 }
      ]
    ],
    59.0433,
    15.8733
  );
  assert.deepEqual(merged.map((item) => item.pageid), [3, 2, 1]);
  assert.equal(merged.length, 3);
  assert.equal(merged[1].lat, 59.0434, 'närmaste varianten av dubbletten behålls');
});

test('areaTitles föreslår rimliga artikeltitlar i prioritetsordning', () => {
  assert.deepEqual(areaTitles(VINGAKER_ANCHOR), ['Vingåker', 'Vingåkers kommun', 'Södermanlands län']);
  assert.deepEqual(areaTitles(ALAND_ANCHOR), ['Sund', 'Sund, Åland', 'Åland']);
  assert.deepEqual(areaTitles({ ...ALAND_ANCHOR, locality: 'Mariehamn', municipality: 'Mariehamn' }), ['Mariehamn', 'Mariehamn, Åland', 'Åland']);
  assert.deepEqual(areaTitles(null), []);
  assert.deepEqual(areaTitles({ locality: '', municipality: 'Vingåkers kommun', region: null, isAland: false }), ['Vingåkers kommun']);
});

test('isDisambiguationPage känner igen vägvisningssidor', () => {
  assert.equal(isDisambiguationPage({ title: 'Sund', categories: ['Wikipedia:Vägvisningssidor'] }), true);
  assert.equal(isDisambiguationPage({ title: 'Sund (olika betydelser)', categories: [] }), true);
  assert.equal(isDisambiguationPage({ title: 'Sund, Åland', categories: ['Ålands kommuner'] }), false);
  assert.equal(isDisambiguationPage(null), true);
});

test('lookup ger ett fullt platskort med kandidater och källor', async () => {
  const { svc, calls } = service();
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733, accuracyM: 15, heading: null });

  assert.equal(result.selection, 'object');
  assert.equal(result.message, null);
  assert.equal(result.anchor.locality, 'Vingåker');
  assert.equal(result.anchor.municipality, 'Vingåkers kommun');
  assert.equal(result.anchor.region, 'Södermanlands län');
  assert.equal(result.anchor.isApproximate, false);
  assert.ok(Number.isFinite(result.anchor.distanceM));
  assert.equal(result.anchorSource.id, 'osm');
  assert.equal(result.anchorSource.attribution, '© OpenStreetMap contributors');

  assert.deepEqual(result.candidates.map((c) => c.id), ['75861', '507810', '9007442', '377557']);
  assert.deepEqual(result.candidates.map((c) => c.title), ['Vingåker', 'Skräddartorget', 'Vingåkers station', 'Sävstaholms slott']);
  assert.equal(result.showCandidates, true);
  for (const candidate of result.candidates) {
    assert.deepEqual(Object.keys(candidate).sort(), ['bearing', 'distanceM', 'id', 'kind', 'kindLabel', 'title']);
  }

  assert.equal(result.card.id, 'page:75861');
  assert.equal(result.card.title, 'Vingåker');
  assert.equal(result.card.kind, 'ort');
  assert.equal(result.card.history.short.length, 4);
  assert.ok(result.card.history.long);
  assert.equal(result.card.history.updatedAt, '2025-10-01');
  assert.deepEqual(result.card.today, [{ text: 'Typ: tätort i Sverige', sourceId: 'wikidata', date: '2026-12-23' }]);
  assert.deepEqual(result.card.sources.map((s) => s.id), ['wikipedia', 'wikidata']);

  assert.equal(result.meta.fetchedAt, NOW.toISOString());
  assert.deepEqual(result.meta.failedSources, []);
  assert.equal(result.meta.partial, false);
  assert.equal(result.meta.aiSummarized, false);
  assert.equal(result.meta.demo, undefined);

  // Ett enda geosök på 2000 m används; rankningen avgör vad som är nära nog.
  assert.deepEqual(calls.filter((c) => c[0] === 'geosearch').map((c) => c[1]), [2000]);
  assert.equal(calls.filter((c) => c[0] === 'geocoder').length, 1);
  assert.equal(calls.filter((c) => c[0] === 'extract').length, 1);
  assert.equal(calls.filter((c) => c[0] === 'nutid').length, 1);
  // Alla källanrop fick en signal från tidsgränsen.
  assert.ok(calls.every((c) => c[c.length - 1] === true));
});

test('lookup gör ett enda geosök och visar flera kandidater i tät miljö', async () => {
  const dense = Array.from({ length: 21 }, (_, index) => ({
    pageid: 1000 + index,
    title: `Plats ${index}`,
    lat: 59.0433 + index * 0.0001,
    lon: 15.8733
  }));
  const pages = new Map(
    dense.map((item, index) =>
      [item.pageid, page(item.pageid, item.title, item.lat, item.lon, ['Kyrkor i Södermanlands län'], 1000 + index)]
    )
  );
  const { svc, calls } = service({
    geosearch: () => dense,
    pages,
    extracts: new Map([[1000, 'En kyrka. Andra meningen.']])
  });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'object');
  assert.deepEqual(calls.filter((c) => c[0] === 'geosearch').map((c) => c[1]), [2000]);
  assert.equal(result.candidates.length, 4);
  assert.equal(result.showCandidates, true);
});

test('lookup visar inte chips när ett objekt är dominant', async () => {
  const { svc } = service({
    geosearch: () => [{ pageid: 507798, title: 'Västra Vingåkers kyrka', lat: 59.033, lon: 15.8775 }]
  });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'object');
  assert.equal(result.candidates.length, 1);
  assert.equal(result.showCandidates, false);
  assert.equal(result.card.title, 'Västra Vingåkers kyrka');
  assert.equal(result.card.kind, 'kyrka');
});

test('lookup ger områdeskort när inget objekt hittas', async () => {
  const titles = new Map([
    ['vingåker', page(75861, 'Vingåker', 59.04388889, 15.8725, ['Tätorter i Sverige'], 5000, 'Q777901', '2025-10-01T09:00:00Z')]
  ]);
  const { svc } = service({
    geosearch: () => [],
    titles
  });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'area');
  assert.deepEqual(result.candidates, []);
  assert.equal(result.showCandidates, false);
  assert.equal(result.card.type, 'area');
  assert.equal(result.card.kind, 'omrade');
  assert.equal(result.card.kindLabel, 'Område');
  assert.equal(result.card.title, 'Vingåker');
  assert.equal(result.card.id, 'area:75861');
  assert.equal(result.card.history.short.length > 0, true);
  assert.equal(result.anchorSource.id, 'osm');
  assert.deepEqual(result.meta.failedSources, []);
});

test('lookup hoppar över vägvisningssida och använder kommunsida på Åland', async () => {
  const titles = new Map([
    ['sund', { pageid: 1, title: 'Sund', lat: null, lon: null, categories: ['Wikipedia:Vägvisningssidor'], length: 100, wikibaseItem: null, lastRevision: null }],
    [
      'sund, åland',
      page(166894, 'Sund, Åland', 60.25, 20.1167, ['Orter i svenska Finland', 'Sunds kommun', 'Ålands kommuner'], 2500, 'Q176201', '2025-01-15T08:00:00Z')
    ]
  ]);
  const extracts = new Map([[166894, 'Sund är en kommun på Åland i Finland. Den ligger i nordost på den åländska huvudön.']]);
  const nutid = new Map([['Q176201', ['Typ: kommun']]]);
  const { svc } = service({
    geocoder: async () => ({ supported: true, anchor: ALAND_ANCHOR }),
    geosearch: () => [],
    titles,
    extracts,
    nutid
  });
  const result = await svc.lookup({ lat: 60.2326, lon: 20.0639 });
  assert.equal(result.selection, 'area');
  assert.equal(result.card.type, 'area');
  assert.equal(result.card.title, 'Sund, Åland');
  assert.equal(result.card.history.short[0], 'Sund är en kommun på Åland i Finland.');
  assert.equal(result.card.today[0].text, 'Typ: kommun');
  assert.equal(result.anchor.isAland, true);
  assert.equal(result.anchor.region, 'Åland');
});

test('lookup ger områdeskort med bara ankare när ingen sida finns', async () => {
  const { svc } = service({ geosearch: () => [], titles: new Map() });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'area');
  assert.equal(result.card.title, 'Vingåker');
  assert.equal(result.card.type, 'area');
  assert.deepEqual(result.card.history.short, []);
  assert.deepEqual(result.card.today, []);
  assert.deepEqual(result.card.sources, []);
});

test('lookup hanterar att geokodningen misslyckas men platssökningen fungerar', async () => {
  const { svc } = service({
    errors: { geocoder: true },
    geosearch: () => [{ pageid: 507810, title: 'Skräddartorget', lat: 59.04305556, lon: 15.87294444 }]
  });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'object');
  assert.equal(result.anchor, null);
  assert.equal(result.anchorSource, null);
  assert.equal(result.card.title, 'Skräddartorget');
  assert.deepEqual(result.meta.failedSources, ['geocoder']);
  assert.equal(result.meta.partial, true);
});

test('lookup ger selection none när både geokodning och sökning misslyckas', async () => {
  const { svc } = service({ errors: { geocoder: true, geosearch: true } });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'none');
  assert.equal(result.card, null);
  assert.equal(result.anchor, null);
  assert.match(result.message, /Kunde inte hämta/);
  assert.deepEqual(result.meta.failedSources.sort(), ['geocoder', 'wikipedia-geosearch']);
  assert.equal(result.meta.partial, true);
});

test('lookup avvisar platser utanför den grova rutten utan källanrop', async () => {
  const { svc, calls } = service();
  const result = await svc.lookup({ lat: 48.8566, lon: 2.3522 });
  assert.equal(result.selection, 'unsupported');
  assert.equal(result.card, null);
  assert.equal(result.message, 'Vägkanten täcker Sverige och Åland.');
  assert.deepEqual(result.meta.failedSources, []);
  assert.equal(calls.length, 0);
});

test('lookup avvisar platser som geokodningen säger ligger utanför', async () => {
  const { svc } = service({
    geocoder: async () => ({ supported: false, countryCode: 'dk', anchor: null }),
    geosearch: () => []
  });
  const result = await svc.lookup({ lat: 55.6761, lon: 12.5683 });
  assert.equal(result.selection, 'unsupported');
  assert.equal(result.card, null);
  assert.deepEqual(result.meta.failedSources, []);
});

test('lookup faller tillbaka på områdeskort när sidhämtningen misslyckas', async () => {
  const titles = new Map([
    ['vingåker', page(75861, 'Vingåker', 59.04388889, 15.8725, ['Tätorter i Sverige'], 5000, 'Q777901', '2025-10-01T09:00:00Z')]
  ]);
  const { svc } = service({ errors: { pages: true }, titles });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'area');
  assert.equal(result.card.type, 'area');
  assert.deepEqual(result.meta.failedSources, ['wikipedia-pages']);
  assert.equal(result.meta.partial, true);
});

test('lookup markerar delvisa svar när utdrag eller Wikidata misslyckas', async () => {
  const { svc } = service({ errors: { extract: true } });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.selection, 'object');
  assert.deepEqual(result.card.history.short, []);
  assert.deepEqual(result.card.history.long, null);
  assert.deepEqual(result.card.today, [{ text: 'Typ: tätort i Sverige', sourceId: 'wikidata', date: '2026-12-23' }]);
  assert.ok(result.meta.failedSources.includes('wikipedia-extract'));
  assert.equal(result.meta.partial, true);

  const { svc: svc2 } = service({ errors: { wikidata: true } });
  const result2 = await svc2.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result2.selection, 'object');
  assert.equal(result2.card.history.short.length, 4);
  assert.deepEqual(result2.card.today, []);
  assert.ok(result2.meta.failedSources.includes('wikidata'));
  assert.deepEqual(result2.card.sources.map((s) => s.id), ['wikipedia']);
});

test('lookup respekterar tidsgränsen och ger ett ärligt svar', async () => {
  const hangUntilAbort = (source) =>
    (...args) => {
      const options = args[args.length - 1] || {};
      const signal = options.signal;
      return new Promise((resolve, reject) => {
        if (signal?.aborted) {
          reject(new SourceError(source, 'aborted', 'Avbrutet'));
          return;
        }
        signal?.addEventListener('abort', () => reject(new SourceError(source, 'aborted', 'Avbrutet')), { once: true });
      });
    };
  const hangingSources = {
    geocoder: { reverse: hangUntilAbort('geocoder') },
    wikipedia: {
      geosearch: hangUntilAbort('wikipedia'),
      getPagesByIds: async () => [],
      getPageMetaByTitle: async () => null,
      getExtract: async () => null
    },
    wikidata: { getNutid: async () => ({ qid: null, lines: [] }) }
  };
  const hanging = createLookupService({ sources: hangingSources, now: () => NOW, overallTimeoutMs: 25 });
  const start = Date.now();
  const result = await hanging.lookup({ lat: 59.0433, lon: 15.8733 });
  const elapsed = Date.now() - start;
  assert.equal(result.selection, 'none');
  assert.ok(elapsed < 1000, `tog ${elapsed} ms`);
  assert.ok(result.meta.failedSources.includes('geocoder'));
  assert.ok(result.meta.failedSources.includes('wikipedia-geosearch'));
});

test('getPlace hämtar ett kort för en sidid och cachar källor', async () => {
  const { svc, calls } = service();
  const first = await svc.getPlace(507810);
  assert.equal(first.card.id, 'page:507810');
  assert.equal(first.card.title, 'Skräddartorget');
  assert.equal(first.card.kind, 'torg');
  assert.equal(first.card.today[0].text, 'Typ: torg');
  assert.deepEqual(first.meta.failedSources, []);
  assert.equal(first.meta.partial, false);
  assert.equal(first.meta.fetchedAt, NOW.toISOString());
  assert.ok(Number.isFinite(first.meta.latencyMs));
  assert.equal(calls[0][0], 'pages');

  assert.equal(await svc.getPlace(999999), null);
});

test('getPlace kastar SourceError när sidhämtningen misslyckas', async () => {
  const { svc } = service({ errors: { pages: true } });
  await assert.rejects(
    () => svc.getPlace(507810),
    (err) => err instanceof SourceError && err.source === 'wikipedia' && /Kunde inte hämta platsen/.test(err.message)
  );
});

test('getPlace returnerar delvis kort när utdrag saknas', async () => {
  const { svc } = service({ errors: { extract: true } });
  const result = await svc.getPlace(507810);
  assert.equal(result.card.title, 'Skräddartorget');
  assert.deepEqual(result.card.history.short, []);
  assert.ok(result.meta.failedSources.includes('wikipedia-extract'));
  assert.equal(result.meta.partial, true);
});

test('lookup använder revisionsdatum från sidextraktionen', async () => {
  const { sources } = fixtureSources();
  const originalGetExtract = sources.wikipedia.getExtract.bind(sources.wikipedia);
  sources.wikipedia.getExtract = async (pageid, opts) => {
    if (Number(pageid) === 75861) {
      return { extract: EXTRACT_VINGAKER, lastRevision: '2026-01-05T08:00:00Z' };
    }
    return originalGetExtract(pageid, opts);
  };
  const svc = createLookupService({ sources, now: () => NOW });
  const result = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(result.card.title, 'Vingåker');
  assert.equal(result.card.history.updatedAt, '2026-01-05');
});

test('getPlace använder revisionsdatum från sidextraktionen', async () => {
  const { sources } = fixtureSources();
  const originalGetExtract = sources.wikipedia.getExtract.bind(sources.wikipedia);
  sources.wikipedia.getExtract = async (pageid, opts) => {
    if (Number(pageid) === 507810) {
      return { extract: EXTRACT_TORG, lastRevision: '2026-02-03T10:00:00Z' };
    }
    return originalGetExtract(pageid, opts);
  };
  const svc = createLookupService({ sources, now: () => NOW });
  const result = await svc.getPlace(507810);
  assert.equal(result.card.title, 'Skräddartorget');
  assert.equal(result.card.history.updatedAt, '2026-02-03');
});

test('lookup och getPlace märker svar med demo när demokällor används', async () => {
  const { svc } = service({}, { demo: true });
  const lookupResult = await svc.lookup({ lat: 59.0433, lon: 15.8733 });
  assert.equal(lookupResult.meta.demo, true);
  const placeResult = await svc.getPlace(75861);
  assert.equal(placeResult.meta.demo, true);
});
