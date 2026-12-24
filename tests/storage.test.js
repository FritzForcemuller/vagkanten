import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../public/js/storage.js';

const T0 = Date.parse('2026-12-23T12:00:00Z');
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

function fakeBackend() {
  const map = new Map();
  return {
    map,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

function makeCard(id = 'page:75861', title = 'Vingåker') {
  return {
    id,
    type: 'place',
    title,
    kind: 'ort',
    kindLabel: 'Ort',
    lat: 59.0439,
    lon: 15.8725,
    history: { short: ['En mening.'], long: null, updatedAt: null, sources: ['wikipedia'] },
    today: [],
    practical: [],
    sources: [],
    meta: { fetchedAt: new Date(T0).toISOString(), accessedAt: '2026-12-23', aiSummarized: false, textSource: 'utdrag' }
  };
}

function makeAnchor(lat = 59.0433, lon = 15.8733, locality = 'Vingåker') {
  return {
    locality,
    municipality: 'Vingåkers kommun',
    region: 'Södermanlands län',
    country: 'Sverige',
    isAland: false,
    lat: 59.043147,
    lon: 15.8724376,
    distanceM: 50,
    bearing: 250,
    isApproximate: false
  };
}

function makeStore(backend = fakeBackend()) {
  let now = T0;
  const store = createStore(backend, { now: () => now });
  return {
    store,
    backend,
    advance(ms) {
      now += ms;
    },
    setNow(value) {
      now = value;
    }
  };
}

test('sparade platser sparas, uppdateras och tas bort', () => {
  const { store, advance } = makeStore();
  const card = makeCard();
  assert.deepEqual(store.getSaved(), []);
  assert.equal(store.isSaved(card.id), false);

  store.savePlace({ card, anchor: makeAnchor(), anchorSource: { id: 'osm' }, demo: false });
  assert.equal(store.isSaved(card.id), true);
  const saved = store.getSaved();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].card.title, 'Vingåker');
  assert.equal(saved[0].anchor.locality, 'Vingåker');
  assert.equal(saved[0].anchorSource.id, 'osm');
  assert.equal(saved[0].savedAt, new Date(T0).toISOString());

  advance(5000);
  const other = makeCard('page:507810', 'Skräddartorget');
  store.savePlace({ card: other, anchor: makeAnchor(), anchorSource: null });
  assert.equal(store.getSaved().length, 2);
  assert.equal(store.getSaved()[0].card.id, 'page:507810');

  // Samma id uppdateras i stället för att dubbleras.
  advance(5000);
  const updated = { ...card, title: 'Vingåker (uppdaterad)' };
  store.savePlace({ card: updated, anchor: makeAnchor(), anchorSource: null });
  const afterUpsert = store.getSaved();
  assert.equal(afterUpsert.length, 2);
  assert.equal(afterUpsert.find((entry) => entry.card.id === card.id).card.title, 'Vingåker (uppdaterad)');

  store.removeSaved(card.id);
  assert.equal(store.isSaved(card.id), false);
  assert.equal(store.getSaved().length, 1);
  store.removeSaved('finns-inte');
  assert.equal(store.getSaved().length, 1);

  // Ogiltiga objekt ignoreras.
  store.savePlace({ card: null });
  store.savePlace({ card: { id: 'x' } });
  assert.equal(store.getSaved().length, 1);
});

test('inställningar har standardvärde och uppdateras', () => {
  const { store } = makeStore();
  assert.deepEqual(store.getSettings(), { historyEnabled: true });
  assert.deepEqual(store.updateSettings({ historyEnabled: false }), { historyEnabled: false });
  assert.deepEqual(store.getSettings(), { historyEnabled: false });
  assert.deepEqual(store.updateSettings({ historyEnabled: 'nej' }), { historyEnabled: false });
  assert.deepEqual(store.updateSettings({ annat: true }), { historyEnabled: false });
  assert.deepEqual(store.updateSettings({ historyEnabled: true }), { historyEnabled: true });
});

test('historik: dedupe inom 10 minuter, ny post efteråt och respekt för avstängd historik', () => {
  const { store, advance } = makeStore();
  const card = makeCard();
  const anchor = makeAnchor();
  const first = store.addHistory({ card, anchor, anchorSource: { id: 'osm' } });
  assert.equal(first.cardId, card.id);
  assert.equal(store.getHistory().length, 1);
  assert.equal(store.getHistory()[0].timestamp, new Date(T0).toISOString());

  advance(5 * MIN);
  store.addHistory({ card, anchor, anchorSource: { id: 'osm' } });
  const deduped = store.getHistory();
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].timestamp, new Date(T0 + 5 * MIN).toISOString());

  advance(11 * MIN);
  store.addHistory({ card, anchor, anchorSource: { id: 'osm' } });
  assert.equal(store.getHistory().length, 2);

  const other = makeCard('page:507810', 'Skräddartorget');
  store.addHistory({ card: other, anchor, anchorSource: null });
  assert.equal(store.getHistory().length, 3);
  assert.equal(store.getHistory()[0].cardId, other.id);

  store.updateSettings({ historyEnabled: false });
  assert.equal(store.addHistory({ card, anchor }), null);
  assert.equal(store.getHistory().length, 3);
  store.updateSettings({ historyEnabled: true });

  store.clearHistory();
  assert.deepEqual(store.getHistory(), []);
  assert.equal(store.getHistory().length, 0);
});

