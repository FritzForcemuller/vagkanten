import { haversineMeters, bearingDegrees } from '../public/js/geo.js';
import { SourceError } from './errors.js';
import { buildCardFromPage, buildAnchorOnlyAreaCard, osmSource } from './card.js';
import { rankCandidates, selectTop, toPublicCandidate } from './ranking.js';

// Grov ruta runt Sverige och Åland. Exakta gränser avgörs av geokodningen (landskod/Åland).
const SERVICE_BOX = { minLat: 54.2, maxLat: 69.8, minLon: 10.0, maxLon: 25.5 };

export function isInServiceBox(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= SERVICE_BOX.minLat &&
    lat <= SERVICE_BOX.maxLat &&
    lon >= SERVICE_BOX.minLon &&
    lon <= SERVICE_BOX.maxLon
  );
}

export function finalizeAnchor(anchor, { lat, lon, accuracyM = null }) {
  if (!anchor) return null;
  const out = {
    locality: anchor.locality ?? null,
    municipality: anchor.municipality ?? null,
    region: anchor.region ?? null,
    country: anchor.country ?? null,
    isAland: !!anchor.isAland
  };
  if (Number.isFinite(anchor.lat) && Number.isFinite(anchor.lon)) {
    out.lat = anchor.lat;
    out.lon = anchor.lon;
    out.distanceM = haversineMeters(lat, lon, anchor.lat, anchor.lon);
    out.bearing = bearingDegrees(lat, lon, anchor.lat, anchor.lon);
  } else {
    out.lat = null;
    out.lon = null;
    out.distanceM = null;
    out.bearing = null;
  }
  out.isApproximate = Number.isFinite(accuracyM) && accuracyM > 200;
  return out;
}

/**
 * Slår ihop geosök-resultat, tar bort dubbletter och sorterar efter avstånd från användaren.
 */
