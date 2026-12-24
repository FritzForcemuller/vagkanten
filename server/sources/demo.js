import { SourceError } from '../errors.js';
import { dateInStockholm } from '../dates.js';

/**
 * DEMOKÄLLA för tester och lokal demo utan nätverk.
 * Innehållet är syntetiska exempel (utom korta faktautdrag som liknar källornas form).
 * Används ENDAST när VAGKANTEN_SOURCES=demo; API-svar märks med meta.demo = true.
 */

function page(pageid, title, lat, lon, categories, length, wikibaseItem, lastRevision) {
  return { pageid, title, lat, lon, categories, length, wikibaseItem: wikibaseItem || null, lastRevision: lastRevision || null };
}

const PAGES = [
  page(75861, 'Vingåker', 59.04388889, 15.8725, ['Centralorter i Södermanlands län', 'Orter i Vingåkers kommun', 'Tätorter i Sverige', 'Vingåker'], 5000, 'Q777901', '2025-10-01T09:00:00Z'),
  page(507810, 'Skräddartorget', 59.04305556, 15.87294444, ['Torg i Sverige', 'Vingåkers kommun'], 1200, 'Q10670633', '2025-11-20T10:00:00Z'),
  page(9007442, 'Vingåkers station', 59.042092, 15.874165, ['Järnvägsstationer i Sverige', 'Vingåkers kommun'], 900, null, '2025-08-15T12:00:00Z'),
  page(1006246, 'Vingåkers landskommun', 59.04390694, 15.87262389, ['Historiska kommuner', 'Södermanlands län'], 2000, null, '2024-05-01T10:00:00Z'),
  page(377557, 'Sävstaholms slott', 59.048, 15.88, ['Slott i Södermanland', 'Byggnader i Vingåkers kommun', 'Sävstaholm'], 2500, null, '2025-09-01T08:00:00Z'),
  page(507798, 'Västra Vingåkers kyrka', 59.033, 15.8775, ['Kyrkor i Södermanlands län', 'Kyrkor i Vingåkers kommun', 'Kyrkobyggnader i Södermanlands län'], 3000, null, '2025-07-10T11:00:00Z'),
  page(1368454, 'Västra Vingåkers församling', 59.033, 15.8775, ['Svenska kyrkans församlingar', 'Församlingar i Södermanlands län'], 800, null, '2024-01-01T08:00:00Z'),
  page(530689, 'Sävstaholm (äpple)', 59.0485, 15.881, ['Äppelsorter'], 600, null, '2024-03-01T08:00:00Z'),
  page(919942, 'Sporthallen, Vingåker', 59.047, 15.88, ['Idrottsanläggningar i Sverige', 'Vingåkers kommun'], 500, null, '2024-02-01T08:00:00Z'),
  page(823244, 'Kjesäters Folkhögskola', 59.06, 15.885, ['Folkhögskolor', 'Vingåkers kommun'], 800, null, '2024-04-01T08:00:00Z'),
  page(49864, 'Vingåkers kommun', 59.0667, 15.8833, ['Kommuner i Södermanlands län', 'Sveriges kommuner'], 1500, null, '2025-03-01T08:00:00Z'),
  page(65050, 'Kastelholms slott', 60.23305556, 20.08055556, ['Borg- och slottsruiner i Finland', 'Byggnader och anläggningar på Åland', 'Historiska svenska slott', 'Museer på Åland', 'Sevärdheter på Åland', 'Sunds kommun', 'Ålands historia'], 3500, 'Q1735335', '2025-11-05T13:00:00Z'),
  page(392042, 'Vita Björn', 60.237, 20.09, ['Museer på Åland', 'Byggnader och anläggningar på Åland'], 1000, null, '2024-06-01T08:00:00Z'),
  page(4987788, 'Jan Karlsgården', 60.229, 20.075, ['Friluftsmuseer', 'Museer på Åland'], 1000, null, '2024-07-01T08:00:00Z'),
  page(166894, 'Sund, Åland', 60.25, 20.1167, ['Orter i svenska Finland', 'Sunds kommun', 'Ålands kommuner'], 2500, 'Q176201', '2025-01-15T08:00:00Z'),
  page(10378, 'Mariehamn', 60.0971, 19.9348, ['Orter i svenska Finland', 'Mariehamns stad', 'Ålands kommuner'], 4000, null, '2025-02-01T08:00:00Z'),
  page(9900001, 'Vaggeryd', 57.5, 14.15, ['Tätorter i Sverige', 'Orter i Vaggeryds kommun', 'Centralorter i Jönköpings län'], 2000, null, '2025-06-01T10:00:00Z')
];

