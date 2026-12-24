import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPlace, rankCandidates, selectTop, toPublicCandidate, KINDS } from '../server/ranking.js';

function page(pageid, title, lat, lon, categories, length = 1000) {
  return { pageid, title, lat, lon, categories, length, wikibaseItem: null, lastRevision: null };
}

test('classifyPlace känner igen vanliga platskategorier', () => {
  assert.equal(classifyPlace({ title: 'Vingåker', categories: ['Centralorter i Södermanlands län', 'Orter i Vingåkers kommun', 'Tätorter i Sverige'] }).kind, 'ort');
  assert.equal(classifyPlace({ title: 'Skräddartorget', categories: ['Torg i Sverige', 'Vingåkers kommun'] }).kind, 'torg');
  assert.equal(classifyPlace({ title: 'Kastelholms slott', categories: ['Borg- och slottsruiner i Finland', 'Historiska svenska slott', 'Museer på Åland'] }).kind, 'slott');
  assert.equal(classifyPlace({ title: 'S:t Görans kyrka, Mariehamn', categories: ['Kyrkor på Åland'] }).kind, 'kyrka');
  assert.equal(classifyPlace({ title: 'Västra Vingåkers kyrka', categories: ['Kyrkor i Södermanlands län'] }).kind, 'kyrka');
  assert.equal(classifyPlace({ title: 'Något', categories: ['Naturreservat i Södermanlands län'] }).kind, 'naturreservat');
  assert.equal(classifyPlace({ title: 'Något', categories: ['Nationalparker i Sverige'] }).kind, 'nationalpark');
  assert.equal(classifyPlace({ title: 'Runstenen', categories: ['Runstenar'] }).kind, 'fornminne');
  assert.equal(classifyPlace({ title: 'Vita Björn', categories: ['Museer på Åland'] }).kind, 'museum');
  assert.equal(classifyPlace({ title: 'Vingåkersån', categories: ['Vattendrag i Södermanlands län'] }).kind, 'sjo');
  assert.equal(classifyPlace({ title: 'Vingåkers station', categories: ['Järnvägsstationer i Sverige'] }).kind, 'station');
  assert.equal(classifyPlace({ title: 'Kjesäters Folkhögskola', categories: ['Folkhögskolor'] }).kind, 'skola');
  assert.equal(classifyPlace({ title: 'Mariehamns idrottsgård', categories: ['Idrottsanläggningar på Åland'] }).kind, 'idrott');
  assert.equal(classifyPlace({ title: 'Sergelgatan', categories: ['Gator i Stockholm'] }).kind, 'gata');
  assert.equal(classifyPlace({ title: 'Sergelarkaden', categories: ['Byggnader i Stockholm'] }).kind, 'byggnad');
  assert.equal(classifyPlace({ title: 'Sergels torg', categories: ['Torg i Sverige'] }).kind, 'torg');
  assert.equal(classifyPlace({ title: 'Sergelfontänen', categories: ['Fontäner i Stockholm'] }).kind, 'plats');
});

test('classifyPlace filtrerar bort icke-platser och administrativa områden', () => {
  const apple = classifyPlace({ title: 'Sävstaholm (äpple)', categories: ['Äppelsorter'] });
  assert.equal(apple.kind, 'icke');
  assert.equal(apple.excluded, true);
  assert.equal(apple.weight, 0);

  assert.equal(classifyPlace({ title: 'Sävstaholm (äpple)', categories: [] }).kind, 'icke');

  for (const title of ['Västra Vingåkers församling', 'Västra Vingåkers socken', 'Vingåkers landskommun', 'Vingåkers kommun', 'Västra Vingåkers distrikt']) {
    const result = classifyPlace({ title, categories: [] });
    assert.equal(result.kind, 'omrade', title);
    assert.equal(result.areaOnly, true);
    assert.equal(result.weight, 0);
  }
  assert.equal(classifyPlace({ title: 'Sund, Åland', categories: ['Orter i svenska Finland', 'Sunds kommun', 'Ålands kommuner'] }).kind, 'omrade');
  assert.equal(classifyPlace({ title: 'X', categories: ['Svenska kyrkans församlingar'] }).kind, 'omrade');
  assert.equal(classifyPlace({ title: 'X', categories: ['Historiska kommuner'] }).kind, 'omrade');
});

test('classifyPlace känner inte igen slumpmässiga person- och verkskategorier som platser', () => {
  const result = classifyPlace({ title: 'Nils Nilsson', categories: ['Författare', 'Födda 1950'] });
  assert.equal(result.kind, 'icke');
  assert.equal(classifyPlace({ title: 'Något album', categories: ['Musikalbum'] }).kind, 'icke');
});

