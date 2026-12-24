import test from 'node:test';
import assert from 'node:assert/strict';
import {
  anchorLines,
  formatDateTimeSv,
  isWithinHours,
  uniqueSources,
  formatSourceLine,
  buildShareText,
  speechTextFor,
  iconIdForKind
} from '../public/js/logic.js';

test('anchorLines: nära orten i Sverige', () => {
  const lines = anchorLines({
    locality: 'Vingåker',
    municipality: 'Vingåkers kommun',
    region: 'Södermanlands län',
    country: 'Sverige',
    isAland: false,
    lat: 59.043147,
    lon: 15.8724376,
    distanceM: 52,
    bearing: 251,
    isApproximate: false
  });
  assert.equal(lines.line1, 'Du är i Vingåker, Södermanlands län');
  assert.equal(lines.line2, 'Vingåkers kommun');
  assert.equal(lines.approximate, false);
});

test('anchorLines: på landsbygden visar kommun och avstånd till närmaste ort', () => {
  const lines = anchorLines({
    locality: 'Vingåker',
    municipality: 'Vingåkers kommun',
    region: 'Södermanlands län',
    isAland: false,
    distanceM: 1900,
    bearing: 225
  });
  assert.equal(lines.line1, 'Du är i Vingåkers kommun, Södermanlands län');
  assert.equal(lines.line2, 'ca 1,9 km sydväst om Vingåker');
});

test('anchorLines: okänd ort men känd kommun', () => {
  const lines = anchorLines({
    locality: null,
    municipality: 'Vingåkers kommun',
    region: 'Södermanlands län',
    isAland: false,
    distanceM: null,
    bearing: null
  });
  assert.equal(lines.line1, 'Du är i Vingåkers kommun, Södermanlands län');
  assert.equal(lines.line2, '');
});

test('anchorLines: bara region', () => {
  assert.equal(anchorLines({ region: 'Södermanlands län', isAland: false, distanceM: null }).line1, 'Du är i Södermanlands län');
  assert.equal(anchorLines({}).line1, 'Du är i området');
});

test('anchorLines: Åland visar Åland i stället för län', () => {
  const near = anchorLines({
    locality: 'Sund',
    municipality: 'Sund',
    region: 'Åland',
    isAland: true,
    distanceM: 200,
    bearing: 10
  });
  assert.equal(near.line1, 'Du är i Sund, Åland');
  assert.equal(near.line2, '');

  const far = anchorLines({
    locality: 'Sund',
    municipality: 'Sund',
    region: 'Åland',
    isAland: true,
    distanceM: 3106,
    bearing: 45
  });
  assert.equal(far.line1, 'Du är i Sund, Åland');
  assert.equal(far.line2, 'ca 3,1 km nordost om Sund (tätorten)');

  const village = anchorLines({
    locality: 'Björby',
    municipality: 'Sund',
    region: 'Åland',
    isAland: true,
    distanceM: 100,
    bearing: 90
  });
  assert.equal(village.line1, 'Du är i Björby, Åland');
  assert.equal(village.line2, 'Sund');

  const mariehamn = anchorLines({
    locality: 'Mariehamn',
    municipality: 'Mariehamn',
    region: 'Åland',
    isAland: true,
    distanceM: null,
    bearing: null
  });
  assert.equal(mariehamn.line1, 'Du är i Mariehamn, Åland');
  assert.equal(mariehamn.line2, '');

  assert.equal(anchorLines({ isAland: true, region: 'Åland' }).line1, 'Du är på Åland');
});

test('anchorLines: Sverige utan kommun och med okänt avstånd', () => {
  const lines = anchorLines({ locality: 'Vingåker', municipality: null, region: 'Södermanlands län', isAland: false, distanceM: null, bearing: null });
  assert.equal(lines.line1, 'Du är i närheten av Vingåker, Södermanlands län');
  assert.equal(lines.line2, '');

  const withDistance = anchorLines({ locality: 'Vingåker', municipality: null, region: 'Södermanlands län', isAland: false, distanceM: 1900, bearing: 225 });
  assert.equal(withDistance.line1, 'Du är i närheten av Vingåker, Södermanlands län');
  assert.equal(withDistance.line2, 'ca 1,9 km sydväst om Vingåker');

  const nearestOnly = anchorLines({ locality: 'Vingåker', municipality: 'Vingåkers kommun', region: 'Södermanlands län', isAland: false, distanceM: null, bearing: null });
  assert.equal(nearestOnly.line1, 'Du är i Vingåkers kommun, Södermanlands län');
  assert.equal(nearestOnly.line2, 'Närmaste ort: Vingåker');
});