const EXTRACTS = new Map([
  [75861, 'Vingåker är en tätort i Södermanland och centralort i Vingåkers kommun, Södermanlands län. Vingåkersån flyter genom Vingåker. Orten växte fram efter att Västra stambanan öppnades 1862. Vingåkers station ligger i ortens centrala del. I dag är Vingåker en handels- och pendlarort i västra Södermanland.'],
  [507810, 'Skräddartorget är ett torg i centrala Vingåker i Sörmland. Torget ligger nära Vingåkers station. Här finns butiker och serveringar. Torget är en mötesplats i Vingåker.'],
  [9007442, 'Vingåkers station är en järnvägsstation i Vingåker. Stationen ligger vid Västra stambanan. Stationshuset är en del av ortens järnvägsmiljö.'],
  [1006246, 'Vingåkers landskommun var en tidigare kommun i Södermanlands län.'],
  [377557, 'Sävstaholms slott är ett slott i Vingåkers kommun i Södermanland. Slottet har en lång historia och har byggts om flera gånger. Anläggningen ligger i en lantlig miljö.'],
  [507798, 'Västra Vingåkers kyrka är en kyrkobyggnad i Vingåkers kommun. Kyrkan hör till Västra Vingåkers församling. Kyrkan har medeltida anor.'],
  [1368454, 'Västra Vingåkers församling var en församling i Svenska kyrkan.'],
  [530689, 'Sävstaholm är en äppelsort.'],
  [919942, 'Sporthallen i Vingåker är en idrottshall.'],
  [823244, 'Kjesäters folkhögskola är en folkhögskola i Vingåkers kommun.'],
  [49864, 'Vingåkers kommun är en kommun i Södermanlands län. Kommunen ligger i västra Södermanland.'],
  [65050, 'Kastelholms slott är en välbevarad slottsruin i Sunds kommun på Åland. Det är Ålands enda medeltida borg och nämndes första gången i skrift 1388. På grund av sitt strategiska läge mitt i det dåtida svenska riket har borgen belägrats flera gånger, bland annat under Engelbrektsupproret.'],
  [392042, 'Vita Björn är ett museum i Sunds kommun på Åland. Museet visar åländsk fängelsehistoria.'],
  [4987788, 'Jan Karlsgården är ett friluftsmuseum i Sunds kommun på Åland. Museet visar åländska byggnader och allmogemiljöer.'],
  [166894, 'Sund är en kommun på Åland i Finland. Den ligger i nordost på den åländska huvudön (fasta Åland) och cirka 20 kilometer från Mariehamn, Ålands huvudort. Sund har cirka 1 000 invånare och en yta på 184 km².'],
  [10378, 'Mariehamn är Ålands huvudstad och största stad. Staden grundades 1861.'],
  [9900001, 'Vaggeryd är en tätort i Jönköpings län och centralort i Vaggeryds kommun. Orten växte fram kring järnvägen. I dag är Vaggeryd en pendlar- och handelsort.']
]);

const PAGES_BY_ID = new Map(PAGES.map((p) => [p.pageid, p]));
const PAGES_BY_TITLE = new Map(PAGES.map((p) => [p.title.toLowerCase(), p]));

const TITLE_ALIASES = new Map([
  ['sund', 166894],
  ['sund, åland', 166894],
  ['sunds kommun', 166894],
  ['mariehamn', 10378],
  ['mariehamns stad', 10378],
  ['vingåker', 75861],
  ['vingåkers kommun', 49864],
  ['vaggeryd', 9900001],
  ['vaggeryds kommun', 9900001]
]);

