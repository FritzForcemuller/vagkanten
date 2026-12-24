/**
 * Enkel TTL-cache med LRU-liknande utrymning (Map behåller insättningsordning).
 * Ingen persistens och ingen delning mellan processer – passar den stateless backenden.
 */
export class TtlCache {
  constructor({ now = () => Date.now(), maxEntries = 3000 } = {}) {
    this.now = now;
    this.maxEntries = maxEntries;
    this.items = new Map();
  }

  get(key) {
    const entry = this.items.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.items.delete(key);
      return undefined;
    }
    // Flytta till slutet (nyast)
    this.items.delete(key);
    this.items.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs) {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) return;
    if (this.items.has(key)) this.items.delete(key);
    this.items.set(key, { value, expiresAt: this.now() + ttlMs });
    while (this.items.size > this.maxEntries) {
      const oldestKey = this.items.keys().next().value;
      this.items.delete(oldestKey);
    }
  }

  delete(key) {
    this.items.delete(key);
  }

  clear() {
    this.items.clear();
  }

  get size() {
    return this.items.size;
  }
}
