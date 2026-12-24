import { buildHistories, cleanText } from './text.js';
import { classifyPlace } from './ranking.js';
import { dateInStockholm } from './dates.js';

export function pageUrl(title) {
  return `https://sv.wikipedia.org/wiki/${encodeURIComponent(String(title).replace(/ /g, '_'))}`;
}

export function wikipediaSource(page, accessedAt) {
  return {
    id: 'wikipedia',
    name: 'Wikipedia',
    article: page.title,
    url: pageUrl(page.title),
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attribution: `Wikipedia – ”${page.title}”`,
    accessedAt
  };
}

export function wikidataSource(qid, accessedAt) {
  return {
    id: 'wikidata',
    name: 'Wikidata',
    url: `https://www.wikidata.org/wiki/${qid}`,
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    attribution: 'Wikidata',
    accessedAt
  };
}

export function osmSource() {
  return {
    id: 'osm',
    name: 'OpenStreetMap',
    url: 'https://www.openstreetmap.org/copyright',
    license: 'ODbL 1.0',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
    attribution: '© OpenStreetMap contributors'
  };
}

/**
 * Bygger ett platskort för en Wikipedia-sida.
 * Historik kommer från ett utdrag (aldrig genererat) och nutidsrader från Wikidata.
 */
export function buildCardFromPage({ page, extract = null, nutid = null, now = new Date(), type = 'place', title = null }) {
  const accessedAt = dateInStockholm(now);
  const isArea = type === 'area';
  const cls = isArea ? { kind: 'omrade', kindLabel: 'Område' } : classifyPlace({ title: page.title, categories: page.categories });
  const histories = buildHistories(cleanText(extract || ''));
  const incomingToday = Array.isArray(nutid?.lines) ? nutid.lines : [];
  const today = incomingToday
    .map((line) => ({
      text: String(line.text || ''),
      sourceId: line.sourceId || 'wikidata',
      date: line.date || accessedAt
    }))
    .filter((line) => line.text.trim().length > 0)
    .slice(0, 3);

  const sources = [wikipediaSource(page, accessedAt)];
  const wikidataId = page.wikibaseItem || nutid?.qid || null;
  if (today.length > 0 && wikidataId) sources.push(wikidataSource(wikidataId, accessedAt));

  return {
    id: isArea ? `area:${page.pageid}` : `page:${page.pageid}`,
    type: isArea ? 'area' : 'place',
    title: title || page.title,
    kind: cls.kind,
    kindLabel: cls.kindLabel,
    lat: Number.isFinite(page.lat) ? page.lat : null,
    lon: Number.isFinite(page.lon) ? page.lon : null,
    history: {
      short: histories.short,
      long: histories.long,
      updatedAt: page.lastRevision ? dateInStockholm(page.lastRevision) : null,
      sources: ['wikipedia']
    },
    today,
    practical: [],
    sources,
    meta: {
      fetchedAt: now.toISOString(),
      accessedAt,
      aiSummarized: false,
      textSource: 'utdrag'
    }
  };
}

/**
 * Områdeskort utan träff i Wikipedia (eller när källan inte gav någon sida).
 * Titeln kommer från ankaret; ingen historik hittas på.
 */
export function buildAnchorOnlyAreaCard({ anchor = null, now = new Date(), userLat = 0, userLon = 0 }) {
  const accessedAt = dateInStockholm(now);
  const title =
    anchor?.locality ||
    anchor?.municipality ||
    (anchor?.isAland ? 'Åland' : null) ||
    anchor?.region ||
    'Området';
  const lat = Number.isFinite(anchor?.lat) ? anchor.lat : null;
  const lon = Number.isFinite(anchor?.lon) ? anchor.lon : null;
  const idLat = Number.isFinite(lat) ? lat.toFixed(4) : Number(userLat || 0).toFixed(4);
  const idLon = Number.isFinite(lon) ? lon.toFixed(4) : Number(userLon || 0).toFixed(4);
  return {
    id: `area:${idLat}:${idLon}`,
    type: 'area',
    title,
    kind: 'omrade',
    kindLabel: 'Område',
    lat,
    lon,
    history: { short: [], long: null, updatedAt: null, sources: [] },
    today: [],
    practical: [],
    sources: [],
    meta: {
      fetchedAt: now.toISOString(),
      accessedAt,
      aiSummarized: false,
      textSource: 'utdrag'
    }
  };
}
