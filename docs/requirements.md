# Vägkanten — kravdokument (utkast 0.1)

> Arbetstitel: **Vägkanten** (alternativ: *Var är jag?*, *Utflykten*, *Mellantrafik*).
> Status: **krav- och beslutsfas klar för granskning** (2026-12-23). Inget är byggt. Beslut finns i [`beslutslogg.md`](beslutslogg.md) och sammanfattas i §11; det som är markerat **Beslut** gäller. Simulerade intervjuer finns i [`intervjurapport-barnfamiljer.md`](intervjurapport-barnfamiljer.md).
> Språk i produkten: svenska (sv-SE). Endast svenska i första versionen (Ö7).

---

## 1. Kort om idén

En reseapp för **bilburna roadtrips i Sverige och på Åland**. När du kör förbi något du inte kan placera – en kyrka, en sjö, en runsten, ett konstigt hus, en skylt, en utsiktsplats – trycker du på en enda stor knapp:

> **"Var är jag?"**

Appen hämtar din position, tar reda på var du är, letar upp vad som är värt att veta om platsen och ger dig ett kort, ärligt och läsbart **platskort**: en rad om var du är, 2–4 meningar historia och 1–3 fakta om platsen i dag (vad den är och används till, öppet/aktivt) samt, om det finns, en kort rad med senaste nytt. Kortet kan läsas upp, sparas och delas. Fokus är platsen ur ett historiskt och ett nutidsperspektiv – ingen väder-, väglags- eller trafikdata.

Det är inte en karta, inte en navigator och inte en reseguide som ska läsas i förväg. Det är **ett svar på frågan "vad är det här för ställe?" i det ögonblick frågan uppstår**, mitt i ett dygn av bilkörning genom Sverige och på Åland.

### Varför just detta

- Kartappar svarar på *hur du tar dig dit*, inte *vad du tittar på*.
- Turistinformation finns men är skriven för den som planerar hemifrån, inte för den som råkar passera.
- Sverige och Åland är fulla av platser som är halvt bortglömda: en bygdegård, en bruksort, en flottningsled, en kyrka från 1100-talet, en sjö med ett namn du aldrig hört. De har ofta bra information – på Wikipedia, hos länsstyrelsen, i Riksantikvarieämbetets register – men ingen samlad, kort, aktuell version vid vägkanten.
- I glesbygd är täckningen dessutom ojämn. Appen måste fungera hjälpligt även när den inte har kontakt med omvärlden.

### Lättvikt är ett hårt krav

Webbappen ska vara **lättviktig och enkel att köra**. Det betyder:

- **Ingen inloggning, inget konto, ingen registrering.** Öppna webbläsaren → tryck "Var är jag?". Ingen e-post, inget telefonnummer, inget lösenord, inga sociala inloggningar.
- **Ingen påtvingad onboarding.** Högst en kort förklaring till platsåtkomst innan webbläsarens behörighetsdialog. Inga guider, rundturer eller "välj dina intressen"-steg.
- **Ingen betalvägg, inga annonser.** Första versionen är gratis. Eventuell framtida monetarisering får aldrig kräva konto eller inloggning.
- **All data lokalt i webbläsaren** (sparade platser, historik, cache). Ingen kontoserver, ingen synk som kräver konto. Överföring mellan enheter sker med export/import av fil (F19).
- **Få och sena behörigheter.** Plats begärs först vid tryck på "Var är jag?", endast medan sidan används. Inga andra behörigheter i MVP.
- **Litet och snabbt.** Liten första inläsning, snabb start, inga tunga ramverk i onödan, ingen bakgrundstjänst, låg batteriförbrukning.
- **Inga användarkonton i backend.** Backend är en stateless proxy/cache för API-nycklar och datakällor – aldrig en användardatabas.
- **Webb först (Ö1/Ö2).** Fungerar i mobilens webbläsare (iOS Safari, Android Chrome). PWA-installation på hemskärmen är valfri (F21); ingen native app och ingen appbutik i första versionen.
- **Fungerar utan nät.** Kärnflödet ska ge ett ärligt svar även med dålig täckning.

### Det svåra är inte knappen

Knappen är enkel. Det svåra är tre saker, och de är produktens kärnproblem:

1. **Vad är det du tittar på?** GPS ger en punkt, inte ett ställe. Mitt ute på landsbygden kan punkten vara "åkermark utanför Vingåker". Appen måste välja en rimlig "ankerpunkt" (närmaste ort, eller ett objekt inom synhåll) och vara tydlig med hur säker den är.
2. **Innehållet måste vara sant och aktuellt.** Historia får inte hittas på. Den ska komma från källor och visas med källa. Nutiden (vad som gäller i dag, öppettider, senaste nytt) måste komma från aktuella källor, inte från en gammal text.
3. **Det ska gå att läsa på 30 sekunder i en bil.** Kort, konkret, på svenska, läsbart högt, med stora knappar och utan att man behöver skriva något.

---

## 2. Målgrupper och personor

| Persona | Vem | Behov | Vad appen ger |
|---|---|---|---|
| **Söndagsbilisten** (primär) | Par eller familj, 35–70 år, kör ut en dag utan mål, stannar vid saker de ser | "Vad är det där?" utan att behöva googla med en hand på ratten | Ett kort svar, uppläsning, sparat minne av dagen |
| **Långfärdaren** (primär) | Pendlar/långkör semestersträckor, stannar vid rastplatser, bruksorter, sevärdheter längs vägen | Snabb hjälp att avgöra om det är värt en avstickare | Kort dom + "värt en avstickare?" + praktiskt (parkering, toa, laddning) |
| **Upptäckaren** (sekundär) | Nyfiken, gillar historia och natur, kör småvägar | Fördjupning, spara och dela | "Läs mer", källor, samlingar, delning |
| **Den lokala** (sekundär) | Bor i trakten, vill visa besökare | Bra att kunna berätta | Delbara kort, korrigeringar |
| **Innehållsansvarig** (intern roll) | Kuraterar och rättar innehåll | Översikt över luckor och fel | Interna verktyg (fas 2+) |

Geografisk utgångspunkt: **Sverige och Åland**. Sverige med alla 21 län; Åland är en svenskspråkig, självstyrd region. Resten av Finland (fastlandet) är utanför scope i första versionen (Ö10). Tätort som glesbygd. Vägnät: allmänna och enskilda vägar i båda områdena.

---

## 3. Kärnupplevelsen: "Var är jag?"-loopen

### 3.1 Stegen (funktionell specifikation)

1. **Tryck.** En enda stor knapp, alltid nåbar. Inget formulär, ingen inloggning, ingen sökning.
2. **Position.** Hämta senaste kända position med hög noggrannhet (förväntat ±10–30 m). Om position saknas eller är för grov: be om tillstånd igen eller visa "kan inte avgöra var du är just nu".
3. **Ankare.** Bestäm *var* användaren är:
   - närmaste namngivna ort/samhälle, med avstånd och riktning (t.ex. "4 km sydväst om Vingåker"),
   - kommun och län,
   - väg (vägnummer och riktning, om tillgängligt),
   - om användaren är i en tätort: ortens namn som primär ankare.
