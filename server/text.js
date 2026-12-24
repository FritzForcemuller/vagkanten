/**
 * Textbearbetning för historik: rena utdrag ur källor, aldrig genererade.
 * Svenska förkortningar skyddas så att de inte blir felaktiga meningsgränser.
 */

const ABBREVIATIONS = /(t\.ex|bl\.a|d\.v\.s|dvs|ca|s\.k|m\.m|osv|jfr|f\.d|f\.r\.o\.m|t\.o\.m|p\.g\.a|m\.fl|ev|inkl|exkl|resp|alt|tel|tfn|prof|dr|kungl|s\.k)\./gi;

const SENTENCE_START = /[A-ZÅÄÖÉ0-9"“'(\[]/;
const CLOSERS = /["»”')\]]/;

const APPENDIX_HEADING = /\n=+\s*(externa länkar|referenser|källor|källor och noter|se även|noter|vidare läsning|litteratur)\s*=+[\s\S]*$/i;
const SECTION_HEADING_LINE = /^=+\s*[^=\n]+\s*=+\s*$/gm;

export function cleanText(input) {
  if (typeof input !== 'string') return '';
  let text = input
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n+ */g, '\n')
    .trim();
  // Fulla Wikipedia-utdrag innehåller sektionsrubriker (== Historia ==) och appendix.
  // Rubrikerna tas bort och allt från referens-/externlänksavsnittet stryks.
  text = text.replace(APPENDIX_HEADING, '').replace(SECTION_HEADING_LINE, '');
  return text.trim();
}

function splitBlock(block) {
  const s = block.replace(/\s+/g, ' ').trim();
  if (!s) return [];
  const out = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (!/[.!?…]/.test(s[i])) continue;
    let j = i + 1;
    while (j < s.length && CLOSERS.test(s[j])) j++;
    const atEnd = j >= s.length;
    const hasSpace = !atEnd && /\s/.test(s[j]);
    if (!atEnd && !hasSpace) continue;
    const rest = s.slice(j).trimStart();
    if (atEnd || rest === '' || SENTENCE_START.test(rest[0])) {
      const sentence = s.slice(start, j).trim();
      if (sentence) out.push(sentence);
      start = j;
      while (start < s.length && /\s/.test(s[start])) start++;
      i = start - 1;
    }
  }
  const tail = s.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

/**
 * Delar upp ett textutdrag i meningar. Skyddar svenska förkortningar (t.ex., bl.a., ca.).
 */
export function splitSentences(text) {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  const protectedText = cleaned.replace(ABBREVIATIONS, (m) => m.slice(0, -1) + '\u0001');
  const sentences = protectedText
    .split(/\n+/)
    .flatMap((block) => splitBlock(block))
    .map((s) => s.replace(/\u0001/g, '.').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return sentences;
}

function wordCount(s) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function takeSentences(sentences, maxSentences, maxWords) {
  const out = [];
  let words = 0;
  for (const sentence of sentences) {
    if (out.length >= maxSentences) break;
    const wc = wordCount(sentence);
    if (out.length > 0 && words + wc > maxWords) break;
    out.push(sentence);
    words += wc;
  }
  return out;
}

/**
 * Bygger kort och lång historik ur ett utdrag.
 * Kort: högst 4 meningar och mål ~90 ord. Lång: högst 14 meningar och mål ~200 ord.
 * Lång text är null om den inte är längre än den korta.
 */
export function buildHistories(
  extract,
  { shortMaxSentences = 4, shortMaxWords = 90, longMaxSentences = 14, longMaxWords = 200 } = {}
) {
  const sentences = splitSentences(extract);
  const short = takeSentences(sentences, shortMaxSentences, shortMaxWords);
  const longArr = takeSentences(sentences, longMaxSentences, longMaxWords);
  const long = longArr.length > short.length ? longArr.join(' ') : null;
  return { short, long, sentences };
}
