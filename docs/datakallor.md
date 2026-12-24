# Datakällor och licenser – inventering (fas 0)

> Underlag för §6 i [`requirements.md`](requirements.md). **Inget är juridiskt prövat ännu.**
> Varje källa har en status: *Att verifiera*, *Preliminär bedömning* eller *Beslut*. Kontrollera
> alltid aktuella villkor, licenser och priser hos källan innan avtal eller bygge.
>
> Beslut (2026-12-23, se [`beslutslogg.md`](beslutslogg.md)): **webb/PWA**, **inget konto, all
> data lokalt**, **stateless backend**, **ingen väder-, väglags- eller trafikdata**, **ingen
> generativ AI i första versionen**, **svenska**, **Sverige + Åland**. SMHI och Trafikverkets
> väglags-/trafikdata är bortvalda (Trafikverkets NVDB behövs fortfarande för vägnummer).
> Resten av Finland (fastlandet) skjuts fram.

## 1. Behovsöversikt (MVP och senare)

> Gäller i första hand Sverige. För Åland och Finland, se §2.10.

| Behov | MVP? | Var i kortet | Källor som undersöks |
|---|---|---|---|
| Position | Ja | underlag för allt | Webbläsarens Geolocation (iOS Safari, Android Chrome) |
| Omvänd geokodning: ort, kommun, region | Ja | "här är du" | Sverige: Lantmäteriet, SCB, OSM. Åland: NLS, Ålands landskapsregering, OSM (§2.10) |
| Vägnummer/vägnamn | Ja (om möjligt) | "här är du" | Trafikverket NVDB, OSM |
| Ankare/områdesbeskrivning | Ja | områdeskort | Wikipedia/Wikidata, SCB, Lantmäteriet |
| Poängsättning av kandidater (notabilitet) | Ja | kandidatchips | Wikidata, Wikipedia, RAÄ, Naturvårdsverket, OSM |
| Kulturarv och fornminnen | Ja | kandidater + historia | Riksantikvarieämbetet |
| Skyddad natur | Ja | kandidater + nutid | Naturvårdsverket, Länsstyrelser, OSM |
| Kyrkor, rastplatser, bad, utsiktsplatser m.m. | Ja | kandidater | OSM, Wikidata, Svenska kyrkan (att undersöka) |
| Historia och ortsbeskrivning | Ja | Historia | Wikipedia (sv + andra språk), Wikidata, RAÄ |
| Nutid: vad platsen är i dag | Ja | Idag | Wikipedia/Wikidata, kommuner, verksamhetssidor |
| Öppettider | V1 | Idag | OSM `opening_hours`, verksamheters sidor, Google Places |
| Senaste nytt | V1 | Idag (frivillig rad) | Lokala nyhetskällor, SR P4, kommuner, nyhets-API |
| Evenemang | V2 | Idag (senare) | Kommuner, regioner, Visit Sweden |
| Uppläsning (TTS) | Ja | Läs upp | Webbläsarens taluppläsning (Web Speech API) med fallback |
| Karta (V1) | Nej | Manuell karta | Kartleverantör / OSM-baserad karta |

## 2. Källvis genomgång

> **Status:** allt nedan är *att verifiera* om inget annat står. Tabellerna är en
> kontrollista, inte en juridisk bedömning.

### 2.1 Position

| Källa | Vad | Åtkomst | Licens/villkor | Risk/kommentar |
|---|---|---|---|---|
| Webbläsarens Geolocation API (iOS Safari, Android Chrome) | GPS, noggrannhet, hastighet (kan saknas), riktning | Inbyggt | Webbläsarens och systemets villkor | Endast medan sidan används; aldrig i bakgrunden. Manuell körlägesknapp om hastighet saknas. |

**Beslut:** webbläsarens positionstjänst (Geolocation API), ingen tredjepart. Platsen begärs
först vid tryck på "Var är jag?".

