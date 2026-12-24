# Arkitekturriktning – förslag (fas 0)

> **Status: underlag till första versionen; plattformsbeslutet är taget.** Klientvalet är
> **webb/PWA** (Ö1/Ö2, se [`beslutslogg.md`](beslutslogg.md)); övriga delar är förslag som följer
> besluten. Inget är byggt.
> Kravunderlag: [`requirements.md`](requirements.md), [`AGENT.md`](../AGENT.md),
> [`beslutslogg.md`](beslutslogg.md).

## 1. Grundprinciper för arkitekturen

1. **Lättvikt är ett hårt krav.** Inga konton, ingen användardatabas, ingen inloggning.
2. **Backend är stateless.** Den får vara proxy, cache, katalog och berikare – aldrig en
   användardatabas.
3. **Snabbt första svar.** "Här är du"-raden ska kunna visas lokalt inom 500 ms; berikning får ta
   resten av tiden (mål ≤ 3 s totalt).
4. **Allt som visas har en källa och ett datum.** Arkitekturen ska göra det omöjligt att visa
   påhittat innehåll och svårt att visa en rad utan källa.
5. **Svar är alltid ärliga.** Varje uppslag slutar i fallback-trappan – aldrig i en oändlig
   laddning. Partiella svar ("källan svarade inte") är ett giltigt svar.
6. **Offline-first för senaste kortet.** Cachade kort ska vara läsbara och tydligt märkta.
7. **Billigt per uppslag.** Tung data batch-importeras och cachas; inga fem livetjänster per tryck.
8. **Inga hemligheter i klienten.** API-nycklar ligger i backend.
9. **Designspråket påverkar inte arkitekturen.** Retro är UI-lager; datamodell och flöde är
   desamma.

## 2. Översikt

```
┌───────────────────────────────────────────────────────────┐
│  TELEFON (PWA i mobilens webbläsare)                       │
│                                                           │
│  GPS ──► lokal ankare (ortdata inbyggd/cachad)             │
│            │  "Du är i Vingåker, Södermanlands län"        │
│            ▼                                               │
│  lokal kortcache (senast visade/senast besökta)            │
│            │                                               │
│            └──► /v1/lookup ──► backend ──► kort (JSON)     │
│  UI: platskort, chips, spara, historik, TTS, delning       │
└───────────────────────────────────────────────────────────┘
                                │
                                ▼
┌───────────────────────────────────────────────────────────┐
│  BACKEND (stateless, ingen användardatabas)                │
│                                                           │
│  /v1/lookup      position → ankare, kandidater, kort       │
│  /v1/place/{id}  fullt kort (om lookup gav kandidater)     │
│  /v1/report      anonym felrapport (valfritt)              │
│  /v1/health      status per källa                          │
│                                                           │
│  ┌──────────────────────────┐  ┌───────────────────────┐  │
│  │ Platskatalog (lokal DB)  │  │ Innehållscache         │  │
│  │ batchad från:            │  │ Wikipedia/Wikidata     │  │
│  │  RAÄ, Naturvårdsverket,  │  │ nyheter (V1)           │  │
│  │  OSM, Wikidata, LM/SCB,  │  │ ortsdata, källor       │  │
│  └──────────────────────────┘  └───────────────────────┘  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ Källor: Lantmäteriet, SCB, NLS/Åland (verifiera),    │  │
│  │ Wikipedia/Wikidata API (utdrag + källhänvisning)     │  │
│  └──────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────┘
```

**Varför batchad platskatalog?** Om varje tryck skulle fråga OSM Overpass, RAÄ, Naturvårdsverket
och Wikidata live skulle svaret bli långsamt, dyrt och skört. I stället importeras källorna
regelbundet till en egen katalog med koordinater, kategori, notabilitet och käll-ID:n. Då blir
"vad finns inom 300 m?" en snabb lokal sökning. Innehållet (Wikipedia-utdrag, nyheter) cachas
per plats.

**Åland:** samma pipeline, men ortsdata och gränser kommer från Lantmäteriverket i Finland (NLS)
och Ålands landskapsregering (verifieras), och kulturarv/natur från åländska källor samt
OSM/Wikipedia/Wikidata. Regionfältet visas som "Åland". Resten av Finland skjuts fram (Ö10).

## 3. Klientval – tre vägar (Ö1/Ö2)

