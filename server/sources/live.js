import { createHttpClient } from '../http.js';
import { createWikipediaSource } from './wikipedia.js';
import { createWikidataSource } from './wikidata.js';
import { createGeocoder } from './geocoder.js';

/**
 * Skarpa källor: svenskspråkiga Wikipedia, Wikidata och OpenStreetMap Nominatim.
 * Artighetsköer: Wikimedia 300 ms, Wikidata 150 ms, Nominatim 1 100 ms (max ~1 anrop/sekund).
 */
export function createLiveSources({ userAgent, cache, fetchImpl, sleep, now = () => Date.now() } = {}) {
  const wikipediaHttp = createHttpClient({
    userAgent,
    minGapMs: 200,
    defaultTimeoutMs: 4500,
    defaultRetries: 2,
    fetchImpl,
    sleep,
    now
  });
  const wikidataHttp = createHttpClient({
    userAgent,
    minGapMs: 100,
    defaultTimeoutMs: 4500,
    defaultRetries: 2,
    fetchImpl,
    sleep,
    now
  });
  const nominatimHttp = createHttpClient({
    userAgent,
    minGapMs: 1100,
    defaultTimeoutMs: 6000,
    defaultRetries: 2,
    fetchImpl,
    sleep,
    now
  });

  return {
    wikipedia: createWikipediaSource({ getJson: wikipediaHttp.getJson, cache }),
    wikidata: createWikidataSource({ getJson: wikidataHttp.getJson, cache }),
    geocoder: createGeocoder({ getJson: nominatimHttp.getJson, cache })
  };
}