### 2.2 Omvänd geokodning, ort, kommun, län

| Källa | Vad | Åtkomst | Licens (att verifiera) | Täckning/kvalitet | Kommentar |
|---|---|---|---|---|---|
| Lantmäteriet öppna data | Administrativa gränser, ortnamn, geodata | Öppna data / API | Påstås vara fri öppen data (t.ex. CC0) – **kontrollera** | Bra för gränser och ortnamn | Bra grund för egen närmaste-ort-beräkning; ingen adressnivå |
| SCB öppna data | Tätorter, befolkning | Öppna data | Påstås CC0 – **kontrollera** | Bra täckning av tätorter | Bra för områdeskort och lokal ankare |
| Kommersiell geokodning (Mapbox, Google, HERE, m.fl.) | Adress-/platsnivå, omvänd geokodning | API-nyckel, avtal | Starkt varierande; ofta lagrings- och visningsbegränsningar, attributkrav, kostnad per anrop | Mycket bra | Kräver juridisk genomgång av villkor för cachning och visning tillsammans med andra kartor |
| OSM / Nominatim (egen drift eller leverantör) | Omvänd geokodning | API eller egen instans | ODbL 1.0 för data; OSMF:s användarvillkor för Nominatim-instansen | Bra, varierar | Den publika Nominatim-instansen får **inte** användas som produktionsbackend (rate limit, ingen tung last). Egen drift eller leverantör krävs. |
| OSM-tiles | Kartbilder | Tile-server | OSMF:s tile usage policy | Bra | Får inte användas som primär tile-server för en publik app; använd leverantör eller egen server (V1) |

**Beslut (D16):** första versionen använder lokal närmaste-ort-beräkning på öppna data
(Lantmäteriet/SCB i Sverige, Lantmäteriverket i Finland för Åland) för "här är du" – snabbt och
offline. Ingen kommersiell geokoder i första versionen. Adressnivå, kommersiell geokoder eller
egen Nominatim-instans utvärderas först i V1.

### 2.3 Vägnummer och vägnamn

| Källa | Vad | Åtkomst | Licens (att verifiera) | Kommentar |
|---|---|---|---|---|
| Trafikverket NVDB | Vägnät, vägnummer, vägnamn, väghållare | API (öppna data) | Villkor och licens måste kontrolleras (t.ex. CC BY) | Endast väg för "här är du"-raden; ingen trafik-/väglagsdata |
| OSM | Vägnät, vägnummer | Overpass/utdrag | ODbL 1.0 | Reservkälla |

### 2.4 Platser, kulturarv och natur

| Källa | Vad | Åtkomst | Licens (att verifiera) | Kommentar |
|---|---|---|---|---|
| Riksantikvarieämbetet (K-samsök, Fornsök) | Fornminnen, kulturhistoriska lämningar, byggnadsminnen | API/öppna data | Kontrollera licens och attributkrav | Bred täckning i hela landet; bra notabilitetssignal |
| Naturvårdsverket (Skyddad natur) | Nationalparker, naturreservat, Natura 2000, djurskyddsområden | API/öppna data | Kontrollera licens | Bra täckning; bra för "idag"-fakta (t.ex. föreskrifter, bad) |
| Länsstyrelserna | Naturreservat, rastplatser? (varierar) | Varierar | Varierar | Helst via Naturvårdsverket/öppna data; undvik enskilda skrap |
| OSM (Overpass eller eget utdrag) | Kyrkor, rastplatser, badplatser, utsiktsplatser, byggnader, kategorier | API/utdrag | ODbL 1.0, attribution "© OpenStreetMap contributors" | Bästa bredden för "vanliga" platser; kvalitet varierar |
| Wikidata | Koordinater, typ, notabilitet, koppling till Wikipedia, befolkning, skydd | API/SPARQL | CC0 | Nyckel för rankning och koppling till artiklar; kan vara ofullständig |
| Svenska kyrkan (att undersöka) | Kyrkor, församlingar, öppettider | Eventuellt öppna data/API | Kontrollera | Kan ge bättre kyrkdata än OSM |