test('anchorLines: saknat ankare och ungefärlighet', () => {
  const none = anchorLines(null);
  assert.equal(none.line1, 'Du är på en plats vi inte kunde bestämma exakt.');
  assert.equal(none.line2, '');
  assert.equal(none.approximate, false);

  const approx = anchorLines({ locality: 'Vingåker', region: 'Södermanlands län', municipality: 'Vingåkers kommun', isAland: false, distanceM: 50, isApproximate: true });
  assert.equal(approx.approximate, true);
});

test('anchorLines: 500 m-gränsen', () => {
  const justNear = anchorLines({ locality: 'Vingåker', municipality: 'Vingåkers kommun', region: 'Södermanlands län', isAland: false, distanceM: 499, bearing: 0 });
  assert.equal(justNear.line1, 'Du är i Vingåker, Södermanlands län');
  const justFar = anchorLines({ locality: 'Vingåker', municipality: 'Vingåkers kommun', region: 'Södermanlands län', isAland: false, distanceM: 500, bearing: 0 });
  assert.equal(justFar.line1, 'Du är i Vingåkers kommun, Södermanlands län');
  assert.equal(justFar.line2, 'ca 500 m norr om Vingåker');
});

test('formatDateTimeSv visar svensk tid året runt', () => {
  assert.equal(formatDateTimeSv('2026-12-23T14:05:00Z'), '2026-12-23 15:05');
  assert.equal(formatDateTimeSv('2026-06-23T14:05:00Z'), '2026-06-23 16:05');
  assert.equal(formatDateTimeSv(new Date('2026-12-23T12:00:00Z')), '2026-12-23 13:00');
  assert.equal(formatDateTimeSv('inte ett datum'), '');
});

test('isWithinHours hanterar 24-timmarsgränsen', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  assert.equal(isWithinHours('2026-12-23T11:00:00Z', 24, now), true);
  assert.equal(isWithinHours('2026-12-22T12:00:00Z', 24, now), true);
  assert.equal(isWithinHours('2026-12-22T11:59:59Z', 24, now), false);
  assert.equal(isWithinHours('2026-12-24T12:00:00Z', 24, now), false);
  assert.equal(isWithinHours('inte ett datum', 24, now), false);
});

