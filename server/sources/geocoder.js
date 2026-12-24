import { SourceError } from '../errors.js';

/**
 * Arkiverad lista över Ålands 16 kommuner (kanoniska namn) och vanliga varianter från OSM.
 * Används för att visa kommun på Åland, där svenska myndighetsregister inte täcker området.
 */
const ALAND_MUNICIPALITIES = new Map([
  ['mariehamn', 'Mariehamn'],
  ['mariehamns stad', 'Mariehamn'],
  ['jomala', 'Jomala'],
  ['finström', 'Finström'],
  ['lemland', 'Lemland'],
  ['saltvik', 'Saltvik'],
  ['hammarland', 'Hammarland'],
  ['sund', 'Sund'],
  ['geta', 'Geta'],
  ['föglö', 'Föglö'],
  ['kökar', 'Kökar'],
  ['kumlinge', 'Kumlinge'],
  ['brändö', 'Brändö'],
  ['eckerö', 'Eckerö'],
  ['lumparland', 'Lumparland'],
  ['vårdö', 'Vårdö'],
  ['sottunga', 'Sottunga']
]);

export function normalizeAlandMunicipality(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  return ALAND_MUNICIPALITIES.get(value.trim().toLowerCase()) || null;
}

export function isAlandAddress(address = {}) {
  const cc = String(address?.country_code || '').toLowerCase();
  if (cc !== 'fi') return false;
  return [address.state, address.county].some((v) => /åland/i.test(String(v || '')));
}

/**
 * Tolkar ett Nominatim-svar (zoom 12) till ett ankare.
 * Ren funktion → lätt att testa med sparade svar.
 */
export function parseNominatimReverse(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new SourceError('geocoder', 'invalid_response', 'Ogiltigt svar från platskällan.');
  }
  const address = raw.address && typeof raw.address === 'object' ? raw.address : {};
  const countryCode = typeof address.country_code === 'string' ? address.country_code.toLowerCase() : null;
  const aland = isAlandAddress(address);
  const looksSwedish =
    countryCode === 'se' ||
    (!countryCode && /(län|kommun)$/i.test(String(address.county || address.municipality || '')));
  const supported = aland || looksSwedish;
  if (!supported) return { supported: false, countryCode, anchor: null };

  const region = aland ? 'Åland' : address.county || address.state || null;
  const country = aland ? 'Åland' : 'Sverige';
  const addresstype = String(raw.addresstype || '').toLowerCase();
  const category = String(raw.category || '').toLowerCase();
  const settlement = ['city', 'town', 'village', 'hamlet', 'isolated_dwelling'].includes(addresstype);
  const isPlace = settlement && (category === 'place' || category === 'boundary');

  let locality = null;
  let localityLat = null;
  let localityLon = null;

  if (isPlace && typeof raw.name === 'string' && raw.name.trim()) {
    if (addresstype !== 'isolated_dwelling') {
      locality = raw.name.trim();
      const lat = Number(raw.lat);
      const lon = Number(raw.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        localityLat = lat;
        localityLon = lon;
      }
    } else {
      locality = address.city || address.town || address.village || address.hamlet || raw.name.trim() || null;
    }
  } else {
    locality =
      address.city ||
      address.town ||
      address.village ||
      address.hamlet ||
      address.suburb ||
      address.isolated_dwelling ||
      null;
  }

  let municipality = null;
  if (aland) {
    const candidates = [
      address.municipality,
      address.town,
      address.city,
      address.village,
      address.hamlet,
      address.suburb,
      address.city_district,
      raw.name
    ];
    for (const candidate of candidates) {
      const normalized = normalizeAlandMunicipality(candidate);
      if (normalized) {
        municipality = normalized;
        break;
      }
    }
  } else {
    municipality =
      typeof address.municipality === 'string' && address.municipality.trim() ? address.municipality.trim() : null;
  }

  return {
    supported: true,
    countryCode,
    anchor: {
      locality: locality ? String(locality).trim() : null,
      municipality,
      region,
      country,
      isAland: aland,
      lat: localityLat,
      lon: localityLon
    }
  };
}

/**
 * Omvänd geokodning via OpenStreetMap Nominatim (ODbL).
 * Artighetskö (minst 1,1 s mellan anrop) sköts av HTTP-klienten. Svar cachas per ~110 m-ruta i 24 h.
 */
export function createGeocoder({
  getJson,
  cache,
  endpoint = 'https://nominatim.openstreetmap.org/reverse',
  ttlMs = 24 * 60 * 60 * 1000
}) {
  async function reverse(lat, lon, { signal } = {}) {
    const key = `osm:rev:${Number(lat).toFixed(3)}:${Number(lon).toFixed(3)}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;

    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      format: 'jsonv2',
      lat: String(lat),
      lon: String(lon),
      zoom: '12',
      addressdetails: '1',
      'accept-language': 'sv'
    }).toString();

    let raw;
    try {
      raw = await getJson(url.toString(), {
        signal,
        timeoutMs: 6000,
        retries: 2,
        headers: { 'Accept-Language': 'sv' }
      });
    } catch (err) {
      throw new SourceError('geocoder', err?.code || 'http_error', 'Platsen kunde inte bestämmas just nu.', { cause: err });
    }

    const parsed = parseNominatimReverse(raw);
    cache.set(key, parsed, ttlMs);
    return parsed;
  }

  return { reverse };
}
