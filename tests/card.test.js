import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pageUrl,
  wikipediaSource,
  wikidataSource,
  osmSource,
  buildCardFromPage,
  buildAnchorOnlyAreaCard
} from '../server/card.js';
import { dateInStockholm } from '../server/dates.js';

const NOW = new Date('2026-12-23T12:00:00Z');

const page = {
  pageid: 75861,
  title: 'Vingåker',
  lat: 59.04388889,
  lon: 15.8725,
  categories: ['Centralorter i Södermanlands län', 'Orter i Vingåkers kommun', 'Tätorter i Sverige'],
  length: 5000,
  wikibaseItem: 'Q777901',
  lastRevision: '2025-10-01T09:00:00Z'
};

const extract =
  'Vingåker är en tätort i Södermanland och centralort i Vingåkers kommun, Södermanlands län. Vingåkersån flyter genom Vingåker. Orten växte fram efter att Västra stambanan öppnades 1862. Vingåkers station ligger i ortens centrala del. I dag är Vingåker en handels- och pendlarort.';

test('pageUrl kodar svenska tecken och mellanslag', () => {
  assert.equal(pageUrl('Vingåker'), 'https://sv.wikipedia.org/wiki/Ving%C3%A5ker');
  assert.equal(
    pageUrl('S:t Görans kyrka, Mariehamn'),
    'https://sv.wikipedia.org/wiki/S%3At_G%C3%B6rans_kyrka%2C_Mariehamn'
  );
});

