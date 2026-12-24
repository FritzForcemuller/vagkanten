import { anchorLines, buildShareText, formatSourceLine, uniqueSources } from './logic.js';

const WIDTH = 1080;
const MARGIN = 36;
const BORDER = 8;
const TEXT_X = 80;
const MAX_WIDTH = 920;

const COLORS = {
  bg: '#c0c0c0',
  shadow: '#808080',
  black: '#000000',
  white: '#ffffff',
  navy: '#000080',
  gray: '#303030',
  link: '#0000ee'
};

const SERIF = 'Georgia, "Times New Roman", "Liberation Serif", serif';
const MONO = '"Courier New", Courier, monospace';
const SANS = 'Arial, Helvetica, sans-serif';

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const rawParagraph of String(text ?? '').split(/\n+/)) {
    const paragraph = rawParagraph.trim();
    if (!paragraph) continue;
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

/**
 * Ritning av delningsbilden i retro-fönsterstil. Ren canvas, inga externa resurser.
 * Returnerar en canvas (1080 px bred) eller null om canvas saknas.
 */
export function renderShareCanvas({ card, anchor, anchorSource }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) return null;

  const font = (size, family, style = '') => `${style ? `${style} ` : ''}${size}px ${family}`;

  // Titellist: anpassa typsnittsstorlek så att titeln ryms på högst två rader.
  const titleCandidates = [
    { font: font(46, SANS, 'bold'), lineHeight: 56 },
    { font: font(40, SANS, 'bold'), lineHeight: 48 },
    { font: font(34, SANS, 'bold'), lineHeight: 42 },
    { font: font(30, SANS, 'bold'), lineHeight: 38 }
  ];
  let titleStyle = null;
  let titleLines = null;
  for (const candidate of titleCandidates) {
    measure.font = candidate.font;
    const lines = wrapText(measure, card.title, MAX_WIDTH);
    if (lines.length <= 2) {
      titleStyle = candidate;
      titleLines = lines;
      break;
    }
  }
  if (!titleStyle) {
    titleStyle = titleCandidates[titleCandidates.length - 1];
    measure.font = titleStyle.font;
    titleLines = wrapText(measure, card.title, MAX_WIDTH);
  }
  const titleBarHeight = Math.max(96, 24 + titleLines.length * titleStyle.lineHeight + 24);

  const ops = [];
  let y = 0;
  const add = (text, { font: fontValue, color = COLORS.black, lineHeight, gapBefore = 0, gapAfter = 0 }) => {
    measure.font = fontValue;
    const lines = wrapText(measure, text, MAX_WIDTH);
    y += gapBefore;
    ops.push({ lines, x: TEXT_X, y, font: fontValue, color, lineHeight });
    y += lines.length * lineHeight + gapAfter;
  };

  const a = anchorLines(anchor);
  const historyText = (card.history?.short || []).join(' ').trim();
  const today = Array.isArray(card.today) ? card.today : [];
  const sources = uniqueSources([anchorSource], card.sources);

  const serifBold = font(36, SERIF, 'bold');
  const serif = font(30, SERIF);
  const serifHistory = font(31, SERIF);
  const monoSmall = font(24, MONO);
  const monoMedium = font(26, MONO);
  const monoBold = font(24, MONO, 'bold');
  const monoSource = font(23, MONO);
  const monoUrl = font(20, MONO);
  const monoFooter = font(22, MONO);

  // Ankare
  if (a.line1) add(a.line1, { font: serifBold, lineHeight: 46, gapAfter: 4 });
  if (a.line2) add(a.line2, { font: monoMedium, color: COLORS.gray, lineHeight: 34, gapAfter: 2 });
  if (a.approximate) add('Platsen är ungefärlig.', { font: monoSmall, color: COLORS.gray, lineHeight: 32, gapAfter: 2 });
  if (card.type === 'area') {
    add('Detta gäller området, inte en viss plats.', { font: monoBold, lineHeight: 34, gapBefore: 6, gapAfter: 4 });
  }

  // Historia
  y += 18;
  add('HISTORIA', { font: monoBold, lineHeight: 30, gapAfter: 4 });
  if (historyText) {
    add(historyText, { font: serifHistory, lineHeight: 42, gapAfter: 4 });
    const meta = ['Källa: Wikipedia'];
    if (card.history?.updatedAt) meta.push(`Uppdaterad ${card.history.updatedAt}`);
    meta.push('Utdrag ur källan');
    add(meta.join(' · '), { font: monoSmall, color: COLORS.gray, lineHeight: 30, gapAfter: 4 });
  } else {
    add('Ingen historik finns tillgänglig.', { font: monoMedium, color: COLORS.gray, lineHeight: 34, gapAfter: 4 });
  }

  // Idag
  y += 16;
  add('IDAG', { font: monoBold, lineHeight: 30, gapAfter: 4 });
  if (today.length > 0) {
    for (const line of today) {
      add(`· ${line.text}`, { font: serif, lineHeight: 40, gapAfter: 4 });
    }
    const dates = [...new Set(today.map((line) => line.date).filter(Boolean))];
    add(`Källa: Wikidata${dates.length > 0 ? ` · Hämtad ${dates.join(', ')}` : ''}`, {
      font: monoSmall,
      color: COLORS.gray,
      lineHeight: 30,
      gapAfter: 4
    });
  } else {
    add('Ingen nutidsinformation finns tillgänglig.', { font: monoMedium, color: COLORS.gray, lineHeight: 34, gapAfter: 4 });
  }

  // Källor och licenser
  y += 16;
  if (sources.length > 0) {
    add('KÄLLOR', { font: monoBold, lineHeight: 30, gapAfter: 4 });
    for (const source of sources) {
      add(`· ${formatSourceLine(source)}`, { font: monoSource, lineHeight: 31, gapAfter: 0 });
      if (source.url) add(source.url, { font: monoUrl, color: COLORS.gray, lineHeight: 27, gapAfter: 5 });
    }
  }

  // Fot
  y += 16;
  const accessed = card.meta?.accessedAt ? ` · Hämtat ${card.meta.accessedAt}` : '';
  add(`Vägkanten${accessed}`, { font: monoFooter, color: COLORS.gray, lineHeight: 30 });

  const bodyHeight = y + 32;
  const innerHeight = titleBarHeight + 4 + bodyHeight;
  const height = innerHeight + 88;

  canvas.width = WIDTH;
  canvas.height = height;
  ctx.imageSmoothingEnabled = false;

  // Bakgrund
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WIDTH, height);

  const outerX = MARGIN;
  const outerY = MARGIN;
  const outerW = WIDTH - MARGIN * 2;
  const outerH = height - MARGIN * 2;

  // Hård skugga (pixelstil)
  ctx.fillStyle = COLORS.shadow;
  ctx.fillRect(outerX + 12, outerY + 12, outerW, outerH);

  // Yttre svart ram
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(outerX, outerY, outerW, outerH);

  // Inre vit yta
  const innerX = outerX + BORDER;
  const innerY = outerY + BORDER;
  const innerW = outerW - BORDER * 2;
  ctx.fillStyle = COLORS.white;
  ctx.fillRect(innerX, innerY, innerW, innerHeight);

  // Grå bevel: höger och botten
  ctx.fillStyle = COLORS.shadow;
  ctx.fillRect(innerX + innerW - 6, innerY, 6, innerHeight);
  ctx.fillRect(innerX, innerY + innerHeight - 6, innerW, 6);

  // Titellist
  ctx.fillStyle = COLORS.navy;
  ctx.fillRect(innerX, innerY, innerW, titleBarHeight);
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(innerX, innerY + titleBarHeight, innerW, 4);

  ctx.textBaseline = 'top';
  ctx.fillStyle = COLORS.white;
  ctx.font = titleStyle.font;
  const titleStartY = innerY + (titleBarHeight - titleLines.length * titleStyle.lineHeight) / 2;
  titleLines.forEach((line, index) => {
    ctx.fillText(line, TEXT_X, titleStartY + index * titleStyle.lineHeight);
  });

  // Brödtext
  const bodyTop = innerY + titleBarHeight + 4;
  for (const op of ops) {
    ctx.font = op.font;
    ctx.fillStyle = op.color;
    op.lines.forEach((line, index) => {
      ctx.fillText(line, op.x, bodyTop + op.y + index * op.lineHeight);
    });
  }

  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    try {
      canvas.toBlob((blob) => resolve(blob || null), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export async function buildSharePayload({ card, anchor, anchorSource }) {
  const text = buildShareText({ card, anchor, anchorSource });
  let blob = null;
  let canvas = null;
  try {
    canvas = renderShareCanvas({ card, anchor, anchorSource });
    if (canvas) blob = await canvasToBlob(canvas);
  } catch {
    blob = null;
  }
  return { title: card.title, text, blob, canvas };
}

/**
 * Delar via systemets delningsmeny om webbläsaren stöder det, annars med bild + text som
 * kan laddas ner/kopieras i appen.
 */
export async function shareCard({ card, anchor, anchorSource }) {
  const payload = await buildSharePayload({ card, anchor, anchorSource });
  const { title, text, blob } = payload;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (blob && typeof File === 'function' && typeof navigator.canShare === 'function') {
        const file = new File([blob], 'vagkanten-platskort.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title, text });
          return { ...payload, shared: true, aborted: false };
        }
      }
      await navigator.share({ title, text });
      return { ...payload, shared: true, aborted: false };
    } catch (err) {
      if (err?.name === 'AbortError') return { ...payload, shared: false, aborted: true };
    }
  }

  return { ...payload, shared: false, aborted: false };
}

export function downloadBlob(blob, filename = 'vagkanten-platskort.png') {
  if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  try {
    link.click();
  } catch {
    // ignorera
  }
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1500);
  return true;
}

export function filenameForTitle(title) {
  const slug = String(title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `vagkanten-${slug || 'platskort'}.png`;
}

export async function copyToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