4. **Kandidater.** Leta upp tänkbara mål inom en radie (riktvärde: **inom synhåll ~300 m**, utökat **~2 km** för särskilt anmärkningsvärda objekt). Rangordna efter:
   - närhet,
   - "notabilitet" (finns en Wikipediartikel / är ett registrerat fornminne / är skyddad natur / är en känd anläggning),
   - riktning i förhållande till färdriktning (det man kör *mot* eller precis passerar väger tyngre),
   - kategori (kyrka, slott/herrgård, bruksmiljö, naturreservat, nationalpark, runsten/fornminne, utsiktsplats, bad, rastplats, industri/byggnad, konst, evenemang).
5. **Välj mål.**
   - **Ett dominant mål** → visa dess kort direkt.
   - **2–4 rimliga kandidater** → visa kortet för den mest sannolika, men med en rad klickbara alternativ direkt under: "Är det något av det här du tittar på? · Kyrkan · Rastplatsen · Sjön". Ett tryck byter kort.
   - **Inget träff** → visa ett *områdeskort*: närmaste ort/kommun, landskap, vad området är känt för, samt ett par nutidsfakta. Var tydlig med att det är området och inte ett enskilt objekt.
6. **Sätt ihop innehållet** från källor (se §6). Historik från etablerade källor. "Nu" från levande API:er. Ingen frihängande generering utan källstöd.
7. **Visa platskortet** (§3.2).
8. **Logga händelsen** lokalt (senast besökta platser) om användaren tillåter det, för historik och förbättring.

### 3.2 Platskortet — innehåll och form

Kortet ska rymmas på en mobilskärm utan att man behöver scrolla för att förstå vad det är. Ordning:

```
┌────────────────────────────────────────────┐
│  [Kategori-ikon]  KYRKAN I VINGÅKER        │  ← titel, max ~40 tecken
│  Du är i Vingåker, Södermanlands län       │  ← "här är du"-raden
│  På Västra Vägen, 300 m från kyrkan        │
├────────────────────────────────────────────┤
│  HISTORIA                                  │
│  2–4 meningar, på svenska, konkret,        │
│  årtal och namn.                           │
│  Läs mer ›         Källor: Wikipedia, RAÄ  │
├────────────────────────────────────────────┤
│  IDAG                                      │
│  · Aktiv församlingskyrka, öppen 9–18      │
│  · Senaste nytt: renovering klar 2024      │  ← bara om det finns
│  Källor: ..., uppdaterad 2024-05           │
├────────────────────────────────────────────┤
│  BRA ATT VETA                              │
│  Parkering vid kyrkogården · toalett finns │
│  · hund tillåten i kyrkparken              │
├────────────────────────────────────────────┤
│  [🔊 Läs upp] [☆ Spara] [↗ Dela] [🧭 Hit]  │
└────────────────────────────────────────────┘
```

**Krav på kortet**
- Titel + "här är du"-rad + historia ska gå att läsa på **under 30 sekunder** (och läsas upp på under 20 sekunder).
- Historia: **max 4 meningar** i kort läge. En "Läs mer"-utökning får visa längre text.
- "Idag" har **högst 3 rader** (minst en nutidsrad, ev. en nyhetsrad). Varje rad ska ha källa och datum (t.ex. "Wikipedia, uppdaterad 2024-05").
- **Källa visas alltid**, klickbar, för både historia och nuläge.
- Om något inte är känt: skriv **"Ingen uppgift"** eller utelämna raden. Hitta aldrig på. Ingen rad får vara en gissning.
- Om innehållet är maskinsammanfattat ska det framgå med en diskret märkning, t.ex. "Sammanfattat ur källorna" med källänkar.
- Ålder på historisk text visas om den kan påverka sakligheten (t.ex. "Texten uppdaterad 2019").
- Färg och typografi ska klara svagt ljus, starkt solljus och mörkerläge.
- Stora tryckytor (minst 44×44 pt), tydlig hierarki, ingen liten text under 15 pt (skalar med Dynamic Type / Android font scale).

### 3.3 Fallback-trappa (måste alltid ge ett svar)

| Situation | Vad appen gör |
|---|---|
| Position ok, dominant objekt | Fullt platskort |
| Position ok, flera kandidater | Kort + kandidatchips ("Är det något av detta?") |
| Position ok, inget objekt | Områdeskort (ort, kommun, landskap, kända drag) |
| Position grov (> 200 m) | Områdeskort + "platsen är ungefärlig" |
| Ingen GPS-position | "Kan inte avgöra var du är" + knapp "Försök igen" + väg till webbläsarens platsinställningar |
| Ingen täckning | Senast cachade kort för platsen om det finns, annars "Ingen täckning – vi visar det vi har sparat" + områdesinfo om den finns lokalt |
| Okänd plats helt | Ärlig tomvy: "Vi hittar inget om den här platsen ännu" + "Föreslå vad som finns här" (fas 2) |
| Språk i källan är inte svenska | Använd svensk källa om sådan finns; annars utelämna raden. Översättning först i V1, märkt som översatt (Ö7) |

---

## 4. Funktioner

### 4.1 Funktionstabell

| ID | Funktion | Fas | Prioritet |
|---|---|---|---|
| F1 | **"Var är jag?"** – ett tryck, position, platskort | MVP | Måste |
| F2 | **Platskortet** – historia + nutid + källor | MVP | Måste |
| F3 | **Kandidatchips** – disambiguering när flera saker ligger nära | MVP | Måste |
| F4 | **Områdeskort** – när inget objekt hittas | MVP | Måste |
| F5 | **Läs upp** (TTS) och **körläge** | MVP | Måste |
| F6 | **Spara & historik** över besökta platser | MVP | Måste |
| F7 | **Offline och cache** (senast visade kort + områdesdata) | MVP | Måste |
| F8 | **Dela** ett kort (bild/länk) | MVP | Måste |
| F9 | **Tillstånd och integritet** (plats, nekad plats, radera data) | MVP | Måste |
| F10 | **Manuell karta** – bläddra och tryck på valfri plats (även utan att vara där) | V1 | Bör |
| F11 | **Senaste nytt** – senaste relevanta nyhet om platsen (om sådan finns), med källa och datum | V1 | Bör |
| F12 | **Öppettider och säsong** för besöksmål | V1 | Bör |
| F13 | **Praktiskt** – parkering, toalett, laddning, hund, tillgänglighet | V1 | Bör |
| F14 | **Reseplanering / "vad finns längs vägen?"** – rutt med stopp | V2 | Kan |
| F15 | **Samlingar och listor** ("Vår Värmlandsrunda") | V1 | Bör |
| F16 | **Bidra** – rätta fel, lägg till tips och bilder | V2 | Kan |
| F17 | **Evenemang "händer i dag/nära"** | V2 | Kan |
| F18 | **CarPlay / Android Auto** | V2 | Kan |
| F19 | **Export/import av sparade platser** (fil) – ersätter konto och synk | V1 | Bör |
| F20 | **Interna kvalitetsverktyg** (rapporter, luckor, källstatus) | V1 | Bör |
| F21 | **PWA-installation på hemskärmen** (valfri, ingen appbutik) | MVP | Bör |

