import { SourceError } from '../errors.js';

const API_DEFAULT = 'https://sv.wikipedia.org/w/api.php';

const TTL = {
  geosearch: 6 * 60 * 60 * 1000,
  page: 24 * 60 * 60 * 1000,
  extract: 24 * 60 * 60 * 1000,
  missing: 10 * 60 * 1000
};

function normalizeTitle(title) {
  return String(title).trim().replace(/_/g, ' ').replace(/\s+/g, ' ').toLowerCase();
}

function mapPage(p) {
  if (!p || p.missing) return null;
  const coord = Array.isArray(p.coordinates) && p.coordinates.length > 0 ? p.coordinates[0] : null;
  const lat = coord ? Number(coord.lat) : null;
  const lon = coord ? Number(coord.lon) : null;
  return {
    pageid: p.pageid,
    title: p.title,
    length: Number(p.length) || 0,
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    categories: (Array.isArray(p.categories) ? p.categories : [])
      .map((c) => String(c?.title || '').replace(/^Kategori:/, ''))
      .filter(Boolean),
    wikibaseItem: p.pageprops?.wikibase_item || null,
    lastRevision: Array.isArray(p.revisions) && p.revisions[0]?.timestamp ? p.revisions[0].timestamp : null
  };
}

/**
 * Wikimedia-API: geosök, sidmetadata och textutdrag.
 * Källa: sv.wikipedia.org (CC BY-SA 4.0). Alla svar cachas och förfrågningarna görs artigt.
 */
export function createWikipediaSource({
  getJson,
  cache,
  apiUrl = API_DEFAULT,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
}) {
  async function request(params, { signal } = {}) {
    const url = new URL(apiUrl);
    url.search = new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString();
    let data;
    try {
      data = await getJson(url.toString(), { signal, timeoutMs: 4500, retries: 2 });
    } catch (err) {
      if (err?.name === 'SourceError') throw err;
      throw new SourceError('wikipedia', err?.code || 'http_error', 'Wikipedia kunde inte nås.', { cause: err });
    }
    if (data?.error) {
      throw new SourceError('wikipedia', data.error.code || 'api_error', 'Wikipedia svarade med ett fel.');
    }
    return data;
  }

  async function geosearchOnce(lat, lon, radiusM, limit, signal) {
    const data = await request(
      {
        action: 'query',
        list: 'geosearch',
        gscoord: `${lat}|${lon}`,
        gsradius: String(Math.max(10, Math.min(10000, Math.round(radiusM)))),
        gslimit: String(limit),
        gsnamespace: '0'
      },
      { signal }
    );
    const list = data?.query?.geosearch || [];
    return list.map((item) => ({
      pageid: item.pageid,
      title: item.title,
      lat: Number(item.lat),
      lon: Number(item.lon),
      dist: Number(item.dist)
    }));
  }

  async function geosearch(lat, lon, radiusM, limit = 50, { signal } = {}) {
    const key = `wiki:geo:${lat.toFixed(3)}:${lon.toFixed(3)}:${Math.round(radiusM)}:${limit}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;

    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = await geosearchOnce(lat, lon, radiusM, limit, signal);
        cache.set(key, result, TTL.geosearch);
        return result;
      } catch (err) {
        lastError = err;
        const busy = err instanceof SourceError && err.code === 'cirrussearch-too-busy-error';
        if (!busy || attempt === 2 || signal?.aborted) break;
        await sleep(350 * (attempt + 1));
      }
    }
    throw lastError || new SourceError('wikipedia', 'geosearch_failed', 'Platssökningen kunde inte genomföras.');
  }

  // Flera sidor i samma anrop får inte kombinera pageids med rvlimit (MediaWiki invalidparammix).
  // Revisionsdatum hämtas därför i den enkla sidextraktionen i stället.
  const PAGE_PROPS_MULTI = 'info|categories|pageprops|coordinates';
  const PAGE_PROPS_SINGLE = 'info|categories|pageprops|coordinates|revisions';

  async function getPagesByIds(ids, { signal } = {}) {
    const unique = [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    const out = new Map();
    const missing = [];

    for (const id of unique) {
      const hit = cache.get(`wiki:page:${id}`);
      if (hit !== undefined) out.set(id, hit);
      else missing.push(id);
    }

    for (let i = 0; i < missing.length; i += 50) {
      const chunk = missing.slice(i, i + 50);
      const data = await request(
        {
          action: 'query',
          pageids: chunk.join('|'),
          prop: PAGE_PROPS_MULTI,
          cllimit: '500',
          clshow: '!hidden',
          redirects: '1'
        },
        { signal }
      );
      const pages = data?.query?.pages || [];
      const byId = new Map();
      for (const p of pages) {
        const meta = mapPage(p);
        if (meta) {
          byId.set(p.pageid, meta);
          cache.set(`wiki:page:${p.pageid}`, meta, TTL.page);
        }
      }
      for (const id of chunk) {
        const meta = byId.get(id);
        if (meta) out.set(id, meta);
        else {
          const miss = { pageid: id, missing: true };
          cache.set(`wiki:page:${id}`, miss, TTL.missing);
          out.set(id, miss);
        }
      }
    }

    return unique.map((id) => out.get(id)).filter((p) => p && !p.missing);
  }

  async function getPageMetaByTitle(title, { signal } = {}) {
    if (typeof title !== 'string' || !title.trim()) return null;
    const normalized = normalizeTitle(title);
    const titleKey = `wiki:title:${normalized}`;
    const hit = cache.get(titleKey);
    if (hit !== undefined) return hit && !hit.missing ? hit : null;

    const data = await request(
      {
        action: 'query',
        titles: title.trim(),
        prop: PAGE_PROPS_SINGLE,
        cllimit: '500',
        clshow: '!hidden',
        rvprop: 'timestamp',
        rvlimit: '1',
        redirects: '1'
      },
      { signal }
    );
    const pages = data?.query?.pages || [];
    const found = pages.find((p) => !p.missing) || null;
    const meta = found ? mapPage(found) : null;
    if (meta) {
      cache.set(`wiki:page:${meta.pageid}`, meta, TTL.page);
      cache.set(titleKey, meta, TTL.page);
      return meta;
    }
    cache.set(titleKey, { missing: true }, TTL.missing);
    return null;
  }

  async function getExtract(pageid, { signal } = {}) {
    const id = Number(pageid);
    if (!Number.isInteger(id) || id <= 0) return null;
    const key = `wiki:extract:${id}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;

    const data = await request(
      {
        action: 'query',
        pageids: String(id),
        prop: 'extracts|revisions',
        explaintext: '1',
        exlimit: '1',
        rvprop: 'timestamp',
        rvlimit: '1',
        redirects: '1'
      },
      { signal }
    );
    const page = (data?.query?.pages || []).find((p) => !p.missing);
    if (!page) {
      cache.set(key, null, TTL.missing);
      return null;
    }
    const value = {
      extract: typeof page.extract === 'string' ? page.extract : null,
      lastRevision: Array.isArray(page.revisions) && page.revisions[0]?.timestamp ? page.revisions[0].timestamp : null
    };
    cache.set(key, value, value.extract == null ? TTL.missing : TTL.extract);
    return value;
  }

  return { geosearch, getPagesByIds, getPageMetaByTitle, getExtract };
}