export function mergeGeosearch(lists, lat, lon) {
  const byId = new Map();
  for (const list of lists || []) {
    for (const item of list || []) {
      if (!item || !Number.isFinite(item.pageid) || !item.title) continue;
      const ilat = Number(item.lat);
      const ilon = Number(item.lon);
      if (!Number.isFinite(ilat) || !Number.isFinite(ilon)) continue;
      const distanceM = haversineMeters(lat, lon, ilat, ilon);
      const prev = byId.get(item.pageid);
      if (!prev || distanceM < prev.distanceM) {
        byId.set(item.pageid, { ...item, lat: ilat, lon: ilon, distanceM });
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.distanceM - b.distanceM || a.pageid - b.pageid);
}

export function areaTitles(anchor) {
  const list = [];
  const seen = new Set();
  const add = (value) => {
    if (typeof value !== 'string') return;
    const title = value.trim();
    if (!title) return;
    const key = title.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    list.push(title);
  };
  if (!anchor) return list;
  if (anchor.isAland) {
    add(anchor.locality);
    if (anchor.municipality) add(`${anchor.municipality}, Åland`);
    if (anchor.locality && anchor.locality !== anchor.municipality) add(`${anchor.locality}, Åland`);
    add(anchor.municipality);
    add('Åland');
  } else {
    add(anchor.locality);
    add(anchor.municipality);
    add(anchor.region);
  }
  return list;
}

export function isDisambiguationPage(page) {
  if (!page) return true;
  const cats = (page.categories || []).join(' ').toLowerCase();
  if (/vägvisningssid|förgreningssid|olika betydelser/.test(cats)) return true;
  return /\(olika betydelser\)$/i.test(page.title || '');
}

function metaFor(started, failed, nowDate, { demo = false } = {}) {
  return {
    fetchedAt: nowDate.toISOString(),
    latencyMs: Date.now() - started,
    failedSources: [...failed],
    partial: failed.size > 0,
    aiSummarized: false,
    ...(demo ? { demo: true } : {})
  };
}

function emptyResponse({ selection, message = null, meta, anchor = null, anchorSource = null, card = null, candidates = [], showCandidates = false }) {
  return { selection, message, anchor, anchorSource, candidates, showCandidates, card, meta };
}

function attempt(fn, label, failed) {
  return Promise.resolve()
    .then(fn)
    .catch(() => {
      failed.add(label);
      return null;
    });
}

export function createLookupService({ sources, now = () => new Date(), overallTimeoutMs = 7500, demo = false }) {
  function normalizeExtract(result) {
    if (typeof result === 'string') return { extract: result, lastRevision: null };
    if (result && typeof result === 'object') {
      return {
        extract: typeof result.extract === 'string' ? result.extract : null,
        lastRevision: typeof result.lastRevision === 'string' ? result.lastRevision : null
      };
    }
    return { extract: null, lastRevision: null };
  }

  async function buildCardForPage(page, { signal, failed, nowDate }) {
    const [extractResult, nutidResult] = await Promise.allSettled([
      sources.wikipedia.getExtract(page.pageid, { signal }),
      page.wikibaseItem
        ? sources.wikidata.getNutid(page.wikibaseItem, { now: nowDate, signal })
        : Promise.resolve({ qid: null, lines: [] })
    ]);

    let extract = null;
    let lastRevision = page.lastRevision || null;
    if (extractResult.status === 'fulfilled') {
      const normalized = normalizeExtract(extractResult.value);
      extract = normalized.extract;
      if (normalized.lastRevision) lastRevision = normalized.lastRevision;
    } else {
      failed.add('wikipedia-extract');
    }

    let nutid = { qid: null, lines: [] };
    if (nutidResult.status === 'fulfilled') nutid = nutidResult.value || nutid;
    else failed.add('wikidata');

    const pageForCard = lastRevision && lastRevision !== page.lastRevision ? { ...page, lastRevision } : page;
    return buildCardFromPage({ page: pageForCard, extract, nutid, now: nowDate });
  }

  async function buildAreaCard({ anchor, signal, failed, nowDate }) {
    if (!anchor) return null;
    const titles = areaTitles(anchor);
    let fallback = null;

    for (const title of titles) {
      let page;
      try {
        page = await sources.wikipedia.getPageMetaByTitle(title, { signal });
      } catch (err) {
        failed.add('wikipedia-pages');
        break;
      }
      if (!page || isDisambiguationPage(page)) continue;

      let extract = null;
      let lastRevision = null;
      try {
        const normalized = normalizeExtract(await sources.wikipedia.getExtract(page.pageid, { signal }));
        extract = normalized.extract;
        lastRevision = normalized.lastRevision;
      } catch (err) {
        failed.add('wikipedia-extract');
      }
      const pageForCard = lastRevision ? { ...page, lastRevision } : page;

      if (typeof extract === 'string' && extract.trim()) {
        let nutid = { qid: null, lines: [] };
        if (page.wikibaseItem) {
          try {
            nutid = await sources.wikidata.getNutid(page.wikibaseItem, { now: nowDate, signal });
          } catch (err) {
            failed.add('wikidata');
          }
        }
        return buildCardFromPage({ page: pageForCard, extract, nutid, now: nowDate, type: 'area' });
      }

      if (!fallback) fallback = { page: pageForCard, extract };
    }

    if (fallback) {
      let nutid = { qid: null, lines: [] };
      if (fallback.page.wikibaseItem) {
        try {
          nutid = await sources.wikidata.getNutid(fallback.page.wikibaseItem, { now: nowDate, signal });
        } catch (err) {
          failed.add('wikidata');
        }
      }
      return buildCardFromPage({
        page: fallback.page,
        extract: fallback.extract,
        nutid,
        now: nowDate,
        type: 'area'
      });
    }
    return null;
  }

  async function lookup({ lat, lon, accuracyM = null, speedKmh = null, heading = null }) {
    const nowDate = now();
    const started = Date.now();
    const failed = new Set();

    if (!isInServiceBox(lat, lon)) {
      return emptyResponse({
        selection: 'unsupported',
        message: 'Vägkanten täcker Sverige och Åland.',
        meta: metaFor(started, failed, nowDate, { demo })
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), overallTimeoutMs);
    const signal = controller.signal;
    try {
      const geoPromise = attempt(() => sources.geocoder.reverse(lat, lon, { signal }), 'geocoder', failed);
      const geosearchPromise = attempt(
        () => sources.wikipedia.geosearch(lat, lon, 2000, 50, { signal }),
        'wikipedia-geosearch',
        failed
      );
      const [geo, geosearchResults] = await Promise.all([geoPromise, geosearchPromise]);

      if (geo && geo.supported === false) {
        return emptyResponse({
          selection: 'unsupported',
          message: 'Vägkanten täcker Sverige och Åland.',
          meta: metaFor(started, failed, nowDate, { demo })
        });
      }

      const anchor = geo?.anchor ? finalizeAnchor(geo.anchor, { lat, lon, accuracyM }) : null;
      const anchorSource = anchor ? osmSource() : null;

      // Ett enda geosök på 2 km räcker: rankningen släpper bara fram objekt inom 300 m,
      // plus särskilt anmärkningsvärda objekt (vikt >= 0,85) längre bort.
      const unique = mergeGeosearch(
        [Array.isArray(geosearchResults) ? geosearchResults : []],
        lat,
        lon
      ).slice(0, 50);
      let pages = [];
      if (unique.length > 0) {
        const fetched = await attempt(
          () => sources.wikipedia.getPagesByIds(unique.map((item) => item.pageid), { signal }),
          'wikipedia-pages',
          failed
        );
        pages = Array.isArray(fetched) ? fetched : [];
      }

      const pagesById = new Map(pages.map((page) => [page.pageid, page]));
      const ranked = rankCandidates({ geoResults: unique, pagesById, lat, lon, heading });
      const { top, showCandidates } = selectTop(ranked);

      if (top.length > 0) {
        const page = pagesById.get(top[0].pageid);
        if (page) {
          const card = await buildCardForPage(page, { signal, failed, nowDate });
          return {
            selection: 'object',
            message: null,
            anchor,
            anchorSource,
            candidates: top.map(toPublicCandidate),
            showCandidates,
            card,
            meta: metaFor(started, failed, nowDate, { demo })
          };
        }
      }

      const areaCard = await buildAreaCard({ anchor, signal, failed, nowDate });
      if (areaCard) {
        return {
          selection: 'area',
          message: null,
          anchor,
          anchorSource,
          candidates: [],
          showCandidates: false,
          card: areaCard,
          meta: metaFor(started, failed, nowDate, { demo })
        };
      }

      if (!anchor) {
        return emptyResponse({
          selection: 'none',
          message: 'Kunde inte hämta någon platsinformation just nu. Försök igen.',
          meta: metaFor(started, failed, nowDate, { demo })
        });
      }

      return {
        selection: 'area',
        message: null,
        anchor,
        anchorSource,
        candidates: [],
        showCandidates: false,
        card: buildAnchorOnlyAreaCard({ anchor, now: nowDate, userLat: lat, userLon: lon }),
        meta: metaFor(started, failed, nowDate, { demo })
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function getPlace(pageid) {
    const started = Date.now();
    const failed = new Set();
    const nowDate = now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), overallTimeoutMs);
    try {
      const id = Number(pageid);
      let pages;
      try {
        pages = await sources.wikipedia.getPagesByIds([id], { signal: controller.signal });
      } catch (err) {
        throw new SourceError('wikipedia', err?.code || 'http_error', 'Kunde inte hämta platsen just nu.', { cause: err });
      }
      const page = (pages || []).find((p) => p.pageid === id && !p.missing);
      if (!page) return null;
      const card = await buildCardForPage(page, { signal: controller.signal, failed, nowDate });
      return { card, meta: metaFor(started, failed, nowDate, { demo }) };
    } finally {
      clearTimeout(timer);
    }
  }

  return { lookup, getPlace };
}
