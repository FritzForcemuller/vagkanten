import test from 'node:test';
import assert from 'node:assert/strict';
import { createWikipediaSource } from '../server/sources/wikipedia.js';
import { SourceError } from '../server/errors.js';

const API_URL = 'http://wiki.test/w/api.php';

function pageResponse(overrides = {}) {
  return {
    pageid: 75861,
    title: 'Vingåker',
    length: 5000,
    coordinates: [{ lat: 59.04388889, lon: 15.8725 }],
    categories: [{ title: 'Kategori:Tätorter i Sverige' }, { title: 'Kategori:Orter i Vingåkers kommun' }],
    pageprops: { wikibase_item: 'Q777901' },
    revisions: [{ timestamp: '2025-10-01T09:00:00Z' }],
    ...overrides
  };
}

function fakeCache() {
  const store = new Map();
  return {
    get: (key) => store.get(key),
    set: (key, value) => store.set(key, value),
    _store: store
  };
}

function makeFake(handlers) {
  const calls = [];
  async function getJson(url, options) {
    calls.push({ url, options });
    const parsed = new URL(url);
    const params = Object.fromEntries(parsed.searchParams.entries());
    if (handlers.geo && params.list === 'geosearch') return handlers.geo(params, calls.length);
    if (handlers.pages && params.prop && params.prop.includes('categories')) return handlers.pages(params, calls.length);
    if (handlers.extract && params.prop && params.prop.includes('extracts')) return handlers.extract(params, calls.length);
    if (handlers.any) return handlers.any(params, calls.length);
    throw new Error(`Oväntad förfrågan: ${url}`);
  }
  return { getJson, calls };
}