| Kriterium | Native iOS + Android | Delat ramverk (t.ex. Flutter/React Native/KMP) | Webb-PWA |
|---|---|---|---|
| Tid till första bevis | Långsamt (två appar) | Medel | **Snabbast** |
| Appbutik | Ja | Ja | Nej (installation via webbläsaren) |
| GPS i förgrund | Ja | Ja | Ja |
| TTS (svenska) | Mycket bra | Bra (native-modul) | Varierar; iOS Safari har begränsningar, kräver användargest |
| Körläge (hastighet) | Bra | Bra | Går att läsa positionens hastighet i förgrunden; begränsat |
| Bakgrund och låsskärm | Ja | Ja | Nej |
| Appstorlek | Liten | Medel | Ingen nedladdning (men cache) |
| Delning av bild | Native | Native | Begränsad (Web Share API) |
| Offline-cache | Ja | Ja | Ja (service worker) |
| Underhåll över tid | Dyrt (två kodbaser) | Medel | Lågt |
| Lättvikt | Bra | Bra | **Bäst** (ingen butik, ingen installation) |

**Beslut (Ö1/Ö2, 2026-12-23): webb/PWA.** Den första versionen byggs som responsiv webbapp i
mobilens webbläsare (iOS Safari, Android Chrome; datorwebbläsare som bonus), med PWA-manifest
och service worker för valfri installation på hemskärmen (F21) och offline-cache. Ingen native
app och ingen appbutik i första versionen.

- Uppläsning via Web Speech API; fallback: dölj "Läs upp", visa texten.
- Körläge via Geolocation-hastighet när den finns; annars manuell körlägesknapp.
- Native appar och butiksnärvaro omprövas efter V1.
- TTS, Geolocation-hastighet och PWA-installation verifieras i iOS Safari och Android Chrome
  tidigt i byggfasen.

## 4. Kontrakt: vad ett uppslag returnerar

Allt innehåll som kan visas för en plats ska ha en källa och ett datum. Ett svar från `/v1/lookup`
innehåller:

| Del | Fält (förslag) | Krav |
|---|---|---|
| Ankare | `locality`, `municipality`, `region` (län i Sverige, "Åland" på Åland), `road {number, name}`, `distanceM`, `bearing`, `accuracyM`, `isApproximate` | Ska alltid finnas om position finns |
| Kandidater | lista av `{placeId, title, kind, distanceM, bearing, notability, why}` | 0–4 kandidater, rankade |
| Vald plats | `placeId`, `title`, `kind`, `lat`, `lon` | Utelämnas om ingen kandidat |
| Historia | `{short: [meningar], long?, updatedAt, sources: [id]}` | Max 4 meningar i kort läge; källa krävs för varje rad |
| Idag (nutid) | lista av `{text, source: id, date}` | 1–3 rader; källa och datum krävs |
| Senaste nytt (V1) | `{headline, date, url, source: id}` eller utelämnad | Bara om verifierad och ≤ 12 månader |
| Källor | `[{id, name, url, license, attribution, accessedAt}]` | Alla källor som använts |
| Osäkerhet | `accuracyM`, `isApproximate`, `confidence`, `failedSources[]` | Ska kunna visas för användaren |
| Cachemeta | `fetchedAt`, `cacheHit`, `ttl` | Ska kunna märkas "Från cachen" |
| Genererat | `aiSummarized: bool` + käll-id:n | Ska märkas "Sammanfattat ur källorna" |

**Principer**

- En rad utan källa får inte finnas i svaret. Backend får hellre utelämna raden.
- `failedSources` gör att klienten kan visa t.ex. "Historik kunde inte hämtas just nu".
- Koordinater avrundas i loggar (ingen platsloggning). Svaret innehåller den exakta punkten
  endast till klienten.

## 5. Uppslagspipelinen (server och klient)

1. **Klienten** läser position (GPS, noggrannhet, hastighet, riktning) och tid.
2. **Lokalt ankare** (om ortsdata finns inbyggd/cachad): närmaste ort, kommun, län visas direkt.
3. **`/v1/lookup`** skickar position och kontext (rikting, hastighet, språk sv-SE).
4. **Backend, ankare:** omvänd geokodning (Lantmäteriet/SCB eller kommersiell) → ort, kommun,
   län, väg.
5. **Backend, kandidater:** sök i platskatalogen (radie ~300 m, utökad ~2 km för särskilt
   anmärkningsvärda objekt), ranka efter närhet, notabilitet, riktning och kategori.
6. **Val:** ett dominant mål, 2–4 kandidater (kort + chips), eller inget mål (områdeskort).
7. **Berika:** hämta/cacha Wikipedia/Wikidata för vald plats och bygg historia + idag. Nyheter
   endast i V1 och bara om verifierad.
