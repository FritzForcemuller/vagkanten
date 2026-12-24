import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNutidLines, createWikidataSource } from '../server/sources/wikidata.js';
import { SourceError } from '../server/errors.js';

const NOW = new Date('2026-12-23T12:00:00Z');

function claim(id, rank = 'normal') {
  return { rank, mainsnak: { datavalue: { value: { id } } } };
}

function population(amount, year, rank = 'normal') {
  return {
    rank,
    mainsnak: { datavalue: { value: { amount } } },
    qualifiers: year ? { P585: [{ datavalue: { value: { time: `+${year}-00-00T00:00:00Z` } } }] } : {}
  };
}

function normalizeSpaces(text) {
  return text.replace(/[\s\u00a0\u202f]+/g, ' ');
}

test('buildNutidLines bygger typrad från P31 med svenska etiketter', () => {
  const claims = {
    P31: [claim('Q1'), claim('Qbad', 'deprecated'), claim('Q2', 'preferred')]
  };
  const labels = { Q1: 'ort', Q2: 'tätort i Sverige' };
  const lines = buildNutidLines(claims, (id) => labels[id] || null, { now: NOW });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Typ: tätort i Sverige, ort');
  assert.equal(lines[0].sourceId, 'wikidata');
  assert.equal(lines[0].date, '2026-12-23');
});

test('buildNutidLines hoppar över P31 utan etikett och kapar till tre etiketter', () => {
  const claims = { P31: [claim('Q1'), claim('Q2'), claim('Q3'), claim('Q4')] };
  const labels = { Q2: 'kyrka', Q3: 'museum', Q4: 'byggnad' };
  const lines = buildNutidLines(claims, (id) => labels[id] || null, { now: NOW });
  assert.equal(lines[0].text, 'Typ: kyrka, museum, byggnad');

  assert.deepEqual(buildNutidLines({ P31: [claim('Q1')] }, () => null, { now: NOW }), []);
});

test('buildNutidLines tar med färsk folkmängd men inte gammal', () => {
  const claims = {
    P31: [claim('Q1')],
    P1082: [population('+4291', 1960), population('+5000', 2023)]
  };
  const lines = buildNutidLines(claims, () => 'tätort', { now: NOW });
  assert.equal(lines.length, 2);
  assert.equal(normalizeSpaces(lines[1].text), 'Folkmängd: 5 000 (2023)');

  const old = buildNutidLines({ P1082: [population('+4291', 1960)] }, () => null, { now: NOW });
  assert.deepEqual(old, [], 'folkmängd från 1960 är inte nutid');

  const noDate = buildNutidLines({ P1082: [population('+1000', null)] }, () => null, { now: NOW });
  assert.deepEqual(noDate, []);

  const future = buildNutidLines({ P1082: [population('+9999', 2030)] }, () => null, { now: NOW });
  assert.deepEqual(future, []);
});

test('buildNutidLines väljer senaste året och respekterar preferred rank', () => {
  const claims = {
    P1082: [population('+1000', 2018, 'normal'), population('+1200', 2020, 'normal'), population('+1100', 2019, 'normal')]
  };
  const lines = buildNutidLines(claims, () => null, { now: NOW });
  assert.equal(normalizeSpaces(lines[0].text), 'Folkmängd: 1 200 (2020)');

  const preferred = {
    P1082: [population('+1000', 2018, 'preferred'), population('+1500', 2024, 'normal')]
  };
  const preferredLines = buildNutidLines(preferred, () => null, { now: NOW });
  assert.equal(normalizeSpaces(preferredLines[0].text), 'Folkmängd: 1 000 (2018)');

  const deprecated = { P1082: [population('+1000', 2024, 'deprecated')] };
  assert.deepEqual(buildNutidLines(deprecated, () => null, { now: NOW }), []);
});

test('buildNutidLines klarar saknade påståenden', () => {
  assert.deepEqual(buildNutidLines(null, () => null, { now: NOW }), []);
  assert.deepEqual(buildNutidLines({}, () => null, { now: NOW }), []);
  assert.deepEqual(buildNutidLines({ P31: [] }, () => null, { now: NOW }), []);
});

function fakeSource(entityResponses, labelResponses, calls) {
  return {
    async getJson(url) {
      calls.push(url);
      const parsed = new URL(url);
      const props = parsed.searchParams.get('props');
      const ids = parsed.searchParams.get('ids').split('|');
      if (props === 'claims') {
        const result = {};
        for (const id of ids) result[id] = entityResponses[id] ?? { missing: true };
        return { entities: result };
      }
      if (props === 'labels') {
        const result = {};
        for (const id of ids) result[id] = labelResponses[id] ?? { labels: {} };
        return { entities: result };
      }
      throw new Error(`Oväntad förfrågan: ${url}`);
    }
  };
}

test('createWikidataSource hämtar påståenden och etiketter samt cachar', async () => {
  const calls = [];
  const entityResponses = {
    Q777901: {
      claims: {
        P31: [claim('Q12813115')],
        P1082: [population('+5000', 2023)]
      }
    }
  };
  const labelResponses = {
    Q12813115: { labels: { sv: { value: 'tätort i Sverige' } } }
  };
  const { getJson } = fakeSource(entityResponses, labelResponses, calls);
  const cache = new Map();
  const cacheAdapter = { get: (k) => cache.get(k), set: (k, v) => cache.set(k, v) };
  const source = createWikidataSource({ getJson, cache: cacheAdapter });

  const first = await source.getNutid('Q777901', { now: NOW });
  assert.equal(first.qid, 'Q777901');
  assert.equal(first.lines.length, 2);
  assert.equal(first.lines[0].text, 'Typ: tätort i Sverige');
  assert.equal(normalizeSpaces(first.lines[1].text), 'Folkmängd: 5 000 (2023)');
  assert.equal(calls.length, 2);

  const second = await source.getNutid('Q777901', { now: NOW });
  assert.deepEqual(second, first);
  assert.equal(calls.length, 2, 'andra anropet ska komma från cache');
});

test('createWikidataSource använder engelsk etikett som reserv och hanterar saknade entiteter', async () => {
  const calls = [];
  const entityResponses = { Q1: { claims: { P31: [claim('Q5')] } } };
  const labelResponses = { Q5: { labels: { en: { value: 'church' } } } };
  const { getJson } = fakeSource(entityResponses, labelResponses, calls);
  const source = createWikidataSource({ getJson, cache: new Map() });

  const english = await source.getNutid('Q1', { now: NOW });
  assert.equal(english.lines[0].text, 'Typ: church');

  const missing = await source.getNutid('Q999', { now: NOW });
  assert.deepEqual(missing, { qid: 'Q999', lines: [] });

  const invalid = await source.getNutid('inte-ett-qid', { now: NOW });
  assert.deepEqual(invalid, { qid: null, lines: [] });
  assert.equal(calls.length, 3);
});

test('createWikidataSource kastar SourceError vid fel', async () => {
  const source = createWikidataSource({
    getJson: async () => {
      throw new Error('nere');
    },
    cache: new Map()
  });
  await assert.rejects(
    () => source.getNutid('Q1', { now: NOW }),
    (err) => err instanceof SourceError && err.source === 'wikidata' && err.code === 'http_error'
  );

  const apiErrorSource = createWikidataSource({
    getJson: async () => ({ error: { code: 'badvalue' } }),
    cache: new Map()
  });
  await assert.rejects(
    () => apiErrorSource.getNutid('Q1', { now: NOW }),
    (err) => err instanceof SourceError && err.code === 'badvalue'
  );
});