### 2.5 Historia och nutid (text)

| Källa | Vad | Åtkomst | Licens (att verifiera) | Kommentar |
|---|---|---|---|---|
| Wikipedia (sv, en, andra språk) | Artiklar, sammanfattningar, historik | MediaWiki API | **CC BY-SA 4.0** (text); attribution krävs; dela-lika kan gälla bearbetningar | Kräver tydlig attribution, länk till artikel och licens. **Juridisk prövning av sammanfattning/översättning krävs** (bearbetning kan utlösa dela-lika). |
| Wikidata | Strukturerade fakta (befolkning, skydd, officiell webbplats, bild, nyckel) | API/SPARQL | CC0 | Undantag: vissa fält kan ha andra licenser; kontrollera |
| Kommuner/regioner | Ortbeskrivning, nutidsfakta, nyheter | Webb/API | Upphovsrätt; skrapning kräver tillstånd eller avtal | Kontakta kommuner/regioner för öppna data eller avtal |
| Verksamheters sidor | Öppettider, aktiviteter, nutid | Webb | Upphovsrätt | Skrapning är juridiskt osäker och sköra; avtal eller manuell kuratering är säkrare (V1) |

**Preliminär riktning:** historia och ortsbeskrivning ur Wikipedia/Wikidata, med **utdrag/egen
sammanfattning** (inte hela artikeln), alltid med källa och licensinformation. För "nutid":
strukturerade fakta från Wikidata (befolkning, skyddsstatus) + korta fakta från Wikipedia +
kommunala öppna data. Undvik fri generering.

### 2.6 Öppettider och verksamheter (V1)

| Källa | Vad | Licens/villkor | Kommentar |
|---|---|---|---|
| OSM `opening_hours` | Öppettider som taggats | ODbL 1.0 | Täckningen är ojämn men kan vara bra för kyrkor, bad, museum |
| Verksamheters egna sidor | Öppettider | Upphovsrätt, skrapningsrisk | Endast med avtal eller manuell kuratering |
| Google Places / liknande | Öppettider, betyg, platser | Strikt reglerad visning, lagring och kostnad | Kräver juridisk genomgång; kan inte blandas fritt med annan kartdata |
| Kommuner/regioner/turistbolag | Öppettider, säsong | Varierar | Kan finnas som öppna data eller genom avtal |

**Risk:** öppettider är den mest osäkra och dyraste datan. Stannar i V1 enligt Ö5 (eller senare).

### 2.7 Senaste nytt (V1, frivillig rad)

| Källa | Vad | Licens/villkor (att verifiera) | Kommentar |
|---|---|---|---|
| Sveriges Radio P4 lokalt | Lokala nyheter | Kontrollera SR:s API-villkor och rättigheter | Public service har stor lokal täckning; nyhetsartiklar kan omfattas av upphovsrätt |
| Lokaltidningar | Lokala nyheter | Upphovsrätt; **EU:s utgivarrätt (DSM art. 15)** gäller för pressutgivare | Kräver avtal eller mycket kort utdrag; juridisk prövning krävs |
| Kommunens nyhetssida / RSS | Kommunala nyheter | Upphovsrätt; kontakta kommunen | Ofta tillgängligt men varierar |
| Nyhets-API (aggregator) | Nyheter | Kommersiella villkor | Kostar; kontrollera täckning och rättigheter |
| Google News RSS | Nyheter | Användarvillkor | Inte en godkänd produktionskälla utan avtal |

**Preliminär riktning:** nyhetsraden är **inte** ett MVP-beroende. Visa bara rubrik, datum och
länk till originalkällan, och bara när en verifierad nyhet om platsen finns (max 12 månader).
Kräver juridisk prövning av utgivarrätt och public service-villkor. Annars utelämna raden helt.