test('rankCandidates rangordnar nära och anmärkningsvärda platser', () => {
  const pages = new Map([
    [1, page(1, 'Vingåker', 59.04388889, 15.8725, ['Tätorter i Sverige', 'Orter i Örebro län'], 5000)],
    [2, page(2, 'Skräddartorget', 59.04305556, 15.87294444, ['Torg i Sverige'], 1200)],
    [3, page(3, 'Västra Vingåkers kyrka', 59.033, 15.8775, ['Kyrkor i Södermanlands län'], 3000)],
    [4, page(4, 'Sävstaholms slott', 59.048, 15.88, ['Slott i Södermanland'], 2500)],
    [5, page(5, 'Sävstaholms slott (kopia)', 59.048, 15.88, ['Slott i Södermanland'], 2500)],
    [6, page(6, 'Sävstaholm (äpple)', 59.048, 15.88, ['Äppelsorter'], 600)],
    [7, page(7, 'Västra Vingåkers församling', 59.033, 15.8775, ['Svenska kyrkans församlingar'], 800)],
    [8, page(8, 'Långt borta', 59.2, 16.0, ['Kyrkor i Södermanlands län'], 2000)],
    [9, page(9, 'Torg 600 m bort', 59.0487, 15.8733, ['Torg i Sverige'], 1000)]
  ]);
  const geo = [
    { pageid: 1, title: 'Vingåker', lat: 59.04388889, lon: 15.8725 },
    { pageid: 2, title: 'Skräddartorget', lat: 59.04305556, lon: 15.87294444 },
    { pageid: 3, title: 'Västra Vingåkers kyrka', lat: 59.033, lon: 15.8775 },
    { pageid: 4, title: 'Sävstaholms slott', lat: 59.048, lon: 15.88 },
    { pageid: 4, title: 'Sävstaholms slott (dubblett)', lat: 59.048, lon: 15.88 },
    { pageid: 6, title: 'Sävstaholm (äpple)', lat: 59.048, lon: 15.88 },
    { pageid: 7, title: 'Västra Vingåkers församling', lat: 59.033, lon: 15.8775 },
    { pageid: 8, title: 'Långt borta', lat: 59.2, lon: 16.0 },
    { pageid: 9, title: 'Torg 600 m bort', lat: 59.0487, lon: 15.8733 },
    { pageid: 999, title: 'Saknar sida', lat: 59.0433, lon: 15.8733 }
  ];

  const ranked = rankCandidates({ geoResults: geo, pagesById: pages, lat: 59.0433, lon: 15.8733, heading: null });
  const ids = ranked.map((c) => c.pageid);
  assert.deepEqual(ids.slice(0, 4), [1, 2, 4, 3]);
  // 600 m-bort-torget är för långt bort för att vara kandidat, trots att det är ett torg.
  assert.equal(ids.includes(9), false);
  // Administrativa områden, äppelsorter, saknade sidor och för långt bort filtreras bort.
  assert.equal(ids.includes(6), false);
  assert.equal(ids.includes(7), false);
  assert.equal(ids.includes(8), false);
  assert.equal(ids.includes(999), false);

  // Dubbletter (samma pageid) ska bara finnas en gång.
  assert.equal(ids.filter((id) => id === 4).length, 1);
  assert.ok(ranked.every((c) => c.distanceM <= 2000));
  assert.ok(ranked.every((c) => c.kindWeight >= 0.85 || c.distanceM <= 300));
});

test('rankCandidates ger riktningsbonus när användaren är på väg mot kandidaten', () => {
  const pages = new Map([
    [1, page(1, 'Kyrka norr', 59.048, 15.8733, ['Kyrkor i Södermanlands län'], 1000)],
    [2, page(2, 'Kyrka söder', 59.0386, 15.8733, ['Kyrkor i Södermanlands län'], 1000)]
  ]);
  const geo = [
    { pageid: 1, title: 'Kyrka norr', lat: 59.048, lon: 15.8733 },
    { pageid: 2, title: 'Kyrka söder', lat: 59.0386, lon: 15.8733 }
  ];
  const northbound = rankCandidates({ geoResults: geo, pagesById: pages, lat: 59.0433, lon: 15.8733, heading: 0 });
  const southbound = rankCandidates({ geoResults: geo, pagesById: pages, lat: 59.0433, lon: 15.8733, heading: 180 });
  assert.equal(northbound[0].pageid, 1);
  assert.equal(southbound[0].pageid, 2);
  const northScoreHeadingNorth = northbound.find((c) => c.pageid === 1).score;
  const northScoreHeadingSouth = southbound.find((c) => c.pageid === 1).score;
  assert.ok(northScoreHeadingNorth > northScoreHeadingSouth);
  assert.ok(northbound[0].score > southbound.find((c) => c.pageid === 1).score);
});

test('rankCandidates returnerar tom lista för tomma indata', () => {
  assert.deepEqual(rankCandidates({ geoResults: [], pagesById: new Map(), lat: 59, lon: 15 }), []);
  assert.deepEqual(rankCandidates({ geoResults: [{ pageid: 1, lat: 59, lon: 15 }], pagesById: new Map(), lat: 59, lon: 15 }), []);
});

test('selectTop avgör om kandidatchips ska visas', () => {
  const close = [{ score: 1.0 }, { score: 0.8 }, { score: 0.5 }];
  assert.equal(selectTop(close).showCandidates, true);
  assert.equal(selectTop(close).top.length, 3);

  const dominant = [{ score: 1.0 }, { score: 0.5 }];
  assert.equal(selectTop(dominant).showCandidates, false);

  assert.equal(selectTop([{ score: 1.0 }]).showCandidates, false);
  assert.deepEqual(selectTop([]), { top: [], showCandidates: false });

  const many = [0.9, 0.8, 0.7, 0.6, 0.5].map((score, index) => ({ pageid: index, score }));
  const result = selectTop(many, { limit: 4 });
  assert.equal(result.top.length, 4);
  assert.equal(result.showCandidates, true);
});

test('toPublicCandidate rundar avstånd och bäring och tar bort intern data', () => {
  const candidate = {
    pageid: 75861,
    title: 'Vingåker',
    kind: 'ort',
    kindLabel: 'Ort',
    lat: 59.04,
    lon: 15.87,
    distanceM: 79.94,
    bearing: 250.96,
    score: 0.75,
    kindWeight: 0.7,
    length: 5000
  };
  assert.deepEqual(toPublicCandidate(candidate), {
    id: '75861',
    title: 'Vingåker',
    kind: 'ort',
    kindLabel: 'Ort',
    distanceM: 79.9,
    bearing: 251
  });
});

test('KINDS har vikter och etiketter', () => {
  assert.equal(KINDS.kyrka.weight, 1.0);
  assert.equal(KINDS.omrade.weight, 0);
  assert.equal(KINDS.icke.excluded, true);
});
