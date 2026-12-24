import { SourceError } from '../errors.js';
import { dateInStockholm } from '../dates.js';

const API_DEFAULT = 'https://www.wikidata.org/w/api.php';

function collectP31Ids(claims) {
  const ids = [];
  for (const statement of claims?.P31 || []) {
    if (statement?.rank === 'deprecated') continue;
    const id = statement?.mainsnak?.datavalue?.value?.id;
    if (typeof id === 'string' && /^Q\d+$/.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Bygger högst tre nutidsrader ur Wikidata-påståenden. Rena funktioner, testbara med fixturer.
 * - "Typ: ..." från P31 (instance of), med svenska etiketter.
 * - "Folkmängd: ... (år)" från P1082, men bara om uppgiften är högst 10 år gammal.
 * Inga rader hittas på.
 */
export function buildNutidLines(claims, getLabel, { now = new Date(), accessedAt = dateInStockholm(now) } = {}) {
  const lines = [];
  const currentYear = Number(String(accessedAt).slice(0, 4));

  const p31 = (claims?.P31 || []).filter((s) => s?.rank !== 'deprecated');
  const ordered = [...p31.filter((s) => s.rank === 'preferred'), ...p31.filter((s) => s.rank !== 'preferred')];
  const labels = [];
  for (const statement of ordered) {
    const id = statement?.mainsnak?.datavalue?.value?.id;
    const label = id && typeof getLabel === 'function' ? getLabel(id) : null;
    if (label && !labels.includes(String(label))) labels.push(String(label));
    if (labels.length >= 3) break;
  }
  if (labels.length > 0) {
    lines.push({ text: `Typ: ${labels.join(', ')}`, sourceId: 'wikidata', date: accessedAt });
  }

  const population = (claims?.P1082 || []).filter((s) => s?.rank !== 'deprecated');
  if (population.length > 0) {
    const preferred = population.filter((s) => s.rank === 'preferred');
    const pool = preferred.length > 0 ? preferred : population;
    let best = null;
    for (const statement of pool) {
      const rawAmount = statement?.mainsnak?.datavalue?.value?.amount;
      if (typeof rawAmount !== 'string') continue;
      const amount = Number(rawAmount.replace('+', ''));
      if (!Number.isFinite(amount)) continue;
      const rawTime = statement?.qualifiers?.P585?.[0]?.datavalue?.value?.time;
      const match = typeof rawTime === 'string' ? rawTime.match(/^[+-]?(\d{4})/) : null;
      if (!match) continue;
      const year = Number(match[1]);
      if (!Number.isFinite(year) || year > currentYear + 1) continue;
      if (!best || year > best.year) best = { year, amount };
    }
    if (best && best.year >= currentYear - 10) {
      const formatted = new Intl.NumberFormat('sv-SE').format(Math.round(best.amount));
      lines.push({ text: `Folkmängd: ${formatted} (${best.year})`, sourceId: 'wikidata', date: accessedAt });
    }
  }

  return lines.slice(0, 3);
}

/**
 * Wikidata-API: påståenden och etiketter. CC0.
 */
export function createWikidataSource({ getJson, cache, apiUrl = API_DEFAULT, now = () => new Date() }) {
  const TTL = {
    entity: 24 * 60 * 60 * 1000,
    label: 30 * 24 * 60 * 60 * 1000,
    missing: 60 * 60 * 1000
  };

  async function request(params, { signal } = {}) {
    const url = new URL(apiUrl);
    url.search = new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString();
    let data;
    try {
      data = await getJson(url.toString(), { signal, timeoutMs: 4500, retries: 2 });
    } catch (err) {
      throw new SourceError('wikidata', err?.code || 'http_error', 'Wikidata kunde inte nås.', { cause: err });
    }
    if (data?.error) throw new SourceError('wikidata', data.error.code || 'api_error', 'Wikidata svarade med ett fel.');
    return data;
  }

  async function getEntity(qid, { signal } = {}) {
    const id = String(qid || '');
    if (!/^Q\d+$/.test(id)) return null;
    const key = `wd:entity:${id}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;

    const data = await request({ action: 'wbgetentities', ids: id, props: 'claims' }, { signal });
    const entity = data?.entities?.[id];
    const value = entity && !entity.missing ? { qid: id, claims: entity.claims || {} } : null;
    cache.set(key, value, value ? TTL.entity : TTL.missing);
    return value;
  }

  async function getLabels(qids, { signal } = {}) {
    const unique = [...new Set((qids || []).filter((q) => /^Q\d+$/.test(String(q))).map(String))];
    const labels = new Map();
    const missing = [];

    for (const qid of unique) {
      const hit = cache.get(`wd:label:${qid}`);
      if (hit !== undefined) {
        if (hit !== null) labels.set(qid, hit);
      } else {
        missing.push(qid);
      }
    }

    for (let i = 0; i < missing.length; i += 50) {
      const chunk = missing.slice(i, i + 50);
      const data = await request(
        { action: 'wbgetentities', ids: chunk.join('|'), props: 'labels', languages: 'sv|en', languagefallback: '1' },
        { signal }
      );
      const entities = data?.entities || {};
      for (const qid of chunk) {
        const entity = entities[qid];
        const label = entity?.labels?.sv?.value || entity?.labels?.en?.value || null;
        cache.set(`wd:label:${qid}`, label, label ? TTL.label : TTL.missing);
        if (label) labels.set(qid, label);
      }
    }

    return labels;
  }

  async function getNutid(qid, { now: nowArg, signal } = {}) {
    const id = String(qid || '');
    if (!/^Q\d+$/.test(id)) return { qid: null, lines: [] };
    const at = nowArg instanceof Date ? nowArg : new Date(nowArg ?? now());
    const entity = await getEntity(id, { signal });
    if (!entity) return { qid: id, lines: [] };
    const p31ids = collectP31Ids(entity.claims);
    const labels = p31ids.length > 0 ? await getLabels(p31ids, { signal }) : new Map();
    const accessedAt = dateInStockholm(at);
    const lines = buildNutidLines(entity.claims, (labelId) => labels.get(labelId) || null, { now: at, accessedAt });
    return { qid: id, lines };
  }

  return { getEntity, getLabels, getNutid };
}