test('geosearch mappar svar och cachar per koordinatruta', async () => {
  const { getJson, calls } = makeFake({
    geo: () => ({
      query: {
        geosearch: [{ pageid: 1, title: 'Kyrka', lat: 59.04, lon: 15.87, dist: 30 }]
      }
    })
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  const first = await source.geosearch(59.0433, 15.8733, 300);
  assert.deepEqual(first, [{ pageid: 1, title: 'Kyrka', lat: 59.04, lon: 15.87, dist: 30 }]);
  assert.equal(calls.length, 1);
  const params = new URL(calls[0].url).searchParams;
  assert.equal(params.get('list'), 'geosearch');
  assert.equal(params.get('gscoord'), '59.0433|15.8733');
  assert.equal(params.get('gsradius'), '300');
  assert.equal(params.get('gslimit'), '50');
  assert.equal(params.get('formatversion'), '2');

  const second = await source.geosearch(59.04331, 15.87329, 300);
  assert.deepEqual(second, first);
  assert.equal(calls.length, 1, 'andra anropet ska komma från cachen');
});

test('geosearch försöker igen vid cirrussearch-too-busy-error', async () => {
  let attempts = 0;
  const source = createWikipediaSource({
    getJson: async () => {
      attempts++;
      if (attempts === 1) return { error: { code: 'cirrussearch-too-busy-error' } };
      return { query: { geosearch: [{ pageid: 2, title: 'Torg', lat: 59.04, lon: 15.87, dist: 10 }] } };
    },
    cache: fakeCache(),
    apiUrl: API_URL,
    sleep: async () => {}
  });
  const result = await source.geosearch(59.04, 15.87, 300);
  assert.equal(result.length, 1);
  assert.equal(attempts, 2);
});

test('geosearch kastar SourceError när söket fortsätter vara upptaget', async () => {
  let attempts = 0;
  const source = createWikipediaSource({
    getJson: async () => {
      attempts++;
      return { error: { code: 'cirrussearch-too-busy-error' } };
    },
    cache: fakeCache(),
    apiUrl: API_URL,
    sleep: async () => {}
  });
  await assert.rejects(
    () => source.geosearch(59.04, 15.87, 300),
    (err) => err instanceof SourceError && err.source === 'wikipedia' && err.code === 'cirrussearch-too-busy-error'
  );
  assert.equal(attempts, 3);
});

test('geosearch kastar SourceError vid nätverksfel utan att försöka igen för mycket', async () => {
  const { getJson, calls } = makeFake({
    any: () => {
      throw Object.assign(new Error('nere'), { code: 'network' });
    }
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL, sleep: async () => {} });
  await assert.rejects(
    () => source.geosearch(59.04, 15.87, 300),
    (err) => err instanceof SourceError && err.source === 'wikipedia' && err.code === 'network'
  );
  assert.equal(calls.length, 1);
});

test('getPagesByIds mappar metadata och cachar saknade sidor', async () => {
  const { getJson, calls } = makeFake({
    pages: (params) => {
      assert.equal(params.action, 'query');
      assert.equal(params.prop, 'info|categories|pageprops|coordinates');
      assert.equal(params.cllimit, '500');
      assert.equal(params.clshow, '!hidden');
      assert.equal(params.rvprop, undefined, 'rvlimit får inte kombineras med flera pageids');
      assert.equal(params.rvlimit, undefined);
      assert.equal(params.pageids, '75861|999');
      return {
        query: {
          pages: [
            pageResponse({ revisions: [] }),
            { pageid: 999, missing: true }
          ]
        }
      };
    }
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  const pages = await source.getPagesByIds([75861, 999]);
  assert.equal(pages.length, 1);
  assert.deepEqual(pages[0], {
    pageid: 75861,
    title: 'Vingåker',
    length: 5000,
    lat: 59.04388889,
    lon: 15.8725,
    categories: ['Tätorter i Sverige', 'Orter i Vingåkers kommun'],
    wikibaseItem: 'Q777901',
    lastRevision: null
  });
  assert.equal(calls.length, 1);

  const second = await source.getPagesByIds([75861, 999]);
  assert.equal(second.length, 1);
  assert.equal(calls.length, 1, 'både träff och miss ska cachas');
});

test('getPagesByIds tål sidor utan koordinater och kategorier', async () => {
  const { getJson } = makeFake({
    pages: () => ({
      query: {
        pages: [{ pageid: 5, title: 'Utan coord', length: 10, categories: [], pageprops: {}, revisions: [] }]
      }
    })
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  const pages = await source.getPagesByIds([5]);
  assert.deepEqual(pages[0], {
    pageid: 5,
    title: 'Utan coord',
    length: 10,
    lat: null,
    lon: null,
    categories: [],
    wikibaseItem: null,
    lastRevision: null
  });
});

test('getPageMetaByTitle följer omdirigeringar och cachar missar', async () => {
  const { getJson, calls } = makeFake({
    pages: (params) => {
      assert.equal(params.titles, 'Vingåker');
      assert.equal(params.prop, 'info|categories|pageprops|coordinates|revisions');
      assert.equal(params.rvprop, 'timestamp');
      assert.equal(params.rvlimit, '1');
      assert.equal(params.redirects, '1');
      return { query: { pages: [pageResponse()] } };
    }
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  const page = await source.getPageMetaByTitle('Vingåker');
  assert.equal(page.pageid, 75861);
  assert.equal(page.title, 'Vingåker');
  assert.equal(page.lastRevision, '2025-10-01T09:00:00Z');
  assert.equal((await source.getPageMetaByTitle('Vingåker')).pageid, 75861);
  assert.equal(calls.length, 1);
});

test('getPageMetaByTitle returnerar null för saknad sida och cachar det', async () => {
  const { getJson, calls } = makeFake({
    pages: (params) => ({ query: { pages: [{ title: params.titles, missing: true }] } })
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  assert.equal(await source.getPageMetaByTitle('Finns inte'), null);
  assert.equal(await source.getPageMetaByTitle('Finns inte'), null);
  assert.equal(calls.length, 1);
  assert.equal(await source.getPageMetaByTitle(''), null);
});

test('getExtract hämtar textutdrag med rätt parametrar och cachar', async () => {
  const { getJson, calls } = makeFake({
    extract: (params) => {
      assert.equal(params.action, 'query');
      assert.equal(params.pageids, '75861');
      assert.equal(params.prop, 'extracts|revisions');
      assert.equal(params.explaintext, '1');
      assert.equal(params.exsentences, undefined, 'exsentences begränsar till intro – vi kapar själva i stället');
      assert.equal(params.exintro, undefined);
      assert.equal(params.exlimit, '1');
      assert.equal(params.rvprop, 'timestamp');
      assert.equal(params.rvlimit, '1');
      return {
        query: {
          pages: [
            {
              pageid: 75861,
              extract: 'Vingåker är en tätort.',
              revisions: [{ timestamp: '2025-10-01T09:00:00Z' }]
            }
          ]
        }
      };
    }
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  const expected = { extract: 'Vingåker är en tätort.', lastRevision: '2025-10-01T09:00:00Z' };
  assert.deepEqual(await source.getExtract(75861), expected);
  assert.deepEqual(await source.getExtract(75861), expected);
  assert.equal(calls.length, 1);
});

test('getExtract returnerar null för saknad sida och cachar även det', async () => {
  const { getJson, calls } = makeFake({
    extract: () => ({ query: { pages: [{ pageid: 5, missing: true }] } })
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  assert.equal(await source.getExtract(5), null);
  assert.equal(await source.getExtract(5), null);
  assert.equal(calls.length, 1);
  assert.equal(await source.getExtract('inte-ett-nummer'), null);
});

test('getExtract returnerar revisionsdatum även när utdraget saknas', async () => {
  const { getJson } = makeFake({
    extract: () => ({ query: { pages: [{ pageid: 5, revisions: [{ timestamp: '2025-05-01T10:00:00Z' }] }] } })
  });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  assert.deepEqual(await source.getExtract(5), { extract: null, lastRevision: '2025-05-01T10:00:00Z' });
  assert.deepEqual(await source.getExtract(5), { extract: null, lastRevision: '2025-05-01T10:00:00Z' });
});

test('getPagesByIds kastar SourceError vid API-fel', async () => {
  const { getJson } = makeFake({ any: () => ({ error: { code: 'badid' } }) });
  const source = createWikipediaSource({ getJson, cache: fakeCache(), apiUrl: API_URL });
  await assert.rejects(
    () => source.getPagesByIds([1]),
    (err) => err instanceof SourceError && err.source === 'wikipedia' && err.code === 'badid'
  );
});