**Utanför scope (uttalat)**: navigation och röststyrning av rutt, bokning av boende/aktiviteter, sociala flöden, spelifiering/badges, community-chatt, redigering av kartdata, internationella resor utanför Sverige och Åland. **Native appar och appbutik är utanför scope i första versionen** – webben är produkten. **Konto, inloggning, registrering och synk mellan enheter är också utanför scope** – appen ska vara lättviktig och fungera helt utan konto. Överföring mellan enheter sker i stället via export/import av fil (F19). Väder-, väglags- och trafikdata hör inte heller till kortet – fokus är platsens historia och nutid. **Resten av Finland (fastlandet)** är utanför scope i första versionen och V1 (Ö10).

### 4.2 MVP – det vi bygger först

MVP:ns enda syfte: **bevisa att ett tryck kan ge ett bra, sant och användbart svar på 30 sekunder, i en bil, i Sverige och på Åland.**

I MVP ingår F1–F9 + F21 (där F2 omfattar både historia och nutid). Allt annat är borta – inklusive nyheter (F11), öppettider (F12), praktiskt (F13) och manuell karta (F10), som ligger i V1. Webben är produkten: ingen native app, ingen appbutik.

MVP är klar när en användare kan:
1. öppna webbappen i mobilens webbläsare – utan konto, inloggning eller appbutik – trycka "Var är jag?" och få ett kort inom 3 sekunder på 4G,
2. läsa/läsa upp historiken och se minst en källbelagd nutidsrad,
3. spara platsen, dela den och se den igen i historiken,
4. få ett ärligt svar även mitt i skogen, med dålig täckning, eller med nekad platsåtkomst,
5. få samma fungerande kort i både Sverige och på Åland.

### 4.3 Väg framåt

- **Fas 0 – krav och beslut** (klar för granskning): beslut Ö1–Ö12 i [`beslutslogg.md`](beslutslogg.md), simulerade barnfamiljsintervjuer, datakälls-, arkitektur- och skissunderlag.
- **Fas 1 – MVP (webb/PWA)**: F1–F9 + F21 (historia + nutid). Endast webb – ingen native app, ingen appbutik.
- **Fas 2 – V1**: manuell karta, öppettider/säsong, praktiskt, samlingar, export/import av sparade platser, nyheter (efter juridisk prövning), felrapporter, kvalitetsverktyg.
- **Fas 3 – V2**: längs vägen-planering, bidrag, evenemang, CarPlay/Android Auto. Resten av Finland (fastlandet) kan läggas till i en senare fas.
- **Löpande**: innehållskvalitet, källtäckning, kostnad per uppslag, batteri.

---

## 5. Användarberättelser med acceptanskriterier

Format: *Som <roll> vill jag <mål> så att <nytta>.* AC i *Givet/När/Så* där det behövs.

### Epik A – "Var är jag?" (F1, F3, F4)

**A0. Fungera i webbläsaren (Måste)**
Som användare vill jag kunna öppna tjänsten i mobilens webbläsare utan att installera någon app från en appbutik, så att det är enkelt att börja.
- Fungerar i aktuella versioner av iOS Safari och Android Chrome (datorwebbläsare som bonus).
- Ingen appbutik, inget konto och ingen registrering krävs; första besöket kan gå direkt till "Var är jag?" efter platsåtkomst.
- PWA-installation på hemskärmen är valfri (F21) och får aldrig krävas för att använda tjänsten.
- Saknar webbläsaren stöd för en funktion (t.ex. uppläsning) faller den tillbaka enligt krav och visar aldrig en tyst knapp.

**A1. Ett tryck, inget mer (Måste)**
Som bilförare vill jag kunna trycka på en enda stor knapp och få ett svar, så att jag inte behöver skriva, söka eller välja i menyer medan jag kör.
- Givet att appen är öppen och platsåtkomst är beviljad: när jag trycker "Var är jag?" visas ett laddningstillstånd inom 0,3 s och ett kort inom **3 s** vid god täckning.
- Inga obligatoriska fält, ingen inloggning, ingen vald kategori.
- Knappen är nåbar med ett finger utan att titta, och fungerar även med handskar (stor träffyta).

**A2. Veta var jag är (Måste)**
Som användare vill jag att kortet först och tydligast säger var jag befinner mig, så att jag får fotfäste.
- Kortet visar: närmaste ort, kommun och region (län i Sverige, Åland på Åland); samt avstånd och riktning dit när jag inte är i orten (t.ex. "4 km sydväst om Vingåker").
- Om vägdata finns visas vägnummer.
- Om positionens noggrannhet är sämre än 200 m markeras svaret som "ungefärligt".

**A3. Flera saker på samma ställe (Måste)**
Som användare som stannat vid en kyrka med en runsten bredvid vill jag kunna välja vilken av sakerna jag menar, så att jag inte får fel historia.
- Om 2–4 kandidater inom tröskelvärdet finns visas de som klickbara chips under titeln.
- Ett tryck på ett chip byter kort utan att ladda om sidan; fokus och uppläsning följer med.
- Kandidaterna visas i rimlighetsordning och är märkta med kategori.
- Om fler än 4 kandidater finns visas de 4 bästa + "Visa fler".

**A4. Inget att visa (Måste)**
Som användare mitt i ett skogsområde vill jag ändå få något meningsfullt, så att appen inte känns trasig.
- Om inget objekt hittas visas ett områdeskort med ort, kommun, län, landskap och en kort ortsbeskrivning från närmaste källa.
- Det står uttryckligen att svaret gäller området, inte ett visst objekt.
- Om inte heller områdesdata finns visas en ärlig tomvy med förslag på nästa steg.

**A5. Felaktig position eller fördröjd tid (Bör)**
Som användare vill jag inte få fel platskort om appen använt en gammal position.
- Om senaste position är äldre än 60 s visas "positionen kan vara inaktuell" innan kortet, och appen försöker hämta en ny.
- Om platsen inte matchar tidigare besök (t.ex. jag har kört 20 mil) visas aldrig ett gammalt kort som om det vore aktuellt.

**A6. Jag vet var jag är men vill veta mer om något annat (Bör, V1)**
Som användare vill jag kunna bläddra på en karta och trycka på en plats jag inte står på, så att jag kan planera och drömma även hemifrån.
- Kartan är sökbar och drar nytta av samma kortmotor (F10).
- Fungerar utan platsåtkomst.

**A7. Fungera på Åland (Måste)**
Som användare på Åland vill jag få samma platskort som i Sverige, så att tjänsten inte tar slut vid gränsen.
- Position, ankare och platskort fungerar på Åland; kommun visas och regionen visas som Åland.
- Källor som täcker Åland används och visas med licens och attribution precis som övriga källor.
- Där en källa saknas visas "Ingen uppgift" eller områdeskort – aldrig påhittat innehåll.
- Täckningstestet omfattar minst 5 punkter på Åland.