### 2.8 Evenemang (V2)

| Källa | Kommentar |
|---|---|
| Kommuner, regioner, Visit Sweden, lokala turistbolag | Öppna data/avtal behöver undersökas. Utanför MVP och V1. |

### 2.9 Text-till-tal, ikoner och övrigt

| Behov | Lösning | Kommentar |
|---|---|---|
| Uppläsning | Web Speech API (webbläsarens taluppläsning) | Ingen tredjepart, inga API-nycklar, inga kostnader; röst sv-SE. Fallback: dölj "Läs upp" om stöd saknas |
| Ikoner | Egen pixelkonst | Inga externa licenser; konsekvent designspråk |
| Typsnitt | Systemets serif, monospace och sans-serif | Inga externa fonter = lättviktigt och inga licenser |
| Delningsbild | Renderas lokalt i webbläsaren | Inga externa tjänster |

### 2.10 Åland (och resten av Finland)

Beslut Ö10: **Sverige + Åland** i första versionen. Resten av Finland (fastlandet) skjuts fram.
Åland är svenskspråkigt, så språket och UI:t fungerar som i Sverige. Svenska myndighetsregister
täcker inte Åland; följande behöver verifieras:

| Behov | Möjliga källor | Kommentar (att verifiera) |
|---|---|---|
| Gränser, orter, ortnamn | Lantmäteriverket i Finland (Maanmittauslaitos, NLS) öppna data, Ålands landskapsregering, OSM | Licens och API-åtkomst kontrolleras |
| Vägnät och vägnummer | Ålands landskapsregering och/eller Trafikledsverket (Väylävirasto), OSM | Ansvarsfördelning mellan åländska och finska myndigheter behöver verifieras |
| Kulturarv och fornminnen | Ålands landskapsregering/Ålands museum, OSM, Wikipedia/Wikidata | RAÄ täcker inte Åland |
| Natur och skyddade områden | Åländska myndigheter, Natura 2000 (EU), OSM | Register och licenser behöver verifieras |
| Historia och nutid | Wikipedia (sv), Wikidata, åländska officiella källor | Samma licenskrav som i Sverige |
| Nyheter (V1) | Åländska medier, kommuner/landskapsregering | Utgivarrätt och villkor prövas som för Sverige |
| Turism och besöksmål | Visit Åland, Ålands landskapsregering | Kontakta för tillstånd/öppna data |

**Preliminär riktning:** i första versionen används OSM, Wikidata och Wikipedia (sv) som gemensam
bas för båda områdena, kompletterat med NLS och Ålands landskapsregering när licens och åtkomst
är verifierade. Källor som saknar tillstånd utelämnas hellre än används olovligt.

## 3. Licens- och attributionskrav (sammanställning)

| Källa | Attribut i appen | Övriga skyldigheter | Klart? |
|---|---|---|---|
| Wikipedia | "Källa: Wikipedia" + länk till artikeln + licenslänk (CC BY-SA 4.0) | Dela-lika kan kräva att bearbetning licensieras på samma sätt; jurist bör bedöma sammanfattningar | Att verifiera |
| Wikidata | "Källa: Wikidata" | CC0 – attribution god sed, inte krav | Att verifiera |
| OSM | "© OpenStreetMap contributors" + länk till ODbL | Dela-lika för databaser; attribut på varje plats där data används; kontrollera om delad bild/svar ska bära attributet | Att verifiera |
| Riksantikvarieämbetet | Källhänvisning + licens | Kontrollera licens och villkor | Att verifiera |
| Naturvårdsverket | Källhänvisning | Kontrollera licens | Att verifiera |
| Lantmäteriet/SCB | Källhänvisning om krävs | Kontrollera villkor för öppna data | Att verifiera |
| Trafikverket NVDB | Källhänvisning enligt licens | Kontrollera | Att verifiera |
| Lantmäteriverket i Finland (NLS) | Källhänvisning enligt licens | Kontrollera licens och villkor | Att verifiera |
| Ålands landskapsregering m.fl. | Källhänvisning enligt avtal/licens | Kontakta/verifiera | Att verifiera |
| Kommersiella leverantörer | Enligt avtal | Ofta krav på logotyp, villkor för lagring, förbud att blanda med konkurrenter | Att förhandla |