test('historik rensas efter 30 dagar och kapas till 100 poster', () => {
  const { store, advance } = makeStore();
  store.addHistory({ card: makeCard('page:1', 'A'), anchor: makeAnchor() });
  advance(31 * DAY);
  assert.deepEqual(store.getHistory(), []);

  const { store: capStore, advance: capAdvance } = makeStore();
  for (let i = 0; i < 105; i++) {
    capStore.addHistory({ card: makeCard(`page:${i}`, `Plats ${i}`), anchor: makeAnchor() });
    // Varje post har unikt kort-id, så dedupe spelar ingen roll.
    capAdvance(1000);
  }
  const list = capStore.getHistory();
  assert.equal(list.length, 100);
  assert.equal(list[0].cardId, 'page:104');
  assert.equal(list[99].cardId, 'page:5');
});

test('historik: saknade eller trasiga fält ger tom lista utan krasch', () => {
  const { store, backend } = makeStore();
  backend.map.set('vagkanten.v1.history', JSON.stringify([
    null,
    { cardId: 'x' },
    { card: makeCard(), timestamp: 'inte ett datum', cardId: 'a' },
    { card: makeCard(), timestamp: new Date(T0).toISOString(), cardId: 'page:75861', id: 'ok' }
  ]));
  const list = store.getHistory();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'ok');
});

test('kortcache: upsert, närmaste kort och 25 km-gräns', () => {
  const { store } = makeStore();
  const vingaker = makeCard('page:75861', 'Vingåker');
  const skraddare = makeCard('page:507810', 'Skräddartorget');
  const aland = makeCard('page:65050', 'Kastelholms slott');

  store.cacheLookup({ card: vingaker, anchor: makeAnchor(), anchorSource: null, lat: 59.0433, lon: 15.8733 });
  store.cacheLookup({ card: skraddare, anchor: makeAnchor(), anchorSource: null, lat: 59.0431, lon: 15.873 });
  store.cacheLookup({ card: aland, anchor: makeAnchor(60.25, 20.12, 'Sund'), anchorSource: null, lat: 60.2333, lon: 20.08 });

  assert.equal(store.getCache().length, 3);
  const nearVingaker = store.findCachedNear(59.0433, 15.8733, 25);
  assert.equal(nearVingaker.card.id, 'page:75861');
  assert.ok(nearVingaker.distanceM >= 0 && nearVingaker.distanceM < 50);

  const nearAland = store.findCachedNear(60.2333, 20.08, 25);
  assert.equal(nearAland.card.id, 'page:65050');

  assert.equal(store.findCachedNear(57.0, 14.0, 25), null);

  // Samma kort-id uppdateras i stället för att dubbleras.
  store.cacheLookup({ card: { ...vingaker, title: 'Vingåker 2' }, anchor: makeAnchor(), anchorSource: null, lat: 59.0433, lon: 15.8733 });
  assert.equal(store.getCache().length, 3);
  assert.equal(store.getCache()[0].card.title, 'Vingåker 2');

  // Ogiltig indata cachas inte.
  assert.equal(store.cacheLookup({ card: null, lat: 59, lon: 15 }), null);
  assert.equal(store.cacheLookup({ card: vingaker, lat: NaN, lon: 15 }), null);
  assert.equal(store.findCachedNear(NaN, 15), null);
});

test('kortcache rensas efter 30 dagar och kapas till 60 poster', () => {
  const { store, advance } = makeStore();
  store.cacheLookup({ card: makeCard('page:1', 'A'), anchor: makeAnchor(), anchorSource: null, lat: 59, lon: 15 });
  advance(31 * DAY);
  assert.deepEqual(store.getCache(), []);

  const { store: capStore } = makeStore();
  for (let i = 0; i < 65; i++) {
    capStore.cacheLookup({ card: makeCard(`page:${i}`, `Plats ${i}`), anchor: makeAnchor(), anchorSource: null, lat: 59 + i * 0.001, lon: 15 });
  }
  assert.equal(capStore.getCache().length, 60);
  assert.equal(capStore.getCache()[0].card.id, 'page:64');
});

