import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNominatimReverse,
  normalizeAlandMunicipality,
  isAlandAddress,
  createGeocoder
} from '../server/sources/geocoder.js';
import { SourceError } from '../server/errors.js';

const VINGAKER = {
  category: 'place',
  type: 'town',
  addresstype: 'town',
  name: 'Vingåker',
  lat: '59.0431470',
  lon: '15.8724376',
  address: {
    town: 'Vingåker',
    municipality: 'Vingåkers kommun',
    county: 'Södermanlands län',
    country: 'Sverige',
    country_code: 'se'
  }
};

const RURAL_SWEDEN = {
  category: 'boundary',
  type: 'administrative',
  addresstype: 'municipality',
  name: 'Vingåkers kommun',
  lat: '59.0666670',
  lon: '15.8833330',
  address: {
    municipality: 'Vingåkers kommun',
    county: 'Södermanlands län',
    country: 'Sverige',
    country_code: 'se'
  }
};

const ALAND_SUND = {
  category: 'boundary',
  type: 'administrative',
  addresstype: 'town',
  name: 'Sund',
  lat: '60.2530332',
  lon: '20.1198637',
  address: {
    town: 'Sund',
    municipality: 'Ålands landsbygd',
    county: 'Åland',
    state: 'Åland',
    country: 'Finland',
    country_code: 'fi'
  }
};

const ALAND_MARIEHAMN = {
  category: 'boundary',
  type: 'administrative',
  addresstype: 'city_district',
  name: 'Dalberg',
  lat: '60.1007660',
  lon: '19.9288448',
  address: {
    city_district: 'Dalberg',
    town: 'Mariehamn',
    municipality: 'Mariehamns stad',
    county: 'Åland',
    state: 'Åland',
    country: 'Finland',
    country_code: 'fi'
  }
};

const ALAND_VILLAGE = {
  category: 'place',
  type: 'village',
  addresstype: 'village',
  name: 'Björby',
  lat: '60.2580644',
  lon: '20.1259363',
  address: {
    village: 'Björby',
    town: 'Sund',
    municipality: 'Ålands landsbygd',
    county: 'Åland',
    state: 'Åland',
    country: 'Finland',
    country_code: 'fi'
  }
};

test('parseNominatimReverse tolkar en svensk tätort', () => {
  const result = parseNominatimReverse(VINGAKER);
  assert.equal(result.supported, true);
  assert.deepEqual(result.anchor, {
    locality: 'Vingåker',
    municipality: 'Vingåkers kommun',
    region: 'Södermanlands län',
    country: 'Sverige',
    isAland: false,
    lat: 59.043147,
    lon: 15.8724376
  });
});

test('parseNominatimReverse klarar svensk landsbygd utan ort', () => {
  const result = parseNominatimReverse(RURAL_SWEDEN);
  assert.equal(result.supported, true);
  assert.equal(result.anchor.locality, null);
  assert.equal(result.anchor.municipality, 'Vingåkers kommun');
  assert.equal(result.anchor.region, 'Södermanlands län');
  assert.equal(result.anchor.lat, null);
  assert.equal(result.anchor.lon, null);
});

test('parseNominatimReverse tolkar Åland med kommun och region', () => {
  const sund = parseNominatimReverse(ALAND_SUND);
  assert.equal(sund.supported, true);
  assert.equal(sund.anchor.isAland, true);
  assert.equal(sund.anchor.locality, 'Sund');
  assert.equal(sund.anchor.municipality, 'Sund');
  assert.equal(sund.anchor.region, 'Åland');
  assert.equal(sund.anchor.country, 'Åland');
  assert.equal(sund.anchor.lat, 60.2530332);

  const mariehamn = parseNominatimReverse(ALAND_MARIEHAMN);
  assert.equal(mariehamn.supported, true);
  assert.equal(mariehamn.anchor.locality, 'Mariehamn');
  assert.equal(mariehamn.anchor.municipality, 'Mariehamn');
  assert.equal(mariehamn.anchor.region, 'Åland');
  assert.equal(mariehamn.anchor.lat, null, 'city_district är ingen ort med koordinater');
  assert.equal(mariehamn.anchor.lon, null);

  const village = parseNominatimReverse(ALAND_VILLAGE);
  assert.equal(village.anchor.locality, 'Björby');
  assert.equal(village.anchor.municipality, 'Sund');
  assert.equal(village.anchor.isAland, true);
});

