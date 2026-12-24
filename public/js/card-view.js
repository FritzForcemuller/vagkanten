import { anchorLines, formatDateTimeSv, iconIdForKind, uniqueSources } from './logic.js';
import { formatDistanceMeters } from './geo.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/**
 * Skapar ett DOM-element. All text sätts som textnoder (aldrig innerHTML).
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') {
      node.textContent = String(value);
      continue;
    }
    if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function pixelIcon(symbolId, className = 'pixel-icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${symbolId}`);
  use.setAttributeNS(XLINK_NS, 'xlink:href', `#${symbolId}`);
  svg.append(use);
  return svg;
}

export function safeHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function externalLink(url, text, attrs = {}) {
  const safe = safeHttpUrl(url);
  if (!safe) return el('span', {}, [text]);
  return el('a', { href: safe, target: '_blank', rel: 'noopener noreferrer', ...attrs }, [text]);
}

function sourceTag(sourceId, source) {
  const fallback = sourceId === 'wikidata' ? 'Wikidata' : sourceId === 'wikipedia' ? 'Wikipedia' : sourceId;
  const label = source?.name || fallback;
  const name = source?.url ? externalLink(source.url, label) : document.createTextNode(label);
  return el('span', {}, ['[Källa: ', name, ']']);
}

/**
 * Renderar ett platskort eller områdeskort i en container.
 * Allt innehåll kommer från vår backend; text sätts säkert och länkar valideras (endast https).
 */