8. **Svara** med ankare + kandidater + kort + källor + osäkerhet.
9. **Klienten** renderar platskortet, visar källor och "från cachen" när det gäller, och sparar
   kortet i sin lokala cache.
10. **Spara/historik** sker helt lokalt hos klienten.

**Tidsbudget (förslag, mål):**

| Steg | Budget |
|---|---|
| Lokal ankare visas | ≤ 500 ms (lokalt, utan nät) |
| Backend ankare + kandidater | ≤ 800 ms |
| Wikipedia/Wikidata (cachat) | ≤ 500 ms |
| Nyheter (V1, cachat) | ≤ 300 ms |
| **Totalt, cachat** | **≤ 1,5 s** |
| **Totalt, ej cachat** | **≤ 3 s** (median, 4G) |
| Timeout per källa | ~2 s, därefter utelämnad rad |

## 6. Innehållsgenerering – undvik generering i MVP

- **Historia:** extrahera de första 2–4 meningarna ur artikelns inledning (utdrag), putsa bort
  parenteser och markup. Källor: artikelns URL + licens. Detta är snabbt, billigt och troget
  källan.
- **Nutid:** mallar + strukturerade fakta (t.ex. "Naturreservat sedan 1998, 240 hektar" från
  Wikidata/Naturvårdsverket) samt korta faktapåståenden ur Wikipedia som har källa och datum.
- **Språkmodell:** används **inte i första versionen** (Ö4). Om den införs (V1 eller senare):
  endast som fallback när källtexten är för lång, på fel språk eller saknar sammanhang, och bara
  med uttryckliga källutdrag som indata. Krav: låg kreativitet, faktakontroll att siffror och
  namn finns i källan, märkning "Sammanfattat ur källorna", alltid länkar till originalen.
  Legala frågor (CC BY-SA, dela-lika) måste prövas innan.
- **Ingen generering utan källa.** Hellre "Ingen historik finns tillgänglig".

## 7. Lagring och cachar

| Lager | Var | Innehåll | Livslängd |
|---|---|---|---|
| Kortcache | Enheten | Senast visade och sparade kort, källor | 30 dagar (äldre raderas) |
| Sparade platser | Enheten | Titel, position, kort, tidpunkt | Tills användaren raderar |
| Historik | Enheten | Uppslag de senaste 30 dagarna | 30 dagar (kan stängas av) |
| Ortsdata | Enheten (inbyggd) | Tätorter, kommuner, län, koordinater | Uppdateras vid apprelease |
| Platskatalog | Backend | Platser, koordinater, kategori, notabilitet, käll-id | Batchas dagligen/veckovis |
| Artikelcache | Backend | Wikipedia-utdrag, Wikidata-fält | 7–30 dagar |
| Nyhetscache | Backend | Rubrik, datum, länk | 1–6 timmar (V1) |
| Geokodcache | Backend | Koordinatruta → ort/kommun/län | Lång (gränser ändras sällan) |

**Ingen användardatabas.** Inga användar-ID:n, inga konton, ingen synk. Radering sker lokalt.
Eventuell export/import (F19) är en fil som användaren själv hanterar.

## 8. Integritet och säkerhet i arkitekturen

- Positionskoordinater skickas endast i lookup-anropet, aldrig som en del av en användarprofil.
- Inga koordinater i serverloggar; om aggregerad statistik behövs: avrunda/aggrera och kräv
  samtycke.
- IP-adresser används endast för rate limiting; hashas och roteras eller lagras kortvarigt.
- Inga tredjeparts-SDK:er för annonser eller analys i MVP.
- API-nycklar i backend; klienten får bara prata med vår backend (inga nycklar i appen).
- TLS överallt. Rapportflödet är anonymt och innehåller bara plats-id, fält och ev. kommentar.
- Felrapporter och telemetri är **opt-in** (samtycke), inte på som standard.
- Export/import-filen innehåller bara sparade platser och samlingar – inget om användaren.

## 9. Kostnads- och prestandastyrning

- **Platskatalog:** batch-import, inte livefrågor. Uppdateras på schema, inte per anrop.
- **Geokodning:** cacha per koordinatruta; överväg Lantmäteriet/SCB-baserad grund som täcker de
  flesta "var är jag"-fall utan kommersiella anrop.
- **Wikipedia/Wikidata:** hämta en gång per plats och språk, cacha i 7–30 dagar; håll koll på
  API-regler och var en god användare (användarvänlig User-Agent, ingen bulk).