### Epik B – Platskortet (F2, F11)

**B1. Kort historia med källa (Måste)**
Som användare vill jag få en kort och konkret historisk beskrivning, så att jag förstår varför platsen är intressant.
- Historiken är **högst 4 meningar** i kort läge, på svenska, i presens/passande tempus, med minst ett konkret årtal eller namn om källan har det.
- Minst en källa visas med namn och klickbar länk.
- Texten är hämtad från en angiven källa eller sammanfattad ur angivna källor – aldrig påhittad.
- Finns ingen historik: raden visas som "Ingen historik finns tillgänglig" hellre än en gissning.
- "Läs mer" visar en längre text (max ~200 ord) och alla källor.

**B2. Platsen i dag – nutid (Måste)**
Som användare vill jag veta vad platsen är och hur den används i dag, så att jag förstår platsen både historiskt och i nutid.
- Kortet visar minst en och högst tre konkreta nutidsrader: vad platsen är i dag (verksamhet, användning, näring, befolkning) och om den är öppen/aktiv, med källa och datum.
- Nutidsuppgifterna ska vara källans senast uppdaterade uppgift och visas med datum eller tidsstämpel; ingen gissning.
- Finns ingen nutidsinformation: "Ingen nutidsinformation finns tillgänglig" hellre än en gissning.
- **Ingen väder-, väglags- eller trafikinformation visas** – kortet handlar om platsen, inte om vädret.

**B2b. Senaste nytt (Bör, V1)**
Som användare vill jag veta om det har hänt något särskilt på platsen nyligen, så att jag får en aktuell bild.
- Om en verifierad nyhet om platsen finns publicerad de senaste 12 månaderna visas en kort rad med rubrik, datum och källa (t.ex. lokalnyheter, kommunens nyhetssida).
- Nyhetsraden visas bara om den handlar om platsen; annars utelämnas den helt.
- Nyheter är aldrig obligatoriska: kortet fungerar utan.

**B3. Öppettider och säsong (Bör, V1)**
Som användare vill jag inte köra 2 mil i onödan till ett stängt besöksmål.
- Om öppettider finns visas "Öppet nu / Stängt nu" med källa och senast uppdaterad.
- Om säsongsinformation finns visas den (t.ex. "Sommaröppet juni–augusti").
- Oklara uppgifter visas som "Ingen uppgift om öppettider".

**B4. Värt en avstickare? (Bör)**
Som långfärdare vill jag snabbt förstå om platsen är värd att svänga in till.
- Kortet kan visa en enkel, ärlig bedömning baserad på kategori, källans beskrivning och eventuella betyg – men bedömningen ska vara motiverad och inte påhittad. (Designas i V1; MVP kan utelämna.)

**B5. Källor och transparens (Måste)**
Som användare vill jag kunna se var uppgifterna kommer ifrån, så att jag kan lita på dem och läsa mer.
- Varje block (historia, nutid, nyhet, öppettider) har en egen källhänvisning.
- En sida "Om innehållet" förklarar hur texter tas fram och vad som är AI-sammanfattat.
- Attribution som licenserna kräver (t.ex. CC BY-SA för Wikipedia/Wikidata) visas där det behövs.

**B6. Fel i innehållet (Bör, V1)**
Som användare vill jag kunna säga att något är fel, så att appen blir bättre.
- På varje kort finns "Rapportera fel" (nås via menyn på kortet, inte med ett missklick).
- En rapport skickas med plats, fält och en frivillig kommentar; ingen platsdata sparas utöver det som behövs.
- Återkoppling visas ("Tack – vi tittar på det").

### Epik C – Körläge och uppläsning (F5)

**C1. Läs upp kortet (Måste)**
Som förare vill jag kunna få kortet uppläst, så att jag kan hålla ögonen på vägen.
- En tydlig "Läs upp"-knapp läser upp titel, "här är du", historia och nutid på svenska.
- Uppläsningen kan avbrytas med ett tryck och fortsätter inte automatiskt i bakgrunden om appen lämnas.
- Använder webbläsarens inbyggda taluppläsning (Web Speech API) och respekterar enhetens ljudinställningar. Saknar webbläsaren stöd döljs "Läs upp" och texten visas – ingen tyst knapp.
- Text som läses upp markeras visuellt.

**C2. Körläge (Måste)**
Som förare vill jag att appen beter sig annorlunda när jag kör, så att den inte distraherar.
- När hastigheten överstiger 20 km/h (via Geolocation när webbläsaren kan läsa hastigheten) eller manuell körlägesknapp växlar appen till körläge: större text, färre knappar, ingen karta, tydlig "Läs upp"-knapp.
- I körläge visas aldrig popup-fönster eller tangentbord.
- Rörelse och animationer minskas (även enligt systemets "minska rörelse").
- Saknas hastighetsdata finns alltid en manuell körlägesknapp.

**C3. Tillbaka till bilen (Bör)**
Som användare vill jag kunna se mitt senaste kort när jag startar appen igen.
- Senast visade kort visas vid återstart utan nytt tryck (om det inte är äldre än 24 h, då visas startvyn).

### Epik D – Spara, historik och dela (F6, F8)

**D1. Spara en plats (Måste)**
Som användare vill jag spara platser jag gillar, så att jag minns dem.
- Ett tryck på "Spara" sparar platsen lokalt med titel, position, besökskort och tidpunkten – utan konto och utan inloggning.
- Sparade platser visas i en lista sorterad senast sparad / alfabetiskt / avstånd.
- Att ta bort en sparad plats tar ett tryck + en bekräftelse.

**D2. Historik över besökta platser (Måste)**
Som användare vill jag se var jag varit, så att jag kan berätta eller återskapa resan.
- Alla uppslag de senaste 30 dagarna sparas lokalt och visas i en tidslinje (kan stängas av i inställningar).
- Användaren kan radera hela historiken med en knapp.
- Ingen historik lämnar enheten utan uttryckligt samtycke.

**D3. Dela ett kort (Måste)**
Som användare vill jag kunna dela platsen med mina vänner, så att de får samma upplevelse.
- "Dela" skapar dels en bild (kortet renderat som bild med appens namn och källa), dels en text med titel, område och en kort sammanfattning.
- Delning använder systemets delningsmeny.
- En delad bild innehåller källhänvisning enligt licensen.

**D4. Samlingar (Bör, V1)**
Som användare vill jag kunna skapa en lista för en resa, så att jag har mina stopp samlade.
- Skapa/byt namn/ta bort samling; lägga till sparade platser.
- En samling kan delas som bild/text.

**D5. Flytta mina platser mellan telefoner (Bör, V1)**
Som användare vill jag kunna ta med mina sparade platser till en ny telefon utan att skapa konto.
- Export skapar en fil med sparade platser och samlingar; import läser in den och visar en förhandsvisning innan den slås ihop med befintliga platser.
- Ingen server och ingen inloggning krävs.

