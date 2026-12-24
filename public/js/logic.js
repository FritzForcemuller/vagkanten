import { compassLabel, formatDistanceMeters } from './geo.js';

const KIND_ICONS = {
  kyrka: 'i-church',
  slott: 'i-castle',
  nationalpark: 'i-nature',
  naturreservat: 'i-nature',
  natur: 'i-nature',
  sjo: 'i-water',
  fornminne: 'i-rune',
  museum: 'i-museum',
  park: 'i-nature',
  ort: 'i-place',
  station: 'i-station',
  torg: 'i-square',
  byggnad: 'i-building',
  skola: 'i-school',
  idrott: 'i-sport',
  gata: 'i-road',
  omrade: 'i-area',
  plats: 'i-place'
};

export function iconIdForKind(kind) {
  return KIND_ICONS[kind] || 'i-place';
}

/**
 * Två rader om var användaren är. Fungerar för både Sverige och Åland.
 * - Nära orten (< 500 m): "Du är i Vingåker, Södermanlands län" + kommun.
 * - Längre bort: "Du är i Vingåkers kommun, Södermanlands län" + "ca 2 km sydväst om Vingåker".
 * - På Åland visas alltid Åland (inte län) och kommun när den kan bestämmas.
 */
export function anchorLines(anchor) {
  if (!anchor) {
    return { line1: 'Du är på en plats vi inte kunde bestämma exakt.', line2: '', approximate: false };
  }
  const locality = anchor.locality || null;
  const municipality = anchor.municipality || null;
  const region = anchor.region || null;
  const isAland = !!anchor.isAland;
  const dist = Number.isFinite(anchor.distanceM) ? anchor.distanceM : null;
  const nearLocality = dist != null && dist < 500;
  const approximate = !!anchor.isApproximate;

  let line1 = '';
  let mainName = null;

  if (!locality && !municipality) {
    if (isAland) line1 = 'Du är på Åland';
    else if (region) line1 = `Du är i ${region}`;
    else line1 = 'Du är i området';
  } else if (nearLocality && locality) {
    mainName = locality;
    line1 = isAland ? `Du är i ${locality}, Åland` : `Du är i ${locality}${region ? `, ${region}` : ''}`;
  } else if (municipality) {
    mainName = municipality;
    line1 = isAland ? `Du är i ${municipality}, Åland` : `Du är i ${municipality}${region ? `, ${region}` : ''}`;
  } else {
    mainName = locality;
    line1 = isAland
      ? `Du är i närheten av ${locality}, Åland`
      : `Du är i närheten av ${locality}${region ? `, ${region}` : ''}`;
  }

  const details = [];
  if (isAland) {
    if (nearLocality && municipality && municipality !== locality) details.push(municipality);
  } else if (municipality && municipality !== mainName && municipality !== locality) {
    details.push(municipality);
  }

  if (locality && !nearLocality) {
    if (dist != null) {
      const direction = compassLabel(anchor.bearing);
      const suffix = isAland && locality === municipality ? ' (tätorten)' : '';
      details.push(`ca ${formatDistanceMeters(dist)}${direction ? ` ${direction}` : ''} om ${locality}${suffix}`);
    } else if (mainName !== locality) {
      details.push(`Närmaste ort: ${locality}`);
    }
  }

  return { line1, line2: details.join(' · '), approximate };
}

const DATE_TIME_SV = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Stockholm',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit'
});

/** "2026-12-23 14:05" i svensk tid. */
export function formatDateTimeSv(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return DATE_TIME_SV.format(date).replace(/,/g, '').replace(/\s+/g, ' ').trim();
}

export function isWithinHours(isoValue, hours, nowMs = Date.now()) {
  const time = Date.parse(isoValue);
  if (!Number.isFinite(time)) return false;
  return nowMs - time <= hours * 60 * 60 * 1000 && nowMs - time >= 0;
}

export function uniqueSources(...groups) {
  const map = new Map();
  for (const group of groups) {
    for (const source of group || []) {
      if (!source || !source.id || map.has(source.id)) continue;
      map.set(source.id, source);
    }
  }
  return [...map.values()];
}

export function formatSourceLine(source) {
  const attribution = source.attribution || source.name || source.id || '';
  const license = source.license || '';
  if (!attribution) return license;
  if (!license || attribution.includes(license)) return attribution;
  return `${attribution} (${license})`;
}

/** Texten som används för delning (och för uppläsning av källor vid behov). */
export function buildShareText({ card, anchor, anchorSource }) {
  const lines = [card.title];
  const a = anchorLines(anchor);
  if (a.line1) lines.push(a.line1);
  if (a.line2) lines.push(a.line2);
  const history = (card.history?.short || []).join(' ').trim();
  if (history) lines.push('', 'Historia:', history);
  if (card.today?.length) {
    lines.push('', 'Idag:', ...card.today.map((line) => `· ${line.text}`));
  }
  const sources = uniqueSources([anchorSource], card.sources);
  if (sources.length) {
    lines.push('', 'Källor:');
    for (const source of sources) {
      const suffix = source.url ? ` – ${source.url}` : '';
      lines.push(`· ${formatSourceLine(source)}${suffix}`);
    }
  }
  if (card.meta?.accessedAt) lines.push('', `Hämtat ${card.meta.accessedAt}.`);
  lines.push('', 'Vägkanten – var är jag?');
  return lines.join('\n');
}

export function speechTextFor({ card, anchor, expanded = false }) {
  const parts = [card.title];
  const a = anchorLines(anchor);
  if (a.line1) parts.push(a.line1);
  if (a.line2) parts.push(a.line2);
  const history = expanded && card.history?.long ? card.history.long : (card.history?.short || []).join(' ').trim();
  if (history) {
    parts.push('Historia.');
    parts.push(history);
  }
  if (card.today?.length) {
    parts.push('Idag.');
    for (const line of card.today) {
      const text = String(line.text || '').trim();
      if (text) parts.push(/[.!?]$/.test(text) ? text : `${text}.`);
    }
  }
  return parts.join(' ');
}