test('senast visade kort sparas och läses', () => {
  const { store, advance } = makeStore();
  assert.equal(store.getLastCard(), null);
  const card = makeCard('page:75861', 'Vingåker');
  const saved = store.setLastCard({ card, anchor: makeAnchor(), anchorSource: { id: 'osm' }, demo: true });
  assert.equal(saved.cachedAt, new Date(T0).toISOString());
  advance(1000);
  const last = store.getLastCard();
  assert.equal(last.card.title, 'Vingåker');
  assert.equal(last.anchor.locality, 'Vingåker');
  assert.equal(last.demo, true);
  assert.equal(last.cachedAt, new Date(T0).toISOString());
  assert.equal(store.setLastCard({ card: null }), null);
});

test('trasig JSON och felaktig form ger standardvärden', () => {
  const { store, backend } = makeStore();
  backend.map.set('vagkanten.v1.saved', '{inte json');
  backend.map.set('vagkanten.v1.history', '{inte json');
  backend.map.set('vagkanten.v1.cache', '{inte json');
  backend.map.set('vagkanten.v1.settings', '{inte json');
  backend.map.set('vagkanten.v1.lastCard', '{inte json');
  assert.deepEqual(store.getSaved(), []);
  assert.deepEqual(store.getHistory(), []);
  assert.deepEqual(store.getCache(), []);
  assert.deepEqual(store.getSettings(), { historyEnabled: true });
  assert.equal(store.getLastCard(), null);

  backend.map.set('vagkanten.v1.settings', JSON.stringify({ historyEnabled: 'kanske' }));
  assert.deepEqual(store.getSettings(), { historyEnabled: true });
  backend.map.set('vagkanten.v1.lastCard', JSON.stringify({ card: { id: 'x' }, cachedAt: new Date(T0).toISOString() }));
  assert.equal(store.getLastCard(), null);
});

test('clearAll raderar allt och counts blir noll', () => {
  const { store, backend } = makeStore();
  const card = makeCard();
  store.savePlace({ card, anchor: makeAnchor(), anchorSource: null });
  store.addHistory({ card, anchor: makeAnchor(), anchorSource: null });
  store.cacheLookup({ card, anchor: makeAnchor(), anchorSource: null, lat: 59.0433, lon: 15.8733 });
  store.setLastCard({ card, anchor: makeAnchor(), anchorSource: null });
  assert.deepEqual(store.counts(), { saved: 1, history: 1, cache: 1 });

  store.clearAll();
  assert.deepEqual(store.counts(), { saved: 0, history: 0, cache: 0 });
  assert.equal(store.getLastCard(), null);
  assert.equal([...backend.map.keys()].filter((key) => key.startsWith('vagkanten.v1.')).length, 0);
});

test('fungerar i minne när localStorage saknas eller är full', () => {
  const { store } = makeStore(null);
  const card = makeCard();
  store.savePlace({ card, anchor: makeAnchor(), anchorSource: null });
  assert.equal(store.getSaved().length, 1);
  assert.equal(store.getLastCard(), null);
  store.setLastCard({ card, anchor: makeAnchor(), anchorSource: null });
  assert.equal(store.getLastCard().card.id, card.id);

  const failingBackend = {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
    removeItem() {}
  };
  const { store: fallbackStore } = makeStore(failingBackend);
  fallbackStore.savePlace({ card, anchor: makeAnchor(), anchorSource: null });
  assert.equal(fallbackStore.getSaved().length, 1);
  fallbackStore.cacheLookup({ card, anchor: makeAnchor(), anchorSource: null, lat: 59.0433, lon: 15.8733 });
  assert.ok(fallbackStore.findCachedNear(59.0433, 15.8733));
});

test('fullständig ström: spara – historik – cache – senast – radera', () => {
  const { store, advance } = makeStore();
  const card = makeCard('page:75861', 'Vingåker');
  const anchor = makeAnchor();
  store.savePlace({ card, anchor, anchorSource: { id: 'osm' }, demo: false });
  store.addHistory({ card, anchor, anchorSource: { id: 'osm' }, demo: false });
  store.cacheLookup({ card, anchor, anchorSource: { id: 'osm' }, lat: 59.0433, lon: 15.8733, demo: false });
  store.setLastCard({ card, anchor, anchorSource: { id: 'osm' }, demo: false });
  advance(2000);

  assert.equal(store.isSaved(card.id), true);
  assert.equal(store.getHistory()[0].card.title, 'Vingåker');
  assert.equal(store.findCachedNear(59.0433, 15.8733).card.id, card.id);
  assert.equal(store.getLastCard().card.id, card.id);

  store.clearAll();
  assert.deepEqual(store.counts(), { saved: 0, history: 0, cache: 0 });
  assert.equal(store.getLastCard(), null);
  assert.deepEqual(store.getSettings(), { historyEnabled: true });
});