### Epik E – Offline och tillförlitlighet (F7)

**E1. Dålig täckning (Måste)**
Som användare i glesbygd vill jag att appen inte kraschar eller ger en tom sida när täckningen är dålig.
- Senast hämtade kort per plats-id cachas lokalt (minst 30 dagar).
- Vid uppslag utan nätverk: om platsen har cache visas det cachade kortet med tydlig märkning "Visas från cachen, kan vara inaktuellt – senast uppdaterad <datum>".
- Om platsen saknar cache visas en förklarande vy med "Försök igen" och senaste kända områdesinfo om den finns.

**E2. Offline-förberedelse (Bör, V1)**
Som användare som ska åka till ett område utan täckning vill jag kunna ladda ner området i förväg.
- Möjlighet att ladda ner ett område (t.ex. en kommun eller en radie runt en rutt) med kort och ortsdata.
- Tydlig storleksangivelse och hantering av lagringsutrymme.
- Automatisk uppdatering när nät finns.

**E3. Raskt svar (Måste)**
Som användare vill jag inte vänta i onödan.
- 90-procent av uppslag med god täckning ger ett kort inom 3 sekunder.
- Vid långsammare svar visas först ett lokalt genererat "här är du"-kort (ort) och därefter berikas det med historia och nutid när svaret kommer.

### Epik F – Integritet och behörigheter (F9)

**F1. Platsåtkomst (Måste)**
Som användare vill jag förstå varför appen vill ha min position, så att jag vågar säga ja.
- En förklarande skärm visas innan systemets behörighetsdialog, med exempel på vad som händer och att platsen inte säljs eller delas.
- Endast "när appen används"-behörighet efterfrågas i MVP (ingen bakgrundsplats).
- Om plats nekas: appen fungerar fortfarande med manuell karta och sökning (V1) eller visar en tydlig väg till inställningarna (MVP).

**F2. Ingen spårning utan samtycke (Måste)**
Som användare vill jag att mina rörelser stannar hos mig.
- Positionshistorik sparas bara lokalt och bara om användaren har historik påslagen (standard: på, men tydligt avstängningsbar).
- Ingen analys eller kraschrapportering skickas utan samtycke.
- Policy och personuppgiftsinformation är tillgänglig på svenska och på en klick bort.

**F3. Radera allt (Måste)**
Som användare vill jag kunna radera alla mina uppgifter.
- "Radera all data" tar bort sparade platser, historik och cache och visar en bekräftelse.
- Inga konton finns, så all data är lokal och raderas i sin helhet på enheten.

### Epik G – Kvalitet på innehållet (interna, F20)

**G1. Innehållsluckor (Bör)**
Som innehållsansvarig vill jag se var appen saknar svar, så att vi kan förbättra täckningen.
- Varje uppslag utan träff, varje kandidatval och varje "rapportera fel" loggas aggregerat och anonymt (efter samtycke).
- En lista över de vanligaste saknade platserna och kategorierna kan tas fram.

**G2. Källor som slutar fungera (Bör)**
Som utvecklare vill jag upptäcka när en datakälla är nere eller ändrar format, så att korten inte blir tomma utan att vi märker det.
- Övervakning av varje källa med larm, samt status "senast lyckade hämtning".
- Fallback till nästa källa eller utelämnad rad när en källa fallerar.

---

## 6. Innehåll och datakällor

Detta är den mest osäkra delen och ska verifieras i fas 0 (licenser, villkor, kostnad, kvalitet per källa).

### 6.1 Position och omvärld

| Behov | Möjliga källor | Kommentar |
|---|---|---|
| Position | Plattformens GPS (CoreLocation / FusedLocation) | Ingen tredjepart behövs |
| Omvänd geokodning, ort, kommun, län | Kommersiell geokodningstjänst (t.ex. Mapbox/Google/HERE) eller Lantmäteriets öppna data | OSM/Nominatim har strikt användningspolicy – måste utredas |
| Vägnamn/vägnummer | Trafikverket (NVDB), OSM | API-åtkomst och licenskrav utreds |
| Fornminnen och kulturarv | Riksantikvarieämbetet (K-samsök, Fornsök) | Öppna data, bra täckning |
| Natur och skyddade områden | Naturvårdsverket, Länsstyrelserna, OSM | Naturreservat, nationalparker, rastplatser |
| Historia, ortsbeskrivning | Wikipedia (sv och andra språk), Wikidata | CC BY-SA – attribution krävs |
| Kommun- och ortnamn | Lantmäteriet, SCB, Wikimedia | Ortnamnsregistret kan ge historiska namn |
| Åland: gränser, orter, vägnamn | Lantmäteriverket i Finland (NLS) öppna data, Ålands landskapsregering, OSM, Wikidata | Svenska myndighetsregister (Lantmäteriet, SCB, RAÄ, Naturvårdsverket, NVDB) täcker inte Åland – egna källor krävs, verifiera |
| Åland: kulturarv, natur och turism | Ålands landskapsregering/Ålands museum, Natura 2000, OSM, Wikipedia/Wikidata, Visit Åland | Verifiera vilka öppna data och API:er som finns |

**Åland:** de svenska register som nämns ovan (Lantmäteriet, SCB, RAÄ, Naturvårdsverket, NVDB) gäller Sverige. För Åland krävs finska och åländska källor enligt raderna ovan. Källor som fungerar i båda områdena är OSM, Wikidata och Wikipedia (sv).

### 6.2 Nutid, öppettider och senaste nytt

| Behov | Möjliga källor | Kommentar |
|---|---|---|
| Nutidsfakta om platsen | Wikipedia/Wikidata, kommuner, verksamheters sidor | Vad platsen är och används till i dag |
| Öppettider | Verksamheters egna sidor, Google Places, OSM `opening_hours` | Svårt och fragmenterat; kräver tydlig källa och färskhet |
| Senaste nytt | Lokala nyhetskällor i Sverige och på Åland (t.ex. Sveriges Radio P4 lokalt, lokaltidningar, kommunens nyhetssida), nyhets-API | Bara nyheter om platsen, max 12 månader, alltid källa och datum; juridisk prövning krävs (V1) |
| Evenemang | Kommuner, regioner, Visit Sweden m.fl. | Fas 3 |

### 6.3 Principer för innehållet
1. **Källstöd före flyt.** Hellre kort, torrt och sant än långt, vackert och påhittat.
2. **Ingen påhittad fakta.** En språkmodell får bara sammanfatta eller översätta angivna källor, och resultatet märks som sammanfattning med länkar.
3. **Färskhet synlig.** Varje dynamisk rad visar källa och tid.
4. **Svenska först.** I första versionen används bara svenska källor (gäller även Åland); översättning av utländska källor först i V1 och ska då märkas.
5. **Licens efterlevs.** Attribution för CC BY-SA och andra licenser visas på kortet och i delningar.
6. **Rättelsebart.** Felrapporter och innehållsverktyg är en del av produkten, inte en eftertanke.
7. **Tillgängligt.** Klarspråk, inga onödiga facktermer, begripligt även för den som inte är svensk.

