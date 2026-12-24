import { haversineMeters, bearingDegrees, angularDifference } from '../public/js/geo.js';

/**
 * Klassificering och poängsättning av kandidater nära en position.
 * Allt är deterministiskt och testbart utan nätverk.
 */

export const KINDS = {
  kyrka: { label: 'Kyrka', weight: 1.0 },
  slott: { label: 'Slott och borg', weight: 1.0 },
  nationalpark: { label: 'Nationalpark', weight: 1.0 },
  naturreservat: { label: 'Naturreservat', weight: 1.0 },
  fornminne: { label: 'Fornminne', weight: 0.95 },
  museum: { label: 'Museum', weight: 0.9 },
  natur: { label: 'Natur och utsikt', weight: 0.85 },
  sjo: { label: 'Sjö och vattendrag', weight: 0.85 },
  park: { label: 'Park och bad', weight: 0.7 },
  ort: { label: 'Ort', weight: 0.7, areaLike: true },
  station: { label: 'Station', weight: 0.65 },
  torg: { label: 'Torg', weight: 0.6 },
  byggnad: { label: 'Byggnad', weight: 0.6 },
  skola: { label: 'Skola', weight: 0.55 },
  idrott: { label: 'Idrottsanläggning', weight: 0.5 },
  plats: { label: 'Plats', weight: 0.45 },
  gata: { label: 'Gata', weight: 0.35 },
  omrade: { label: 'Område', weight: 0, areaOnly: true },
  icke: { label: 'Icke-plats', weight: 0, excluded: true }
};

const NON_PLACE_CAT = new RegExp(
  '(äppelsort|äpplen|päron|plommon|körsbär|växtsort|kultursort|maträtt|dryck|sång|singel|musikalbum|album|musikgrupp|musiker|kompositör|författare|konstnär|skådespelare|regissör|politiker|idrottare|tränare|arkitekt|födda|avlidna|personer|släkt|adelsätt|vapen|flagga|symbol|pris|tävling|företag|varumärke|organisation|förening|tidning|tidskrift|förlag|skivbolag|webbplats|programvara|datorspel|film|tv-program|tv-serie|roman|bok|språk|dialekt|efternamn|förnamn)',
  'i'
);

const EXCLUDE_TITLE = /\((äpple|päron|plommon|körsbär|bär|växt|kultursort|musikalbum|album|låt|sång|singel|film|tv-serie|roman|bok|spel|datorspel)\)/i;

const ADMIN_TITLE = /(församling|socken|landskommun|distrikt|kommun|samfällighet)$/i;
const ADMIN_CAT = /^(svenska kyrkans församlingar|församlingar|socknar|distrikt|landskommuner|kommuner i|sveriges kommuner|ålands kommuner|historiska kommuner|sveriges län|stift|samfälligheter)/i;

const KIRKE = /kyrkobyggnad|kyrkor|kyrka|kapell|kloster|domkyrka|kyrklig/i;
const SLOTT = /slottsruin|slottsruiner|slott|borgruin|borg|fästning|herrgård|kungsgård|palats|säteri/i;
const FORNMINNE = /fornminne|fornlämning|runsten|runinskrift|hällristning|gravfält|stensättning|bronsålder|järnålder|vikingatid|arkeolog/i;
const MUSEUM = /museum|museer|museet|konsthall|konstcentrum|utställningshall|kulturhus|kulturcentrum|galleri/i;
const NATURRESERVAT = /naturreservat|naturvårdsområde|natura 2000|skyddad natur/i;
const NATIONALPARK = /nationalpark/i;
const NATUR = /berg|fjäll|utsiktsplats|skärgård|öar|halvöar|udde|natur/i;
const SJO_CAT = /^(sjöar|insjöar|vattendrag|floder|älvar|kanaler|vikar|hamnar|sjöar och vattendrag)/i;
const SJO_TITLE = /(sjön|sjö|ån|älven|floden|viken|kanalen|hamnen)$/i;
const PARK = /(^parker|^badplatser|^stränder|^rastplatser|^friluftsområden|^utflyktsmål|^golfbanor|^strandbad)|(parken|badplats|rastplats|strandbad|folkpark)/i;
const STATION = /station|hjärnvägsstation|hållplats|resecentrum|busstation/i;
const TORG = /(^torg)|(torg|torget)$/i;
const SKOLA = /skola|gymnasium|folkhögskola|universitet|högskola|lyceum|utbildning/i;
const IDROTT = /idrott|sporthall|arena|stadium|discgolf|idrottsgård/i;
const GATA_CAT = /^(gator|vägar|gränder|alléer)/i;
const GATA_TITLE = /(gatan|vägen|gränd|allén)$/i;
const BYGGNAD = /^(byggnader|byggnadsverk|arkitektur|kvarter|hus)/i;
const ORT = /tätorter|orter i|centralorter|småorter/i;

function kindOf(name) {
  const info = KINDS[name];
  return { kind: name, kindLabel: info.label, weight: info.weight, areaOnly: !!info.areaOnly, excluded: !!info.excluded };
}

function hayStack(title, categories) {
  return `${String(title || '').toLowerCase()} | ${(categories || []).join(' | ').toLowerCase()}`;
}

/**
 * Klassificerar en Wikipedia-sida utifrån titel och kategorier.
 * Returnerar { kind, kindLabel, weight, areaOnly, excluded }.
 */