- **Uppslag per användare:** räkna på antal tryck per resa (kanske 5–20) × kostnad per anrop.
- **Mål:** sätt budget per aktiv användare och månad när leverantörer är valda; mät från dag ett.
- **Klient:** litet paket, inga bilder i MVP, inbyggd ortsdata är liten och kan komprimeras.

## 10. Kvalitet, test och övervakning

- **Enhetstester för rankning:** givna koordinater i kända miljöer (kyrka + runsten, rastplats
  utan objekt, tätort, skog) → förväntad kandidatlista.
- **Gyllene kort:** ett urval platser med kända källor; kortet får inte ändra fakta utan att
  källan ändras. Stickprov att varje rad har källa och datum.
- **Källövervakning:** status per källa, larm vid fel eller formatändring; fallback till nästa
  källa eller utelämnad rad.
- **Timeout och felflöden:** tester för nätverksfel, nekad plats, 4G/2G, flygplansläge.
- **Tillgänglighet:** skärmläsare, textskalning, kontrast, fokusordning, körläge.
- **Batteri och data:** mät per release.
- **Juridik/attribution:** test att varje kort och delad bild innehåller rätt källhänvisning.
- **Anonyma mått (efter samtycke):** tid till kort, andel kort med källa, andel utan träff,
  felrapporter per 1 000 uppslag. Inget personligt.

## 11. Vad som byggs i MVP (teknisk avgränsning)

| Del | Ingår i MVP | Kommentar |
|---|---|---|
| Klient: PWA i mobilens webbläsare, start, knapp, behörighet, kort, chips, områdeskort | Ja | Enligt skisser och beslut Ö1/Ö2 |
| Klient: läs upp, körläge, spara, historik, dela, radera allt | Ja | Web Speech API + Geolocation; fallbacks enligt krav |
| Klient: lokal kortcache + ortsdata (Sverige + Åland) | Ja | Service worker + lokal lagring; offline-här är du |
| Klient: PWA-manifest/service worker, valfri installation på hemskärmen (F21) | Ja | Ingen appbutik |
| Backend: `/v1/lookup`, `/v1/place` | Ja | Stateless |
| Backend: platskatalog (RAÄ, Naturvårdsverket, OSM, Wikidata, LM/SCB; Åland: NLS/Ålands landskapsregering – verifiera) | Ja | Batchad |
| Backend: Wikipedia/Wikidata-utdrag med källor | Ja | Inga genereringar |
| Backend: anonym felrapport | Nej (V1) | Opt-in |
| Nyheter | Nej (V1) | Juridik först |
| Öppettider, praktiskt, manuell karta, samlingar, export/import | Nej (V1) | Enligt krav |
| Evenemang, längs vägen, CarPlay/Android Auto | Nej (V2) | Enligt krav |
| Väder, väglag, trafik | Nej | Bortvalt |
| Konton, användardatabas | Nej | Utanför scope |

## 12. Öppna implementationdetaljer (efter beslut)

Beslutade: webb/PWA (Ö1/Ö2), inget konto (Ö3), ingen generativ AI i första versionen (Ö4),
Sverige + Åland (Ö10), ingen kommersiell geokoder i första versionen (D16).

Kvar att välja inom ramarna i byggfasen:

- Ramverk och byggverktyg för webbklienten (lättvikt, liten bundle).
- Databas och sökindex för platskatalogen (t.ex. PostGIS eller SQLite med spatialindex) – väljs
  efter volym och driftval.
- Var och hur batch-importen körs (schemalagd jobb, enkel server eller molnfunktion).
- Hosting och kostnadsmodell; EU/EES-krav.
- Hur ofta platskatalogen ska uppdateras och hur ändringar granskas.
- Hur "senaste nytt" ska filtreras och rankas när det införs i V1 (relevans, 12-månadersgräns).
- Utfall av juridisk prövning för Wikipedia-utdrag och nyhetsrubriker.
- Verifiering av Åland-källor (NLS, Ålands landskapsregering, kulturarv, natur, vägar).
- Om och när språkmodell respektive kommersiell geokoder ska införas (först i V1 eller senare).

## 13. Vad som inte ingår

- Ingen användardatabas, inga konton, ingen inloggning, ingen synk.
- Ingen native app, ingen appbutik i första versionen (webb/PWA).
- Ingen väder-, väglags- eller trafikintegration.
- Ingen navigering eller ruttplanering.
- Ingen bakgrundsspårning.
- Inga annons- eller analys-SDK:er i MVP.

---

*Beslutade delar står i [`beslutslogg.md`](beslutslogg.md). Övriga delar är förslag för
byggfasen och får inte ändra besluten.*