export function renderCard(container, vm = {}) {
  const {
    card,
    anchor = null,
    anchorSource = null,
    candidates = [],
    showCandidates = false,
    selectedId = null,
    expanded = false,
    isSaved = false,
    notice = null,
    retryLookup = false,
    driving = false,
    failedSources = [],
    inlineError = null,
    speechSupported = false,
    speechActive = false
  } = vm;

  const sources = Array.isArray(card.sources) ? card.sources : [];
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const allSources = uniqueSources([anchorSource], sources);
  const a = anchorLines(anchor);

  const titleBar = el('div', { class: 'title-bar' }, [
    pixelIcon(iconIdForKind(card.kind)),
    el('h1', { id: 'card-title', tabindex: '-1', text: card.title })
  ]);

  const body = el('div', { class: 'window-body' });

  // Var är du?
  const anchorChildren = [a.line1];
  if (a.approximate) anchorChildren.push(el('span', { class: 'tag', text: 'Platsen är ungefärlig' }));
  body.append(el('p', { class: 'anchor-line' }, anchorChildren));

  const metaChildren = [];
  if (a.line2) metaChildren.push(`${a.line2} `);
  if (anchorSource) {
    if (metaChildren.length > 0) metaChildren.push('· ');
    metaChildren.push('Platsdata: ');
    metaChildren.push(externalLink(anchorSource.url, anchorSource.attribution || anchorSource.name || 'OpenStreetMap'));
    if (anchorSource.license) metaChildren.push(` (${anchorSource.license})`);
  }
  if (metaChildren.length > 0) body.append(el('p', { class: 'anchor-meta' }, metaChildren));

  if (notice) {
    const noticeChildren = [notice];
    if (retryLookup) {
      noticeChildren.push(' ');
      noticeChildren.push(el('button', { type: 'button', class: 'link-button', 'data-action': 'retry-lookup', text: 'Försök igen' }));
    }
    body.append(el('div', { class: 'notice', role: 'note' }, noticeChildren));
  }

  if (card.type === 'area') {
    body.append(el('p', { class: 'notice area-note', text: 'Detta gäller området, inte en viss plats.' }));
  }

  // Kandidater (klickbara chips) – visas inte i körläge.
  if (showCandidates && candidates.length > 1 && !driving) {
    const chipButtons = candidates.map((candidate) => {
      const current = candidate.id === selectedId;
      return el(
        'button',
        {
          type: 'button',
          class: 'chip',
          'data-chip-id': candidate.id,
          'aria-pressed': current ? 'true' : 'false'
        },
        [
          pixelIcon(iconIdForKind(candidate.kind)),
          el('span', { class: 'chip-text' }, [
            el('span', { text: candidate.title }),
            ' ',
            el('span', { class: 'chip-meta', text: `${candidate.kindLabel} · ${formatDistanceMeters(candidate.distanceM)}` })
          ])
        ]
      );
    });
    body.append(
      el('div', { class: 'chips-block' }, [
        el('p', { class: 'chips-prompt', text: 'Är det något av detta?' }),
        el('div', { class: 'chips', role: 'group', 'aria-label': 'Andra platser i närheten' }, chipButtons)
      ])
    );
  }
  if (inlineError) body.append(el('p', { class: 'inline-error', role: 'alert', text: inlineError }));

  body.append(el('hr', { class: 'rule' }));

  // Historia
  const historySection = el('section', { class: 'block history-block', 'aria-labelledby': 'history-heading' });
  historySection.append(el('h2', { class: 'section-heading', id: 'history-heading', text: 'Historia' }));

  const shortText = (card.history?.short || []).join(' ').trim();
  const longText = card.history?.long || null;
  const failedHistory = Array.isArray(failedSources) && failedSources.includes('wikipedia-extract');
  const displayHistory = shortText
    ? expanded && longText
      ? longText
      : shortText
    : failedHistory
      ? 'Historik kunde inte hämtas just nu.'
      : 'Ingen historik finns tillgänglig.';

  historySection.append(
    el('div', { id: 'history-text', class: `history-text${speechActive && shortText ? ' speaking' : ''}` }, [
      el('p', { class: shortText ? null : 'muted', text: displayHistory })
    ])
  );

  if (longText && shortText && !driving) {
    historySection.append(
      el('p', { class: 'history-more' }, [
        el('button', {
          type: 'button',
          class: 'link-button',
          'data-action': 'toggle-more',
          'aria-expanded': expanded ? 'true' : 'false',
          'aria-controls': 'history-text',
          text: expanded ? 'Visa mindre' : 'Läs mer'
        })
      ])
    );
  }

  const historyTags = [];
  const wikiSource = sourceById.get('wikipedia');
  if (shortText || wikiSource) {
    historyTags.push(sourceTag('wikipedia', wikiSource));
    if (card.history?.updatedAt) historyTags.push(el('span', { text: `Uppdaterad ${card.history.updatedAt}` }));
    historyTags.push(el('span', { text: 'Utdrag ur källan' }));
  }
  if (historyTags.length > 0) historySection.append(el('div', { class: 'source-tags' }, historyTags));

  body.append(historySection, el('hr', { class: 'rule' }));

  // Idag
  const todaySection = el('section', { class: 'block today-block', 'aria-labelledby': 'today-heading' });
  todaySection.append(el('h2', { class: 'section-heading', id: 'today-heading', text: 'Idag' }));
  const today = Array.isArray(card.today) ? card.today : [];
  if (today.length > 0) {
    const list = el('ul', { class: `today-list${speechActive ? ' speaking' : ''}` }, today.map((line) => el('li', {}, [line.text])));
    todaySection.append(list);
    const tags = [];
    const ids = [...new Set(today.map((line) => line.sourceId).filter(Boolean))];
    for (const id of ids) tags.push(sourceTag(id, sourceById.get(id)));
    const dates = [...new Set(today.map((line) => line.date).filter(Boolean))];
    if (dates.length > 0) tags.push(el('span', { text: `Hämtad ${dates.join(', ')}` }));
    if (tags.length > 0) todaySection.append(el('div', { class: 'source-tags' }, tags));
  } else {
    const failedToday = Array.isArray(failedSources) && failedSources.includes('wikidata');
    todaySection.append(
      el('p', {
        class: 'history-text muted',
        text: failedToday ? 'Nutidsinformation kunde inte hämtas just nu.' : 'Ingen nutidsinformation finns tillgänglig.'
      })
    );
  }
  body.append(todaySection);

  // Praktiskt (ingår i V1, men kan visas om ett sparat kort har sådana rader)
  if (Array.isArray(card.practical) && card.practical.length > 0) {
    body.append(el('hr', { class: 'rule' }));
    const items = card.practical.map((item) => el('li', {}, [typeof item === 'string' ? item : item?.text || '']));
    body.append(
      el('section', { class: 'block', 'aria-labelledby': 'practical-heading' }, [
        el('h2', { class: 'section-heading', id: 'practical-heading', text: 'Bra att veta' }),
        el('ul', { class: 'today-list' }, items)
      ])
    );
  }

  // Åtgärder
  const actions = el('div', { class: 'card-actions' });
  const speechButton = speechSupported
    ? el(
        'button',
        {
          type: 'button',
          class: 'btn btn-primary btn-speak',
          'data-action': 'speak',
          'aria-pressed': speechActive ? 'true' : 'false'
        },
        [pixelIcon('i-sound'), el('span', { text: speechActive ? 'STOPPA UPPLÄSNING' : 'LÄS UPP' })]
      )
    : null;
  if (speechButton) actions.append(speechButton);

  if (!driving) {
    actions.append(
      el('button', { type: 'button', class: 'btn', 'data-action': 'toggle-save', 'aria-pressed': isSaved ? 'true' : 'false' }, [
        pixelIcon('i-star'),
        el('span', { text: isSaved ? 'SPARAD' : 'SPARA' })
      ]),
      el('button', { type: 'button', class: 'btn', 'data-action': 'share' }, [pixelIcon('i-share'), el('span', { text: 'DELA' })])
    );
    if (Number.isFinite(card.lat) && Number.isFinite(card.lon)) {
      const mapUrl = `https://www.openstreetmap.org/?mlat=${card.lat}&mlon=${card.lon}#map=16/${card.lat}/${card.lon}`;
      actions.append(
        el('a', { class: 'btn', href: mapUrl, target: '_blank', rel: 'noopener noreferrer' }, [
          pixelIcon('i-area'),
          el('span', { text: 'VISA PÅ KARTA' })
        ])
      );
    }
    actions.append(el('button', { type: 'button', class: 'btn btn-small', 'data-action': 'enter-driving' }, [el('span', { text: 'KÖRLÄGE' })]));
  } else {
    actions.append(el('button', { type: 'button', class: 'btn', 'data-action': 'exit-driving' }, [el('span', { text: 'AVSLUTA KÖRLÄGE' })]));
  }
  body.append(actions);

  // Källor och licenser
  if (!driving) {
    const details = el('details', { class: 'credits' });
    details.append(el('summary', { text: 'Källor och licenser' }));
    const list = el(
      'ul',
      { class: 'source-list' },
      allSources.map((source) => {
        const children = [externalLink(source.url, source.attribution || source.name || 'Källa')];
        if (source.license) {
          children.push(' – ');
          children.push(source.licenseUrl ? externalLink(source.licenseUrl, source.license) : source.license);
        }
        if (source.accessedAt) children.push(` · hämtad ${source.accessedAt}`);
        return el('li', {}, children);
      })
    );
    details.append(list);
    if (card.meta?.fetchedAt) {
      details.append(el('p', { class: 'meta', text: `Hämtat ${formatDateTimeSv(card.meta.fetchedAt)}.` }));
    }
    body.append(details);
  }

  const article = el('article', { class: 'window card-window', 'aria-labelledby': 'card-title' }, [titleBar, body]);
  container.replaceChildren(article);
  return article;
}