export function classifyPlace({ title = '', categories = [] } = {}) {
  const cats = (Array.isArray(categories) ? categories : []).map((c) => String(c).toLowerCase());
  const titleLower = String(title || '').toLowerCase();
  const hay = hayStack(title, cats);

  if (EXCLUDE_TITLE.test(titleLower) || cats.some((c) => NON_PLACE_CAT.test(c))) return kindOf('icke');
  if (ADMIN_TITLE.test(titleLower) || cats.some((c) => ADMIN_CAT.test(c))) return kindOf('omrade');

  if (NATIONALPARK.test(hay)) return kindOf('nationalpark');
  if (NATURRESERVAT.test(hay)) return kindOf('naturreservat');
  if (KIRKE.test(hay)) return kindOf('kyrka');
  if (SLOTT.test(hay)) return kindOf('slott');
  if (FORNMINNE.test(hay)) return kindOf('fornminne');
  if (MUSEUM.test(hay)) return kindOf('museum');
  if (cats.some((c) => SJO_CAT.test(c)) || SJO_TITLE.test(titleLower)) return kindOf('sjo');
  if (cats.some((c) => PARK.test(c)) || /(parken|badplats|rastplats|strandbad)$/i.test(titleLower)) return kindOf('park');
  if (NATUR.test(hay)) return kindOf('natur');
  if (STATION.test(hay)) return kindOf('station');
  if (TORG.test(titleLower) || cats.some((c) => /^torg/.test(c))) return kindOf('torg');
  if (SKOLA.test(hay)) return kindOf('skola');
  if (IDROTT.test(hay)) return kindOf('idrott');
  if (cats.some((c) => GATA_CAT.test(c)) || GATA_TITLE.test(titleLower)) return kindOf('gata');
  if (cats.some((c) => BYGGNAD.test(c))) return kindOf('byggnad');
  if (cats.some((c) => ORT.test(c))) return kindOf('ort');

  // Sena reservkontroller för vanliga kategorier som "torg" och "skola" som ibland bara finns i titeln.
  if (/torg|torget/.test(titleLower)) return kindOf('torg');
  if (/skola|gymnasium|lyceum/.test(titleLower)) return kindOf('skola');

  return kindOf('plats');
}

function distanceFactor(distanceM) {
  if (distanceM <= 300) return 1 - 0.35 * (distanceM / 300);
  if (distanceM <= 2000) return 0.45 * (1 - 0.6 * ((distanceM - 300) / 1700));
  return 0;
}

/**
 * Rangordnar kandidater. Endast fysiska platser inom 300 m, samt särskilt anmärkningsvärda
 * (vikt >= 0.85) inom 2 km, kommer med.
 */
export function rankCandidates({ geoResults = [], pagesById = new Map(), lat, lon, heading = null }) {
  const byId = new Map();
  const headingValid = Number.isFinite(heading);

  for (const geo of geoResults) {
    const page = pagesById.get(geo.pageid);
    if (!page || page.missing) continue;
    const clat = Number.isFinite(page.lat) ? page.lat : Number(geo.lat);
    const clon = Number.isFinite(page.lon) ? page.lon : Number(geo.lon);
    if (!Number.isFinite(clat) || !Number.isFinite(clon)) continue;

    const cls = classifyPlace({ title: page.title, categories: page.categories });
    if (cls.excluded || cls.areaOnly || cls.weight <= 0) continue;

    const distanceM = haversineMeters(lat, lon, clat, clon);
    if (!Number.isFinite(distanceM) || distanceM > 2000) continue;
    if (distanceM > 300 && cls.weight < 0.85) continue;

    const bearing = bearingDegrees(lat, lon, clat, clon);
    const notability = 1 + Math.min(0.1, Math.log10((Number(page.length) || 0) + 10) / 45);
    let score = cls.weight * distanceFactor(distanceM) * notability;
    if (headingValid && angularDifference(heading, bearing) <= 60) score *= 1.12;

    const candidate = {
      pageid: page.pageid,
      title: page.title,
      kind: cls.kind,
      kindLabel: cls.kindLabel,
      kindWeight: cls.weight,
      lat: clat,
      lon: clon,
      distanceM,
      bearing,
      length: Number(page.length) || 0,
      score
    };

    const prev = byId.get(page.pageid);
    if (!prev || candidate.score > prev.score) byId.set(page.pageid, candidate);
  }

  return [...byId.values()].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.distanceM !== b.distanceM) return a.distanceM - b.distanceM;
    return a.pageid - b.pageid;
  });
}

/**
 * Väljer ut toppkandidater och avgör om kandidatchips ska visas.
 * Ett dominant objekt (top >= 1,35 × andra) visas utan chips.
 */
export function selectTop(candidates, { limit = 4, dominanceRatio = 1.35 } = {}) {
  const top = candidates.slice(0, limit);
  let showCandidates = false;
  if (top.length > 1) {
    const second = top[1].score;
    showCandidates = second > 0 ? top[0].score / second < dominanceRatio : false;
  }
  return { top, showCandidates };
}

/** Publik form av en kandidat (utan interna vikter). */
export function toPublicCandidate(c) {
  return {
    id: String(c.pageid),
    title: c.title,
    kind: c.kind,
    kindLabel: c.kindLabel,
    distanceM: Math.round(c.distanceM * 10) / 10,
    bearing: Math.round(c.bearing * 10) / 10
  };
}