test('uniqueSources och formatSourceLine', () => {
  const a = { id: 'wikipedia', attribution: 'Wikipedia – ”Vingåker” (CC BY-SA 4.0)', license: 'CC BY-SA 4.0', url: 'https://sv.wikipedia.org/wiki/Ving%C3%A5ker' };
  const b = { id: 'wikidata', name: 'Wikidata', license: 'CC0', url: 'https://www.wikidata.org/wiki/Q777901' };
  const c = { id: 'osm', attribution: '© OpenStreetMap contributors', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' };
  assert.deepEqual(uniqueSources([c], [a, b, { ...a, attribution: 'kopia' }], null).map((s) => s.id), ['osm', 'wikipedia', 'wikidata']);

  assert.equal(formatSourceLine(a), 'Wikipedia – ”Vingåker” (CC BY-SA 4.0)');
  assert.equal(formatSourceLine(b), 'Wikidata (CC0)');
  assert.equal(formatSourceLine(c), '© OpenStreetMap contributors (ODbL 1.0)');
  assert.equal(formatSourceLine({ id: 'x', name: 'X' }), 'X');
});

test('buildShareText innehåller titel, ankare, historia, nutid, källor och licenser', () => {
  const card = {
    title: 'Vingåker',
    type: 'place',
    history: { short: ['Vingåker är en tätort.', 'Vingåkersån flyter genom orten.'], long: null },
    today: [{ text: 'Typ: tätort i Sverige', sourceId: 'wikidata', date: '2026-12-23' }],
    sources: [
      { id: 'wikipedia', name: 'Wikipedia', attribution: 'Wikipedia – ”Vingåker” (CC BY-SA 4.0)', license: 'CC BY-SA 4.0', url: 'https://sv.wikipedia.org/wiki/Ving%C3%A5ker' },
      { id: 'wikidata', name: 'Wikidata', license: 'CC0', url: 'https://www.wikidata.org/wiki/Q777901' }
    ],
    meta: { accessedAt: '2026-12-23' }
  };
  const anchor = { locality: 'Vingåker', municipality: 'Vingåkers kommun', region: 'Södermanlands län', isAland: false, distanceM: 50, bearing: 250 };
  const anchorSource = { id: 'osm', attribution: '© OpenStreetMap contributors', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' };
  const text = buildShareText({ card, anchor, anchorSource });
  assert.match(text, /^Vingåker\nDu är i Vingåker, Södermanlands län\nVingåkers kommun\n/);
  assert.match(text, /Historia:\nVingåker är en tätort\. Vingåkersån flyter genom orten\./);
  assert.match(text, /Idag:\n· Typ: tätort i Sverige/);
  assert.match(text, /Källor:\n· © OpenStreetMap contributors \(ODbL 1\.0\) – https:\/\/www\.openstreetmap\.org\/copyright/);
  assert.match(text, /· Wikipedia – ”Vingåker” \(CC BY-SA 4\.0\) – https:\/\/sv\.wikipedia\.org\/wiki\/Ving%C3%A5ker/);
  assert.match(text, /· Wikidata \(CC0\) – https:\/\/www\.wikidata\.org\/wiki\/Q777901/);
  assert.match(text, /Hämtat 2026-12-23\./);
  assert.match(text, /Vägkanten – var är jag\?$/);
});

test('buildShareText utelämnar tomma avsnitt', () => {
  const card = {
    title: 'Okänd plats',
    history: { short: [], long: null },
    today: [],
    sources: [],
    meta: {}
  };
  const text = buildShareText({ card, anchor: null, anchorSource: null });
  assert.doesNotMatch(text, /Historia:/);
  assert.doesNotMatch(text, /Idag:/);
  assert.doesNotMatch(text, /Källor:/);
  assert.match(text, /^Okänd plats\nDu är på en plats vi inte kunde bestämma exakt\./);
});

test('speechTextFor läser titel, ankare, historia och nutid', () => {
  const card = {
    title: 'Vingåker',
    history: { short: ['Vingåker är en tätort.'], long: 'Lång historia om Vingåker som handlar om mycket mer.' },
    today: [{ text: 'Typ: tätort i Sverige' }, { text: 'Redan med punkt.' }]
  };
  const anchor = { locality: 'Vingåker', municipality: 'Vingåkers kommun', region: 'Södermanlands län', isAland: false, distanceM: 50, bearing: 250 };
  const short = speechTextFor({ card, anchor, expanded: false });
  assert.equal(short, 'Vingåker Du är i Vingåker, Södermanlands län Vingåkers kommun Historia. Vingåker är en tätort. Idag. Typ: tätort i Sverige. Redan med punkt.');
  const expanded = speechTextFor({ card, anchor, expanded: true });
  assert.match(expanded, /Historia\. Lång historia om Vingåker som handlar om mycket mer\. Idag\./);
  assert.doesNotMatch(expanded, /Redan med punkt\.\./);
});

test('iconIdForKind har ikoner för alla typer och en reserv', () => {
  assert.equal(iconIdForKind('kyrka'), 'i-church');
  assert.equal(iconIdForKind('slott'), 'i-castle');
  assert.equal(iconIdForKind('naturreservat'), 'i-nature');
  assert.equal(iconIdForKind('sjo'), 'i-water');
  assert.equal(iconIdForKind('fornminne'), 'i-rune');
  assert.equal(iconIdForKind('museum'), 'i-museum');
  assert.equal(iconIdForKind('ort'), 'i-place');
  assert.equal(iconIdForKind('omrade'), 'i-area');
  assert.equal(iconIdForKind('okänd'), 'i-place');
  assert.equal(iconIdForKind(undefined), 'i-place');
});