const WIKIDATA_LINES = {
  Q777901: ['Typ: tätort i Sverige'],
  Q10670633: ['Typ: torg'],
  Q1735335: ['Typ: borg, museum'],
  Q176201: ['Typ: kommun']
};

function zoneOf(lat, lon) {
  if (lat >= 62.0 && lat <= 62.6 && lon >= 15.0 && lon <= 15.6) return 'fail';
  if (lat >= 59.6 && lat <= 60.6 && lon >= 19.5 && lon <= 21.3) return 'aland';
  if (lat >= 57.55 && lat <= 57.7 && lon >= 14.0 && lon <= 14.35) return 'vaggeryd';
  if (lat >= 56.0 && lat <= 69.8 && lon >= 10.5 && lon <= 25.0) return 'vingaker';
  return 'unsupported';
}

function listByIds(ids) {
  return ids.map((id) => PAGES_BY_ID.get(id)).filter(Boolean);
}

function vingakerNear() {
  return listByIds([75861, 507810, 9007442, 1006246]);
}

function vingakerExtended() {
  return listByIds([75861, 507810, 9007442, 1006246, 377557, 507798, 1368454, 530689, 919942, 823244, 49864]);
}

function alandList() {
  return listByIds([65050, 392042, 4987788]);
}

export function createDemoSources() {
  return {
    geocoder: {
      async reverse(lat, lon) {
        const zone = zoneOf(lat, lon);
        if (zone === 'fail') throw new SourceError('geocoder', 'unavailable', 'Demokällan är otillgänglig.');
        if (zone === 'unsupported') return { supported: false, countryCode: 'dk', anchor: null };
        if (zone === 'aland') {
          const inMariehamn = lat >= 60.03 && lat <= 60.16 && lon >= 19.86 && lon <= 20.0;
          return {
            supported: true,
            countryCode: 'fi',
            anchor: inMariehamn
              ? { locality: 'Mariehamn', municipality: 'Mariehamn', region: 'Åland', country: 'Åland', isAland: true, lat: 60.1008, lon: 19.9288 }
              : { locality: 'Sund', municipality: 'Sund', region: 'Åland', country: 'Åland', isAland: true, lat: 60.253, lon: 20.1199 }
          };
        }
        if (zone === 'vaggeryd') {
          return {
            supported: true,
            countryCode: 'se',
            anchor: { locality: 'Vaggeryd', municipality: 'Vaggeryds kommun', region: 'Jönköpings län', country: 'Sverige', isAland: false, lat: 57.5, lon: 14.15 }
          };
        }
        return {
          supported: true,
          countryCode: 'se',
          anchor: { locality: 'Vingåker', municipality: 'Vingåkers kommun', region: 'Södermanlands län', country: 'Sverige', isAland: false, lat: 59.043147, lon: 15.8724376 }
        };
      }
    },
    wikipedia: {
      async geosearch(lat, lon, radiusM) {
        const zone = zoneOf(lat, lon);
        if (zone === 'fail') throw new SourceError('wikipedia', 'unavailable', 'Demokällan är otillgänglig.');
        if (zone === 'vingaker') return radiusM <= 300 ? vingakerNear() : vingakerExtended();
        if (zone === 'aland') return radiusM <= 300 ? [] : alandList();
        return [];
      },
      async getPagesByIds(ids) {
        return listByIds(ids.map(Number));
      },
      async getPageMetaByTitle(title) {
        const key = String(title || '').trim().toLowerCase();
        const aliasId = TITLE_ALIASES.get(key);
        if (aliasId) return PAGES_BY_ID.get(aliasId) || null;
        return PAGES_BY_TITLE.get(key) || null;
      },
      async getExtract(pageid) {
        return EXTRACTS.get(Number(pageid)) ?? null;
      }
    },
    wikidata: {
      async getNutid(qid, { now } = {}) {
        const texts = WIKIDATA_LINES[qid] || [];
        const accessedAt = dateInStockholm(now || new Date());
        return {
          qid,
          lines: texts.map((text) => ({ text, sourceId: 'wikidata', date: accessedAt }))
        };
      }
    }
  };
}