test('parseNominatimReverse avvisar platser utanför Sverige och Åland', () => {
  const copenhagen = parseNominatimReverse({
    category: 'place',
    type: 'city',
    addresstype: 'city',
    name: 'København',
    address: { country: 'Danmark', country_code: 'dk' }
  });
  assert.equal(copenhagen.supported, false);
  assert.equal(copenhagen.anchor, null);

  const turku = parseNominatimReverse({
    addresstype: 'city',
    name: 'Åbo',
    category: 'place',
    address: { country: 'Finland', country_code: 'fi', state: 'Egentliga Finland', county: 'Egentliga Finland' }
  });
  assert.equal(turku.supported, false);

  const oslo = parseNominatimReverse({
    addresstype: 'city',
    name: 'Oslo',
    category: 'place',
    address: { country: 'Norge', country_code: 'no' }
  });
  assert.equal(oslo.supported, false);
});

test('parseNominatimReverse accepterar svenskt svar utan landskod om län/kommun finns', () => {
  const result = parseNominatimReverse({
    addresstype: 'town',
    name: 'Vingåker',
    category: 'place',
    lat: '59.04',
    lon: '15.87',
    address: { town: 'Vingåker', municipality: 'Vingåkers kommun', county: 'Södermanlands län' }
  });
  assert.equal(result.supported, true);
  assert.equal(result.anchor.region, 'Södermanlands län');
});

test('parseNominatimReverse kastar SourceError på ogiltigt svar', () => {
  assert.throws(() => parseNominatimReverse(null), (err) => err instanceof SourceError && err.source === 'geocoder');
  assert.throws(() => parseNominatimReverse('hej'), SourceError);
});

test('hjälpfunktioner för Åland', () => {
  assert.equal(normalizeAlandMunicipality('mariehamns stad'), 'Mariehamn');
  assert.equal(normalizeAlandMunicipality('SUND'), 'Sund');
  assert.equal(normalizeAlandMunicipality('Ålands landsbygd'), null);
  assert.equal(normalizeAlandMunicipality(null), null);
  assert.equal(isAlandAddress({ country_code: 'fi', state: 'Åland' }), true);
  assert.equal(isAlandAddress({ country_code: 'se', state: 'Åland' }), false);
  assert.equal(isAlandAddress({ country_code: 'fi', state: 'Egentliga Finland' }), false);
});

test('createGeocoder cachar svar per koordinatruta och skickar rätt parametrar', async () => {
  let calls = 0;
  const getJson = async (url, options) => {
    calls++;
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('zoom'), '12');
    assert.equal(parsed.searchParams.get('addressdetails'), '1');
    assert.equal(parsed.searchParams.get('accept-language'), 'sv');
    assert.equal(parsed.searchParams.get('lon'), '15.8733');
    assert.equal(parsed.searchParams.get('lat'), '59.0433');
    assert.equal(options.headers['Accept-Language'], 'sv');
    assert.equal(options.timeoutMs, 6000);
    assert.equal(options.retries, 2);
    return VINGAKER;
  };
  const cache = new Map();
  const fakeCache = { get: (k) => cache.get(k), set: (k, v) => cache.set(k, v) };
  const geocoder = createGeocoder({ getJson, cache: fakeCache });
  const first = await geocoder.reverse(59.0433, 15.8733);
  assert.equal(first.supported, true);
  assert.equal(first.anchor.locality, 'Vingåker');
  assert.equal(calls, 1);

  // Samma ~110 m-ruta ska ge cache-träff.
  const second = await geocoder.reverse(59.04331, 15.87329);
  assert.equal(second.anchor.locality, 'Vingåker');
  assert.equal(calls, 1);
});

test('createGeocoder kastar SourceError vid nätverksfel', async () => {
  const geocoder = createGeocoder({
    getJson: async () => {
      throw Object.assign(new Error('timeout'), { code: 'timeout' });
    },
    cache: new Map()
  });
  await assert.rejects(
    () => geocoder.reverse(59.0433, 15.8733),
    (err) => err instanceof SourceError && err.source === 'geocoder' && err.code === 'timeout'
  );
});