### 6.4 Viktiga osäkerheter
- **Hur många platser har bra underlag?** Täckningen är sannolikt god för kyrkor, naturreservat, tätorter och större sevärdheter, men tunn för "vanliga" platser längs småvägar. MVP bör mätas mot verkliga uppslag i hela landet.
- **Öppettider** är den dyraste och sköraste datan. Den bör inte ingå i MVP om den inte kan göras pålitlig.
- **Kostnad per uppslag** för geokodning och eventuell språkmodell måste beräknas tidigt (se NFR).
- **AI-sammanfattning** får inte bli en felkälla. Om den används måste den vara grundad i uttryckliga källor och visas som sådan.
- **Senaste nytt** är ojämnt och kan bli irrelevant; kräver träffsäker relevansfiltrering, 12-månadersgräns och tydlig källa – annars utelämnas raden.
- **Åland:** svenska myndighetsregister täcker inte Åland; finska och åländska källor måste verifieras och täckningen mätas (minst 5 testpunkter i täckningstestet).

---

## 7. Icke-funktionella krav

### 7.1 Prestanda
- Första inläsning till interaktiv sida: **≤ 2 s** på 4G (mobil, enheter från de senaste 4–5 åren).
- "Var är jag?" till färdigt kort: **≤ 3 s** vid 4G (median), **≤ 8 s** vid dålig täckning eller timeout-därefter fallback.
- Lokal "här är du"-raden visas inom **500 ms** (ort från cache/position).
- Första inladdning: mål **< 1 MB överfört** (exkl. ev. lokal ortsdata); inga bilder eller externa fonter i första versionen.

### 7.2 Batteri och data
- Körläge med skärm på: **< 5 % batteri per timme** utöver normal användning.
- Inget kontinuerligt GPS-spår i bakgrunden i MVP.
- Dataanvändning per uppslag: sikta på **< 200 kB** (exkl. kartbilder i V1).

### 7.3 Tillförlitlighet
- Appen kraschar inte vid nätverksfel, nekad plats eller timeout.
- Varje uppslag slutar i något av fallen i fallback-trappan (§3.3) – aldrig i en oändlig laddningssnurra.
- Källor har timeout (t.ex. 2 s per källa) och oberoende felhantering.

### 7.4 Tillgänglighet
- WCAG 2.1 AA-nivå för appens vyer.
- Stöd för skärmläsare (VoiceOver/TalkBack), systemets textskalning och webbläsarzoom, tillräcklig kontrast (4.5:1), fokusordning.
- Körläge: minsta tryckyta 44×44 pt, text som går att läsa i starkt solljus.
- Uppläsning fungerar utan att förlita sig på syn.

### 7.5 Säkerhet och integritet
- GDPR: personuppgiftsbiträdesavtal med underleverantörer, dataminimering, rättelse och radering.
- Platsdata lämnar aldrig enheten för lagring utan samtycke; vid anrop till tredjepart skickas koordinater endast i den utsträckning som behövs.
- Inga hemligheter i klienten; API-nycklar hanteras via backend/proxy.
- TLS överallt; certificate pinning övervägs (V1).

### 7.6 Plattform och teknik (beslut: webb/PWA)
- **Webb/PWA (Ö1, Ö2):** responsiv webbapp i mobilens webbläsare (iOS Safari, Android Chrome; datorwebbläsare som bonus). PWA-manifest och service worker ger valfri installation på hemskärmen (F21) och offline-cache. Ingen native app, ingen appbutik i första versionen.
- **Uppläsning:** Web Speech API. Saknar webbläsaren stöd döljs "Läs upp" och texten visas.
- **Körläge:** växlar automatiskt vid > 20 km/h när Geolocation ger hastighet; annars manuell körlägesknapp.
- **Backend** behövs för att skydda API-nycklar, cacha källor och göra sammanfattningar – appen bör inte prata direkt med alla källor. Backend är **stateless**: inga användarkonton, ingen inloggning, ingen användardatabas. API-nycklar aldrig i klienten.
- **Geokodning i första versionen:** lokal närmaste-ort-beräkning på öppna data (Lantmäteriet/SCB i Sverige, Lantmäteriverket i Finland för Åland) + batchad platskatalog. Ingen kommersiell geokoder i första versionen.
- **Språk**: svenska (sv-SE), gäller även Åland; all text i UI, källor och felmeddelanden på svenska.

### 7.7 Kostnad
- Mål: **< X kr per aktiv användare och månad** (sätts när källor är valda).
- Caching av geokodning, korta texter och nutids-/nyhetsdata i backend minskar antalet externa anrop.
- Språkmodell används inte i första versionen; utvärderas först i V1 och bara på cachat innehåll.
- Inga annons- eller analyskostnader i första versionen.

### 7.8 Lättvikt och enkelhet
- **Inget konto, ingen inloggning, ingen registrering** i någon fas.
- Från öppnad webbsida till första svar: **högst 2 tryck** (platsåtkomst + "Var är jag?"), ingen påtvingad onboarding eller intressevalsguide.
- Enda behörighet i MVP: plats "när sidan används" (plus nätverk).
- Lokal lagring av all användardata i webbläsaren; inga användarkonton i backend.
- Snabb första inläsning ≤ 2 s på 4G, liten sidstorlek, ingen bakgrundstjänst och låg batteriförbrukning.
- **Webb/PWA först:** ingen native app, ingen appbutik i första versionen; PWA-installation är valfri (F21).

---

## 8. Designprinciper (för senare skiss, men krav nu)

1. **En knapp, ett svar.** Allt annat är sekundärt.
2. **Ärlighet före fyllighet.** "Ingen uppgift" är ett bra svar.
3. **30 sekunder.** Kortet ska gå att förstå innan nästa avfart.
4. **Bilen först.** Stora ytor, hög kontrast, inget pill, inget tangentbord i körläge.
5. **Lugn svenska.** Klarspråk, inga reklamjinglar, inga utropstecken.
6. **Platsen är huvudpersonen.** Appen ska inte skryta om sig själv.
7. **Källor synliga.** Användaren ska kunna lita på och gå vidare.
8. **Fungerar sämre men aldrig inte.** Sämre täckning ger sämre svar, inte trasig app.
9. **Lättviktig.** Inga konton, inga guider, inga onödiga steg. Öppna webbläsaren → tryck.
10. **Tidig webb, anpassad för mobil.** Ser ut som en hemsida från 1996 – men är byggd för tummen, solljuset och bilen.
11. **Webb först.** Ingen appbutik, ingen installation – bara en adress i mobilens webbläsare.

### 8.1 Designspråk: "tidig webb, anpassad för mobil" (beslut)

Webbappen ska se ut som en hemsida från internets barndom (ca 1995–2000) – men bete sig som en modern webbapp anpassad för mobil. Känslan är **tidig webb**: gråa fönsterramar, 3D-gjorda knappar, blå understrukna länkar, Times och Courier, pixelikoner och synliga kanter. Inte modern "flat design".

