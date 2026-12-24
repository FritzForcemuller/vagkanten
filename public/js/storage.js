import { haversineMeters } from './geo.js';

const PREFIX = 'vagkanten.v1.';
const KEYS = {
  saved: 'saved',
  history: 'history',
  settings: 'settings',
  cache: 'cache',
  lastCard: 'lastCard'
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_TTL_MS = 30 * DAY_MS;
const CACHE_TTL_MS = 30 * DAY_MS;
const HISTORY_DEDUPE_MS = 10 * 60 * 1000;
const MAX_SAVED = 200;
const MAX_HISTORY = 100;
const MAX_CACHE = 60;

function defaultBackend() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isCardLike(card) {
  return !!card && typeof card === 'object' && typeof card.id === 'string' && typeof card.title === 'string' && card.history && Array.isArray(card.today);
}

function isEntry(entry) {
  return !!entry && typeof entry === 'object' && isCardLike(entry.card);
}

function validTimestamp(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

/**
 * Lokal lagring i webbläsaren. Inga konton, ingen server.
 * Går att testa med en injicerad lagring (eller null för minne).
 */
export function createStore(backend = defaultBackend(), { now = () => Date.now() } = {}) {
  const memory = new Map();
  let useMemory = !backend || typeof backend.getItem !== 'function' || typeof backend.setItem !== 'function';

  function rawGet(key) {
    const full = PREFIX + key;
    if (!useMemory) {
      try {
        const value = backend.getItem(full);
        if (value !== null) return value;
      } catch {
        useMemory = true;
      }
    }
    return memory.has(full) ? memory.get(full) : null;
  }

  function rawSet(key, value) {
    const full = PREFIX + key;
    if (!useMemory) {
      try {
        backend.setItem(full, value);
        return;
      } catch {
        useMemory = true;
      }
    }
    memory.set(full, value);
  }

  function rawRemove(key) {
    const full = PREFIX + key;
    memory.delete(full);
    if (!useMemory) {
      try {
        backend.removeItem(full);
      } catch {
        // ignorera
      }
    } else if (backend && typeof backend.removeItem === 'function') {
      try {
        backend.removeItem(full);
      } catch {
        // ignorera
      }
    }
  }

  function readJson(key, fallback) {
    const raw = rawGet(key);
    if (raw == null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    rawSet(key, JSON.stringify(value));
  }

  function nowMs() {
    return now();
  }

  // ---------- Sparade platser ----------
  function getSaved() {
    const data = readJson(KEYS.saved, []);
    if (!Array.isArray(data)) return [];
    return data.filter(isEntry);
  }

  function savePlace({ card, anchor = null, anchorSource = null, demo = false }) {
    if (!isCardLike(card)) return getSaved();
    const list = getSaved().filter((entry) => entry.card.id !== card.id);
    list.unshift({
      card,
      anchor: anchor || null,
      anchorSource: anchorSource || null,
      savedAt: new Date(nowMs()).toISOString(),
      demo: !!demo
    });
    const trimmed = list.slice(0, MAX_SAVED);
    writeJson(KEYS.saved, trimmed);
    return trimmed;
  }

  function removeSaved(id) {
    const list = getSaved().filter((entry) => entry.card.id !== id);
    writeJson(KEYS.saved, list);
    return list;
  }

  function isSaved(id) {
    return getSaved().some((entry) => entry.card.id === id);
  }

  // ---------- Inställningar ----------
  function getSettings() {
    const stored = readJson(KEYS.settings, null);
    const historyEnabled = stored && typeof stored.historyEnabled === 'boolean' ? stored.historyEnabled : true;
    return { historyEnabled };
  }

  function updateSettings(patch = {}) {
    const current = getSettings();
    const next = {
      historyEnabled: typeof patch.historyEnabled === 'boolean' ? patch.historyEnabled : current.historyEnabled
    };
    writeJson(KEYS.settings, next);
    return next;
  }

  // ---------- Historik (30 dagar) ----------
  function pruneHistory(list) {
    const cutoff = nowMs() - HISTORY_TTL_MS;
    return list
      .filter((entry) => isEntry(entry) && validTimestamp(entry.timestamp) && Date.parse(entry.timestamp) >= cutoff)
      .slice(0, MAX_HISTORY);
  }

  function getHistory() {
    const raw = readJson(KEYS.history, []);
    if (!Array.isArray(raw)) return [];
    const pruned = pruneHistory(raw);
    if (pruned.length !== raw.length) writeJson(KEYS.history, pruned);
    return pruned;
  }

  function addHistory({ card, anchor = null, anchorSource = null, demo = false }) {
    if (!isCardLike(card)) return null;
    if (!getSettings().historyEnabled) return null;
    const list = getHistory();
    const timestampMs = nowMs();
    const first = list[0];
    if (first && first.cardId === card.id && validTimestamp(first.timestamp) && timestampMs - Date.parse(first.timestamp) < HISTORY_DEDUPE_MS) {
      first.timestamp = new Date(timestampMs).toISOString();
      first.card = card;
      first.anchor = anchor || null;
      first.anchorSource = anchorSource || null;
      first.demo = !!demo;
      writeJson(KEYS.history, list);
      return first;
    }
    const entry = {
      id: `${card.id}|${timestampMs}`,
      cardId: card.id,
      timestamp: new Date(timestampMs).toISOString(),
      card,
      anchor: anchor || null,
      anchorSource: anchorSource || null,
      demo: !!demo
    };
    list.unshift(entry);
    const trimmed = list.slice(0, MAX_HISTORY);
    writeJson(KEYS.history, trimmed);
    return entry;
  }

  function clearHistory() {
    writeJson(KEYS.history, []);
  }

  // ---------- Kortcache (30 dagar) ----------
  function pruneCache(list) {
    const cutoff = nowMs() - CACHE_TTL_MS;
    return list
      .filter(
        (entry) =>
          isEntry(entry) &&
          Number.isFinite(entry.lat) &&
          Number.isFinite(entry.lon) &&
          validTimestamp(entry.cachedAt) &&
          Date.parse(entry.cachedAt) >= cutoff
      )
      .slice(0, MAX_CACHE);
  }

  function getCache() {
    const raw = readJson(KEYS.cache, []);
    if (!Array.isArray(raw)) return [];
    const pruned = pruneCache(raw);
    if (pruned.length !== raw.length) writeJson(KEYS.cache, pruned);
    return pruned;
  }

  function cacheLookup({ card, anchor = null, anchorSource = null, lat, lon, demo = false }) {
    if (!isCardLike(card) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const list = getCache().filter((entry) => entry.card.id !== card.id);
    const entry = {
      card,
      anchor: anchor || null,
      anchorSource: anchorSource || null,
      lat,
      lon,
      cachedAt: new Date(nowMs()).toISOString(),
      demo: !!demo
    };
    list.unshift(entry);
    writeJson(KEYS.cache, list.slice(0, MAX_CACHE));
    return entry;
  }

  /** Närmaste cachade kort inom maxKm (för offline-läge). */
  function findCachedNear(lat, lon, maxKm = 25) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const maxMeters = maxKm * 1000;
    let best = null;
    for (const entry of getCache()) {
      const distanceM = haversineMeters(lat, lon, entry.lat, entry.lon);
      if (distanceM <= maxMeters && (!best || distanceM < best.distanceM)) {
        best = { ...entry, distanceM };
      }
    }
    return best;
  }

  // ---------- Senast visade kort ----------
  function getLastCard() {
    const entry = readJson(KEYS.lastCard, null);
    if (!isEntry(entry) || !validTimestamp(entry.cachedAt)) return null;
    return entry;
  }

  function setLastCard({ card, anchor = null, anchorSource = null, demo = false, cachedAt = null }) {
    if (!isCardLike(card)) return null;
    const entry = {
      card,
      anchor: anchor || null,
      anchorSource: anchorSource || null,
      cachedAt: cachedAt || new Date(nowMs()).toISOString(),
      demo: !!demo
    };
    writeJson(KEYS.lastCard, entry);
    return entry;
  }

  // ---------- Radera allt ----------
  function clearAll() {
    for (const key of Object.values(KEYS)) rawRemove(key);
    memory.clear();
  }

  function counts() {
    return { saved: getSaved().length, history: getHistory().length, cache: getCache().length };
  }

  /** Bara för testning/diagnostik. */
  function _dump() {
    const out = {};
    for (const [name, key] of Object.entries(KEYS)) out[name] = readJson(key, null);
    return out;
  }

  return {
    getSaved,
    savePlace,
    removeSaved,
    isSaved,
    getSettings,
    updateSettings,
    getHistory,
    addHistory,
    clearHistory,
    getCache,
    cacheLookup,
    findCachedNear,
    getLastCard,
    setLastCard,
    clearAll,
    counts,
    _dump
  };
}