**Praktisk princip:** varje kort och varje delad bild ska ha en **källrad** med namn, länk och
licens. Bygg en källförteckning i appen ("Om innehållet") som förklarar hur texter tas fram.

## 4. Juridisk kontrollista att gå igenom i fas 0

- [ ] **Upphovsrätt:** får vi återge/sammanfatta texten? Vilka bearbetningar utlöser dela-lika?
- [ ] **Databasskydd (EU:s databasdirektiv):** gäller skydd för sammanställningen hos OSM, NVDB, SCB m.fl.? Vilka utdrag får vi göra?
- [ ] **Utgivarrätt för press (DSM art. 15):** gäller det nyhetsrubriker/utdrag? Krävs avtal för "senaste nytt"?
- [ ] **AI-förordningen / transparens:** om språkmodell används för sammanfattning – märkning, dokumentation och ansvar.
- [ ] **API-villkor:** rate limits, caching, lagringstid, attribution, förbud mot vidareförsäljning och blandning av data.
- [ ] **Skrapning:** undvik som huvudregel; om det ändå görs – kontrollera om det är tillåtet enligt avtal, upphovsrätt och databasrätt.
- [ ] **Public service och nyhetskällor:** särskilda villkor.
- [ ] **Åland och Finland:** vilka finska/åländska register och licenser gäller (NLS, Ålands landskapsregering, kulturarv, natur, vägar, nyheter)? Kontrollera också dataskydd och avtal för dessa källor.
- [ ] **GDPR:** personuppgiftsbiträdesavtal med alla leverantörer, dataminimering, radering, lagringsplats inom EU/EES där det krävs.
- [ ] **Barn och yngre:** appen riktar sig inte särskilt till barn; ingen åldersgräns behövs sannolikt, men kontrollera butiksregler.
- [ ] **Bildrättigheter:** bilder i kortet? MVP har inga bilder; annars kontrollera Commons-licenser per bild.
- [ ] **Varumärken och namn:** "Vägkanten" – kontrollera varumärkes- och domänläge innan lansering.

## 5. Attributions- och källvisning i produkten

- **På kortet:** varje block (Historia, Idag) visar korta källhänvisningar, t.ex.
  `[Källa: Wikipedia]`, `[Källa: Wikidata]`, `[Källa: RAÄ]`, `[Nyhet: … 2024-08-12]`.
- **Under kortet:** en "Källor och licenser"-rad som leder till en sida med fullständiga länkar,
  licenser och förklaring av hur texter tas fram (utdrag; ev. AI-sammanfattning först i V1).
- **Delad bild:** källhänvisning enligt licensen samt appnamn.
- **Cachade kort:** behåller sin källhänvisning; märks "Från cachen".
- **Översatt text (först i V1 enligt Ö7):** märks "Översatt från <språk>" med länk till originalet.

## 6. Kostnadsbild (att fylla i när leverantörer är valda)

| Post | Drivs av | Kommentar |
|---|---|---|
| Omvänd geokodning | antal uppslag × leverantörens pris | Minska med cachning per plats/koordinatruta |
| Kommersiella platsdata | avtal | Undvik om möjligt; OSM/RAÄ/Naturvårdsverket täcker mycket |
| Wikipedia/Wikidata | gratis (donation/rate limits) | Kontrollera API-regler och var en god användare; cacha |
| Nyheter | avtal per källa | Håll utanför MVP |
| Backend/drift | fast kostnad | Stateless proxy + cache; ingen användardatabas |
| Språkmodell | per anrop | Används inte i första versionen; utvärderas i V1 |
| Kartbilder | per tile-anrop (V1) | Utanför MVP |