Retro är **krom och dekoration**. Innehåll, läsbarhet, säkerhet och tillgänglighet är desamma som i övriga krav. Designen får aldrig gå ut över 30-sekunderskravet, körläget eller WCAG 2.1 AA.

**Färg och yta**

| Roll | Värde | Kommentar |
|---|---|---|
| Sidbakgrund | `#C0C0C0` (systemgrå) | Får ha ett diskret mönster, aldrig bakom text |
| Kortets yta | `#FFFFFF` | all text står på vitt |
| Text | `#000000` | |
| Titellist | `#000080` (navy) med vit text | som gamla fönsterhuvuden |
| Länk | `#0000EE`, understruken | besökt länk `#551A8B` |
| Accent | `#FFCC00` (gul), `#CC0000` (röd) | sparsamt, t.ex. "Sparad", "Stängt" |
| Ram/skugga | svart 2 px, ljus kant `#FFFFFF`, mörk kant `#808080` | klassisk bevel |

- Inga mjuka skuggor, inga rundade hörn (radie 0), inga gradienter utöver klassisk bevel.
- Kontrast minst 4.5:1 (WCAG AA). All brödtext står på vitt, aldrig på grått.
- Mörkt läge: "terminalläge" – mörk bakgrund, ljus text, samma hårda kanter, fortfarande AA.

**Typografi**

- **Historia/brödtext:** klassisk antikva (Times/Georgia eller systemets serif) 17–18 pt, radavstånd 1.4.
- **Knappar/etiketter:** systemets sans-serif, halvfet, 15–17 pt.
- **Metadata, datum, källor:** monospace (Courier eller systemets monospace), 13–14 pt.
- All text skalbar med Dynamic Type / Android font scale. Inga fasta höjder.

**Komponenter**

- **Platskortet = ett litet fönster.** Navy titellist med titel och kategori-ikon; vit kropp med 1–2 px svart ram och klassisk 3D-bevel. Inga falska fönsterknappar (minimera/stäng) – de ser tryckbara ut men gör inget.
- **Knappar:** grå med 3D-bevel (ljus över/vänster, mörk under/höger), "intryckt" vid tryck, svart text, minst 44×44 pt träffyta. "Läs upp" är störst och tydligast.
- **Länkar:** blå, understrukna, besökta blir lila. Fokusmarkering: prickad 2 px svart ram – aldrig borttagen.
- **Avdelare:** 1 px linje med ljus/mörk kant (som `<hr>`).
- **Etiketter/status:** monospace-brickor med hakparentes, t.ex. `[Källa: Wikipedia]`, `[Uppdaterad 2024-05]`, `[Från cachen]`, `[AI-sammanfattad]`, `[Nyhet: 2024-08-12]`.
- **Ikoner:** enhetlig pixelkonst, 16/24/32 px, hög kontrast. Inga emoji som UI-ikoner.
- **Bakgrund:** platt grå med valfritt diskret upprepat pixelmönster – aldrig bakom text.
- **Laddning:** klassisk progressbar eller "Laddar…" i monospace; pixel-animation tillåten men stängs av vid "minska rörelse".
- **Felsidor/undantag:** klassiska rutor med tydlig text, t.ex. "Sidan kunde inte laddas – försök igen".

**Mått och mobil**

- En kolumn, vertikal scroll, tumvänlig placering av primärknappen.
- 8 px-grundrutnät, 16 px sidmarginal, minst 44×44 pt träffyta även om den synliga knappen är mindre.
- Ingen hover som enda signal; alla tillstånd syns även vid tryck och med skärmläsare.
- Minsta textstorlek 13 pt för metadata, 17 pt för brödtext.

**Får (sparsamt):** klassisk bevel, grå panel, navy titellist, Times/Courier, blå understrukna länkar, pixelikoner, `[Källa: …]`-etiketter, "Uppdaterad"-stämpel, träffräknare i foten ("Du har sparat 12 platser"), klassiska rutor för tomvyer och fel.

**Får inte:** blinkande text, marquee, autospelande ljud, lågkontrastgrå text, mönster bakom text, falska fönsterknappar, runda hörn, mjuka skuggor, glaseffekter, emoji-ikoner, Comic Sans, eller modern "flat design" med retrodekor.

**Körläge:** behåller designspråket men tar bort dekorationen: platt grå ram, vita paneler, större text (≥ 20 pt), färre etiketter, inga animationer. Retro ska kännas igen även i körläge – men aldrig störa föraren.

**Delningsbild:** ritas som ett litet retro-fönster med titellist, kortets innehåll, källor och appnamn – som ett skärmklipp från en gammal hemsida, läsbart i telefonstorlek.

---

## 9. Ett exempel: en söndag i Sörmland

- **10:14** – Bilen stannar vid en gråstenskyrka utanför Vingåker. Föraren trycker **"Var är jag?"**.
- Kortet visar: *Kyrkan i Vingåker* · *Du är i Vingåker, Södermanlands län* · Historia i tre meningar med årtal · Idag: aktiv församlingskyrka, öppen dagligen 9–18 · Källor: Wikipedia, Riksantikvarieämbetet.
- Föraren trycker **"Läs upp"**. Rösten läser kortet medan hon tittar på tornet.
- **10:40** – Vid en rastplats längs E20 finns inget objekt i katalogen. Kortet blir ett *områdeskort*: *"Du är i Hälleforsnäs, Flens kommun"* + två meningar om bruksorten. Ärligt och användbart.
- **11:05** – Låg täckning vid en sjö. Senast cachade kort för sjön visas med grå märkning "från cachen". Inget kort för platsen finns, men områdesinfo finns lokalt.
- **på kvällen** – Paret öppnar Historik, ser dagens fem platser och delar en bild av runstenskortet med vänner.
- **Åland** – Samma flöde fungerar i Mariehamn och på landsbygden: t.ex. *Kastelholms slott* eller en kyrka, med källor och licenser enligt samma regler. Källor som täcker Åland används (se §6).

---

## 10. Risker