test('källhjälparna har namn, länk, licens och attribution', () => {
  const wiki = wikipediaSource(page, '2026-12-23');
  assert.equal(wiki.id, 'wikipedia');
  assert.equal(wiki.name, 'Wikipedia');
  assert.equal(wiki.url, 'https://sv.wikipedia.org/wiki/Ving%C3%A5ker');
  assert.equal(wiki.license, 'CC BY-SA 4.0');
  assert.equal(wiki.licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.equal(wiki.attribution, 'Wikipedia – ”Vingåker”');

  const wd = wikidataSource('Q777901', '2026-12-23');
  assert.equal(wd.url, 'https://www.wikidata.org/wiki/Q777901');
  assert.equal(wd.license, 'CC0');
  assert.equal(wd.attribution, 'Wikidata');

  const osm = osmSource();
  assert.equal(osm.attribution, '© OpenStreetMap contributors');
  assert.equal(osm.license, 'ODbL 1.0');
  assert.equal(osm.url, 'https://www.openstreetmap.org/copyright');
});

test('buildCardFromPage bygger ett komplett platskort', () => {
  const nutid = {
    qid: 'Q777901',
    lines: [{ text: 'Typ: tätort i Sverige', sourceId: 'wikidata', date: '2026-12-23' }]
  };
  const card = buildCardFromPage({ page, extract, nutid, now: NOW });

  assert.equal(card.id, 'page:75861');
  assert.equal(card.type, 'place');
  assert.equal(card.title, 'Vingåker');
  assert.equal(card.kind, 'ort');
  assert.equal(card.kindLabel, 'Ort');
  assert.equal(card.lat, 59.04388889);
  assert.equal(card.lon, 15.8725);
  assert.equal(card.history.short.length, 4);
  assert.equal(card.history.short[0], 'Vingåker är en tätort i Södermanland och centralort i Vingåkers kommun, Södermanlands län.');
  assert.ok(card.history.long && card.history.long.includes('handels- och pendlarort'));
  assert.equal(card.history.updatedAt, '2025-10-01');
  assert.deepEqual(card.history.sources, ['wikipedia']);
  assert.deepEqual(card.today, [{ text: 'Typ: tätort i Sverige', sourceId: 'wikidata', date: '2026-12-23' }]);
  assert.deepEqual(card.practical, []);
  assert.equal(card.sources.length, 2);
  assert.deepEqual(card.sources.map((s) => s.id), ['wikipedia', 'wikidata']);
  assert.equal(card.sources[1].url, 'https://www.wikidata.org/wiki/Q777901');
  assert.equal(card.meta.fetchedAt, NOW.toISOString());
  assert.equal(card.meta.accessedAt, '2026-12-23');
  assert.equal(card.meta.aiSummarized, false);
});

test('buildCardFromPage utan historik och nutid är ärlig', () => {
  const card = buildCardFromPage({ page, extract: '', nutid: null, now: NOW });
  assert.deepEqual(card.history.short, []);
  assert.equal(card.history.long, null);
  assert.deepEqual(card.today, []);
  assert.deepEqual(card.sources.map((s) => s.id), ['wikipedia']);

  const card2 = buildCardFromPage({ page, extract: null, nutid: { qid: null, lines: [] }, now: NOW });
  assert.deepEqual(card2.history.short, []);
  assert.deepEqual(card2.today, []);
});

test('buildCardFromPage filtrerar bort tomma nutidsrader och kapar till tre', () => {
  const nutid = {
    qid: 'Q1',
    lines: [
      { text: 'Typ: kyrka', sourceId: 'wikidata', date: '2026-12-23' },
      { text: '   ', sourceId: 'wikidata', date: '2026-12-23' },
      { text: 'Folkmängd: 100 (2020)', sourceId: 'wikidata', date: '2026-12-23' },
      { text: 'Rad 3', sourceId: 'wikidata', date: '2026-12-23' },
      { text: 'Rad 4', sourceId: 'wikidata', date: '2026-12-23' }
    ]
  };
  const card = buildCardFromPage({ page: { ...page, wikibaseItem: null }, extract, nutid, now: NOW });
  assert.equal(card.today.length, 3);
  assert.deepEqual(card.today.map((line) => line.text), ['Typ: kyrka', 'Folkmängd: 100 (2020)', 'Rad 3']);
  // Wikidata-källan läggs till även om sidan saknar wikibaseItem, om raderna kommer därifrån.
  assert.deepEqual(card.sources.map((s) => s.id), ['wikipedia', 'wikidata']);
  assert.equal(card.sources[1].url, 'https://www.wikidata.org/wiki/Q1');
});

test('buildCardFromPage använder accessedAt när nutidsrad saknar datum', () => {
  const card = buildCardFromPage({
    page,
    extract,
    nutid: { qid: 'Q777901', lines: [{ text: 'Typ: tätort', sourceId: 'wikidata' }] },
    now: NOW
  });
  assert.equal(card.today[0].date, '2026-12-23');
});

test('buildCardFromPage visar senaste redigering i svensk tid', () => {
  const card = buildCardFromPage({
    page: { ...page, lastRevision: '2025-10-01T23:30:00Z' },
    extract,
    nutid: null,
    now: NOW
  });
  assert.equal(card.history.updatedAt, '2025-10-02');
  assert.equal(dateInStockholm('2025-10-01T22:00:00Z'), '2025-10-02');
  assert.equal(dateInStockholm('2025-01-01T22:30:00Z'), '2025-01-01');
  assert.equal(dateInStockholm('ogiltigt'), null);
});

test('buildCardFromPage som områdeskort får typ area och kind omrade', () => {
  const card = buildCardFromPage({ page, extract, nutid: null, now: NOW, type: 'area' });
  assert.equal(card.id, 'area:75861');
  assert.equal(card.type, 'area');
  assert.equal(card.kind, 'omrade');
  assert.equal(card.kindLabel, 'Område');
  assert.equal(card.title, 'Vingåker');
});

test('buildAnchorOnlyAreaCard skapar ett ärligt områdeskort utan källa', () => {
  const anchor = {
    locality: 'Vaggeryd',
    municipality: 'Vaggeryds kommun',
    region: 'Jönköpings län',
    country: 'Sverige',
    isAland: false,
    lat: 57.5,
    lon: 14.15
  };
  const card = buildAnchorOnlyAreaCard({ anchor, now: NOW, userLat: 57.6, userLon: 14.15 });
  assert.equal(card.id, 'area:57.5000:14.1500');
  assert.equal(card.type, 'area');
  assert.equal(card.title, 'Vaggeryd');
  assert.equal(card.kind, 'omrade');
  assert.equal(card.lat, 57.5);
  assert.equal(card.lon, 14.15);
  assert.deepEqual(card.history.short, []);
  assert.equal(card.history.long, null);
  assert.deepEqual(card.today, []);
  assert.deepEqual(card.sources, []);
  assert.equal(card.meta.accessedAt, '2026-12-23');

  const noAnchor = buildAnchorOnlyAreaCard({ anchor: null, now: NOW, userLat: 57.6, userLon: 14.2 });
  assert.equal(noAnchor.title, 'Området');
  assert.equal(noAnchor.id, 'area:57.6000:14.2000');
  assert.equal(noAnchor.lat, null);

  const aland = buildAnchorOnlyAreaCard({
    anchor: { isAland: true, locality: null, municipality: null, region: 'Åland', lat: null, lon: null },
    now: NOW
  });
  assert.equal(aland.title, 'Åland');
});

test('buildCardFromPage tål sidor utan kategorier och ogiltiga koordinater', () => {
  const card = buildCardFromPage({
    page: { pageid: 1, title: 'Okänd', lat: null, lon: undefined, categories: [], length: 0, wikibaseItem: null, lastRevision: null },
    extract: 'En mening.',
    nutid: null,
    now: NOW
  });
  assert.equal(card.title, 'Okänd');
  assert.equal(card.kind, 'plats');
  assert.equal(card.lat, null);
  assert.equal(card.lon, null);
  assert.equal(card.history.updatedAt, null);
});