## 7. Rekommenderad MVP-stack (följer besluten; leverantörer verifieras)

1. **Klient:** webb/PWA i mobilens webbläsare (iOS Safari, Android Chrome); service worker för
   offline-cache; valfri installation på hemskärmen (F21). Ingen native app, ingen appbutik.
2. **Position:** webbläsarens Geolocation (iOS/Android), endast medan sidan används.
3. **Lokal ankare:** Lantmäteriet/SCB-baserad ortdata för Sverige och NLS/Ålands
   landskapsregering för Åland (verifiera) – liten, paketerad eller hämtad och cachad →
   "här är du" på under 500 ms, fungerar offline.
4. **Platskatalog (backend):** batch-importerad från RAÄ (fornminnen), Naturvårdsverket (skyddade
   områden), OSM (kyrkor, rastplatser, bad, utsiktsplatser m.m.), Wikidata (notabilitet och
   kopplingar), Lantmäteriet/SCB (orter, gränser) samt för Åland OSM/Wikidata/Wikipedia och
   åländska källor (verifiera). Rankning sker i backend, inte genom live-anrop till fem API:er
   per tryck.
5. **Geokodning:** ingen kommersiell geokoder i första versionen (D16). Lokal
   närmaste-ort-beräkning täcker ankaret; adressnivå utvärderas i V1.
6. **Historia/nutid:** Wikipedia/Wikidata via backend, **utdrag** (första meningarna) och mallar
   – ingen generativ AI i första versionen (Ö4). Källa och licens alltid med.
7. **Senaste nytt:** V1, med juridisk prövning först. **Öppettider:** V1 eller senare.
8. **TTS, ikoner, typsnitt:** webbläsarens taluppläsning (Web Speech API med fallback), egen
   pixelkonst, systemets typsnitt.
9. **Förbud:** väder, väglag, trafik, konton, användardatabas, generativ AI i första versionen.

## 8. Verifierings- och öppna punkter före publik lansering

Beslutade: webb/PWA, inget konto, Sverige + Åland, ingen generativ AI i första versionen, ingen
kommersiell geokoder i första versionen (se [`beslutslogg.md`](beslutslogg.md)). Kvar att
verifiera innan publik lansering:

- [ ] Villkor och licens för Lantmäteriet, SCB, RAÄ, Naturvårdsverket, Trafikverket NVDB.
- [ ] Källor för Åland: Lantmäteriverket i Finland (NLS), Ålands landskapsregering, kulturarv,
      natur, vägnät, nyheter – vilka öppna data/API:er finns och får vi använda dem?
- [ ] Vilken kommersiell geokoder (om någon) är rimlig för V1 och vad får cachas?
- [ ] OSM: egen Nominatim + Overpass, eller leverantör? Kontrollera ODbL-krav och attribut.
- [ ] Wikipedia: hur ska utdrag (och i V1 översättning/sammanfattning) attribueras och licensieras? Jurist?
- [ ] Nyheter (V1): finns någon källa med tillstånd att visa rubrik + länk? Utgivarrättsbedömning.
- [ ] Öppettider: finns någon pålitlig källa för V1? Annars skjuts det fram.
- [ ] Källa för kyrkor och församlingar (Svenska kyrkan? OSM? Wikidata?).
- [ ] Kostnadsuppskattning per uppslag och per aktiv användare.
- [ ] Test av TTS (Web Speech API), Geolocation-hastighet och PWA-installation i iOS Safari och Android Chrome.
- [ ] Varumärkeskontroll för "Vägkanten" och domän.

---

*Status: inventering för fas 0. Inget avsnitt är juridiskt bindande eller slutgiltigt.*