| Risk | Påverkan | Åtgärd |
|---|---|---|
| Otillräcklig innehållstäckning i glesbygd | Kärnfunktionen känns tom | Mät täckningen tidigt mot riktiga uppslag; områdeskort + saknade platser-lista; prioritera källor med bred täckning (RAÄ, naturreservat, orter) |
| Felaktig platsidentifiering | Förtroendet skadas | Kandidatchips, tydlig osäkerhetsmarkering, bara svara när signalen är stark |
| Källor som ändras eller stängs | Tomma rader med tyst bortfall | Backend-proxy, cachning, övervakning, fallback |
| Licens- och villkorsbrott | Juridisk risk | Licensgranskning i fas 0; attribution inbyggt; inga otillåtna skrap |
| AI-sammanfattning hallucinerar | Direkt skadligt | Endast grundad sammanfattning, källänkar, märkning, utvärderingsset |
| Nyhetsraden blir irrelevant eller inaktuell | Förtroendet | Relevansfilter (bara nyheter om platsen), max 12 månader, alltid källa och datum, annars utelämna |
| Batteriförbrukning | Användaren slutar använda den | Ingen bakgrunds-GPS, energimätning i varje release |
| Kostnad per uppslag skenar | Dålig ekonomi | Aggressiv cachning, budget per användare, mätning från dag ett |
| Webbläsarens begränsningar (uppläsning, hastighet, bakgrund) | Körläge/uppläsning fungerar sämre i vissa webbläsare | Fallback och manuell körlägesknapp; testa iOS Safari och Android Chrome tidigt |
| Åländska källor saknas eller är ofullständiga | Luckor i kort och täckning på Åland | Verifiera Åland-källor tidigt; OSM/Wikipedia/Wikidata som bas; åländska källor; minst 5 testpunkter på Åland |
| Webbläsaren rensar lokal lagring | Sparade platser och historik försvinner | Tydlig information + export/import (V1) + diskret hjälp att lägga till på hemskärmen |
| Säkerhet i bilen | Olycksrisk | Körläge, uppläsning, inga interaktioner som kräver blicken |
| Användargenererat innehåll (V2) | Modereringsbörda | Skjuts till senare fas med tydlig policy |
| Kontokrav eller onboarding smyger in | Friktion, färre användare, bryter mot lättviktskravet | Inga konton i någon fas; varje ny funktion prövas mot lättviktskraven i §1 |

---

## 11. Beslut (Ö1–Ö12)

> Fullständig beslutslogg: [`beslutslogg.md`](beslutslogg.md). Beslutade 2026-12-23 av agenten på
> uppdrag av produktägaren. Inget av detta är kvar som öppen fråga inför bygget.
> Verifieringsuppgifter (licenser, Åland-källor, varumärke) blockerar inte granskningen men måste
> lösas före publik lansering.

- **Designspråk: beslut** – "tidig webb, anpassad för mobil" (§8.1).
- **Ö1 – Plattform: webb/PWA.** Responsiv webbapp i mobilens webbläsare (iOS Safari, Android Chrome); PWA-möjlighet, ingen native app.
- **Ö2 – Distribution: ingen appbutik.** Första versionen är webbaserad; App Store/Google Play är inte ett krav.
- **Ö3 – Konton: nej.** Inget konto, ingen inloggning, ingen registrering i någon fas. Allt lokalt; export/import av fil i V1.
- **Ö4 – AI: ingen generativ AI i första versionen.** Utdrag ur Wikipedia/Wikidata och mallar. Om språkmodell används senare: bara grundad sammanfattning/översättning, märkt med länkar.
- **Ö5 – Väder/väglag/trafik: nej.** Fokus är historia + nutid. Senaste nytt och öppettider skjuts till V1 (nyheter först efter juridisk prövning).
- **Ö6 – Monetarisering: ingen i första versionen.** Gratis, inga annonser, ingen analys som standard. Får aldrig kräva konto.
- **Ö7 – Språk: svenska (sv-SE).** Gäller även Åland. Ingen översättning eller engelska i första versionen.
- **Ö8 – Namn: Vägkanten** som arbets- och produktnamn i första versionen. Varumärkeskontroll före publik lansering.
- **Ö9 – Användarbidrag: nej** i första versionen (V2). Ingen moderering i första versionen.
- **Ö10 – Geografi: Sverige + Åland.** Resten av Finland (fastlandet) skjuts fram; Åland kräver finska/åländska basdata, som också kan återanvändas om Finland läggs till senare.
- **Ö11 – Historik: 30 dagar lokalt.** Raderbart, kan stängas av. Webbläsarens lagring kan rensas av användaren (export/import i V1).
- **Ö12 – Mått: enligt §12.** Mätplan inkl. Åland.

**Fler beslut (D13–D23):** PWA-installation är valfri (F21); uppläsning via Web Speech API med fallback; körläge via Geolocation-hastighet + manuell knapp; lokal närmaste-ort-beräkning på öppna data (ingen kommersiell geokoder i första versionen); stateless backend utan konton; batchad platskatalog; nyheter/öppettider/felrapporter i V1; simulerade intervjuer är underlag, inte bevis (D21). Fullständig lista i beslutsloggen.

---

## 12. Mått och definition av klar (MVP)

| Mått | Mål |
|---|---|
| Tid från tryck till kort (4G, median) | ≤ 3 s |
| Andel uppslag som ger ett kort eller områdeskort | ≥ 95 % |
| Andel kort med minst en källa | 100 % |
| Andel kort där en rad är påhittad (stickprov) | 0 % |
| Andel kort med minst en källbelagd nutidsrad | ≥ 90 % |
| Nyhetsrad visas bara med källa och datum (V1, stickprov) | 100 % |
| Andel felrapporter per 1 000 uppslag (mäts i V1 när felrapportering finns) | < 5 första månaden |
| Klippta/avbrutna uppslag | < 5 % |
| Tillgänglighet, grundläggande skärmläsar- och kontrasttest | Godkänt |
| Ingen krasch i 99,5 % av sessionerna | Ja |
| Konton/registreringar som krävs | 0 |
| Tryck från öppnad webbsida till första svar | ≤ 2 (platsåtkomst + "Var är jag?") |
| Testpunkter i täckningstestet | 50, varav minst 5 på Åland |
| Andel uppslag med kort/områdeskort på Åland | ≥ 95 % |

**Definition av klar för MVP:** en användare kan utföra flödet i §4.2 utan hjälp och utan konto eller inloggning, i mobilens webbläsare, i hela Sverige och på Åland, och varje uppslag slutar i ett ärligt svar enligt fallback-trappan.

---

## 13. Nästa steg i kravfasen

1. Granska besluten och underlagen: [`beslutslogg.md`](beslutslogg.md), [`intervjurapport-barnfamiljer.md`](intervjurapport-barnfamiljer.md), [`datakallor.md`](datakallor.md), [`arkitektur.md`](arkitektur.md) och [`skisser.md`](skisser.md).
2. Efter godkänd granskning: påbörja bygget av första versionen (webb/PWA enligt MVP-avgränsningen i §4.2).
3. Stäng verifieringsuppgifterna i beslutsloggen (licenser, Åland-källor, varumärke, webbläsartest) före publik lansering.
4. Mät täckningen för 50 slumpmässiga punkter längs svenska och åländska vägar (varav minst 5 på Åland): hur många ger ett objekt, hur många bara område, hur många inget alls?
5. Genomför riktiga intervjuer med 3–5 barnfamiljer, varav minst en med Åland-koppling, som validering under byggfasen (se [`intervjuguide.md`](intervjuguide.md)).
6. Löpande under bygget: testa mot måtten i §12 och uppdatera krav, källor och arkitektur vid behov.

---

*Detta dokument är ett underlag för granskning. Beslut finns i [`beslutslogg.md`](beslutslogg.md). Inget är byggt.*
