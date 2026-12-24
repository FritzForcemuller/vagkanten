# AGENT.md — Vägkanten (arbetstitel)

> **Status: KRAV OCH BESLUT KLARA FÖR GRANSKNING. Ingen kod finns ännu.**
> Skriv inte kod, starta inget projekt och lägg inte till beroenden förrän användaren har
> godkänt granskningen och uttryckligen säger till. Alla beslut (Ö1–Ö12) finns i
> [`docs/beslutslogg.md`](docs/beslutslogg.md). Fullständigt kravdokument:
> [`docs/requirements.md`](docs/requirements.md). Detta är kortversionen som en agent läser först.

> **Lättvikt är ett hårt krav:** ingen inloggning, inget konto, ingen registrering, ingen
> påtvingad onboarding och ingen appbutik i första versionen. Öppna webbläsaren → tryck
> "Var är jag?". All data ligger lokalt.

---

## 1. Vad vi bygger

**Vägkanten** är en webbapp (PWA) för **bilburna roadtrips i Sverige och på Åland**. När du kör förbi något
du inte kan placera trycker du på **en enda stor knapp: "Var är jag?"**. Appen hämtar din
position, avgör var du är, slår upp vad som är värt att veta och visar ett **platskort**:

- en rad om **var du är** (ort, kommun, region/län eller Åland, väg),
- **2–4 meningar historia** med källa,
- **1–3 rader "Idag"** – platsen i nutid (vad den är och används till i dag, öppet/aktivt)
  och, om det finns, en kort rad med **senaste nytt** – med källa och datum,
- **"Bra att veta"** (parkering, toalett, laddning, hund, tillgänglighet),
- knappar: **Läs upp · Spara · Dela · Hit**.

Det är inte en karta, navigator eller reseguide att läsa i förväg. Det är svaret på frågan
*"vad är det här för ställe?"* i den sekund frågan uppstår, mitt i en bilkörning genom Sverige och på Åland.

**Produktspråk:** svenska (sv-SE). All UI-text, alla källor och felmeddelanden på svenska.

### Lättvikt — hårda krav (icke förhandlingsbart)

- **Ingen inloggning, inget konto, ingen registrering.** Webbappen ska gå att använda direkt i
  mobilens webbläsare – utan installation, konto eller appbutik. Ingen e-post, inget
  telefonnummer, inget lösenord, inga sociala inloggningar.
- **Ingen påtvingad onboarding.** Högst en kort förklarande skärm för platsåtkomst innan
  webbläsarens behörighetsdialog. Inga guider, rundturer eller "välj dina intressen"-steg.
- **Ingen betalvägg, inga annonser.** Första versionen är gratis. Eventuell framtida
  monetarisering får aldrig kräva konto eller inloggning.
- **All data lokalt.** Sparade platser, historik och cache ligger i webbläsarens lokala lagring.
  Ingen kontoserver, ingen synk som kräver konto. Dela/överför hellre via export/import av fil (F19).
- **Få och sena behörigheter.** Plats begärs först när användaren trycker "Var är jag?";
  endast medan sidan används, aldrig i bakgrunden. Inga andra behörigheter i MVP.
- **Litet och snabbt.** Liten första inläsning, snabb start, inga tunga ramverk i onödan,
  ingen bakgrundstjänst, låg batteriförbrukning.
- **Webb först (Ö1/Ö2).** Fungerar i mobilens webbläsare (iOS Safari, Android Chrome).
  PWA-installation på hemskärmen är valfri (F21); ingen native app och ingen appbutik i
  första versionen.
- **Inga konton i backend.** Backend får vara en stateless proxy/cache för API-nycklar och
  datakällor — aldrig en användardatabas.
- **Fungerar utan nät.** Kärnflödet ska ge ett ärligt svar även med dålig täckning.

### De tre svåra sakerna (kärnproblemen)

1. **Vad tittar användaren på?** GPS ger en punkt, inte ett ställe. Appen måste välja en
   rimlig ankare (närmaste ort eller objekt inom synhåll) och vara tydlig med osäkerhet.
2. **Innehållet måste vara sant och aktuellt.** Historia från källor, aldrig påhittad.
   "Nu" från levande API:er. Ingen gissning.
3. **Det ska gå att läsa på 30 sekunder i en bil.** Kort, konkret, uppläsbart, stora knappar,
   ingen skrivning.

### Målgrupper

| Persona | Behov | Får |
|---|---|---|
| Söndagsbilisten (primär) | "Vad är det där?" utan att googla med en hand på ratten | Kort svar, uppläsning, sparat minne |
| Långfärdaren (primär) | Avgöra om det är värt en avstickare | Kort dom, praktiskt (parkering, toa, laddning) |
| Upptäckaren (sekundär) | Fördjupning, spara, dela | "Läs mer", källor, samlingar, delning |
| Den lokala (sekundär) | Visa besökare | Delbara kort, korrigeringar |
| Innehållsansvarig (intern) | Kuratera och rätta | Interna verktyg (fas 2+) |

Geografi: **Sverige och Åland**. Sverige med alla 21 län; Åland är en svenskspråkig, självstyrd
region. Tätort som glesbygd. Vägnät: allmänna och enskilda vägar i båda områdena. Resten av
Finland (fastlandet) är utanför scope i första versionen (Ö10).

---

## 2. Kärnflödet "Var är jag?" — steg för steg

1. **Tryck.** En enda stor knapp, alltid nåbar. Inget formulär, ingen inloggning, ingen sökning.
2. **Position.** Hämta position med hög noggrannhet (väntat ±10–30 m). Saknas den: be om
   tillstånd eller visa "kan inte avgöra var du är just nu".
3. **Ankare.** Bestäm *var* användaren är:
   - närmaste namngivna ort/samhälle, med avstånd och riktning ("4 km sydväst om Vingåker"),
   - kommun och län,
   - väg (vägnummer och riktning om tillgängligt),
   - i tätort: ortens namn som primär ankare.
4. **Kandidater.** Sök tänkbara mål inom radie: **~300 m (inom synhåll)**, utökat **~2 km**
   för särskilt anmärkningsvärda objekt. Rangordna efter:
   - närhet,
   - notabilitet (Wikipediartikel / registrerat fornminne / skyddad natur / känd anläggning),
   - riktning i förhållande till färdriktning (det man kör mot eller precis passerar väger tyngre),
   - kategori: kyrka, slott/herrgård, bruksmiljö, naturreservat, nationalpark,
     runsten/fornminne, utsiktsplats, bad, rastplats, industri/byggnad, konst, evenemang.
5. **Välj mål.**
   - **Ett dominant mål** → visa dess kort direkt.
   - **2–4 rimliga kandidater** → visa mest sannolika kortet + klickbara alternativ under:
     "Är det något av det här du tittar på? · Kyrkan · Rastplatsen · Sjön". Ett tryck byter kort.
   - **Inget träff** → **områdeskort** för närmaste ort/kommun/landskap + vad området är
     känt för, samt ett par nutidsfakta. Var tydlig med att det gäller området, inte ett
     enskilt objekt.
6. **Sätt ihop innehållet** från källor (se §6). Historik från etablerade källor, "nu" från
   levande API:er. Ingen frihängande generering utan källstöd.
7. **Visa platskortet** (se §3).
8. **Logga lokalt** (senast besökta platser) om användaren tillåter.

### Fallback-trappa — måste alltid ge ett svar

| Situation | Vad appen gör |
|---|---|
| Position ok, dominant objekt | Fullt platskort |
| Position ok, flera kandidater | Kort + kandidatchips ("Är det något av detta?") |
| Position ok, inget objekt | Områdeskort (ort, kommun, landskap, kända drag) |
| Position grov (> 200 m) | Områdeskort + "platsen är ungefärlig" |
| Ingen GPS-position | "Kan inte avgöra var du är" + "Försök igen" + länk till Inställningar |
| Ingen täckning | Senast cachade kort för platsen; annars "Ingen täckning – vi visar det vi har sparat" + ev. lokal områdesinfo |
| Okänd plats helt | Ärlig tomvy: "Vi hittar inget om den här platsen ännu" + "Föreslå vad som finns här" (fas 2) |
| Källspråk är inte svenska | Använd svensk källa om sådan finns; annars utelämna raden. Översättning först i V1, märkt som översatt (Ö7) |

Inget uppslag får sluta i en oändlig laddningssnurra.

---

## 3. Platskortet — innehåll och form

```
┌────────────────────────────────────────────┐
│  [Kategori-ikon]  KYRKAN I VINGÅKER        │  titel, max ~40 tecken
│  Du är i Vingåker, Södermanlands län       │  "här är du"-raden
│  På Västra Vägen, 300 m från kyrkan        │
├────────────────────────────────────────────┤
│  HISTORIA                                  │
│  2–4 meningar, konkret, årtal och namn     │
│  Läs mer ›         Källor: Wikipedia, RAÄ  │
├────────────────────────────────────────────┤
│  IDAG                                      │
│  · Aktiv församlingskyrka, öppen 9–18      │
│  · Senaste nytt: renovering klar 2024      │  ← bara om det finns
│  Källor: ..., uppdaterad 2024-05           │
├────────────────────────────────────────────┤
│  BRA ATT VETA                              │
│  Parkering vid kyrkogården · toalett finns │
├────────────────────────────────────────────┤
│  [🔊 Läs upp] [☆ Spara] [↗ Dela] [🧭 Hit]  │
└────────────────────────────────────────────┘
```

**Krav på kortet**

- Titel + "här är du" + historia ska gå att läsa på **under 30 sekunder** (läsas upp < 20 s).
- Historia: **max 4 meningar** i kort läge; "Läs mer" får visa längre text (max ~200 ord).
- "Idag": **högst 3 rader** (minst en nutidsrad, ev. en nyhetsrad), varje rad med källa och
  datum (t.ex. "Wikipedia, uppdaterad 2024-05").
- **Källa visas alltid**, klickbar, för både historia och nuläge.
- Uppgift som inte är känd skrivs som **"Ingen uppgift"** eller utelämnas. **Hitta aldrig på.**
- Maskinsammanfattat innehåll märks diskret: "Sammanfattat ur källorna" + källänkar.
- Ålder på historisk text visas om den kan påverka sakligheten ("Texten uppdaterad 2019").
- Klarar svagt ljus, starkt solljus och mörkerläge.
- Tryckytor minst 44×44 pt, tydlig hierarki, text minst 15 pt, skalbar med systemets textstorlek.

---

## 4. Funktioner och fasindelning

| ID | Funktion | Fas | Prio |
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
| F10 | **Manuell karta** – bläddra och tryck på valfri plats | V1 | Bör |
| F11 | **Senaste nytt** – senaste relevanta nyhet om platsen (om sådan finns), med källa och datum | V1 | Bör |
| F12 | **Öppettider och säsong** | V1 | Bör |
| F13 | **Praktiskt** – parkering, toalett, laddning, hund, tillgänglighet | V1 | Bör |
| F14 | **Reseplanering / "vad finns längs vägen?"** | V2 | Kan |
| F15 | **Samlingar och listor** | V1 | Bör |
| F16 | **Bidra** – rätta fel, lägg till tips och bilder | V2 | Kan |
| F17 | **Evenemang** "händer i dag/nära" | V2 | Kan |
| F18 | **CarPlay / Android Auto** | V2 | Kan |
| F19 | **Export/import av sparade platser** (fil) – ersätter konto och synk | V1 | Bör |
| F20 | **Interna kvalitetsverktyg** (rapporter, luckor, källstatus) | V1 | Bör |
| F21 | **PWA-installation på hemskärmen** (valfri, ingen appbutik) | MVP | Bör |

### MVP — det som byggs först

Enda syfte: bevisa att **ett tryck kan ge ett bra, sant och användbart svar på 30 sekunder,
i en bil, i Sverige och på Åland.**

Ingår: **F1–F9 + F21** (där F2 omfattar både historia och nutid). Allt annat är borta –
inklusive nyheter (F11), öppettider (F12), praktiskt (F13) och manuell karta (F10), som ligger i
V1. Webben är produkten: ingen native app, ingen appbutik.

MVP är klar när en användare kan:
1. öppna webbappen i mobilens webbläsare – utan konto, inloggning eller appbutik – trycka
   "Var är jag?" och få ett kort inom 3 s på 4G,
2. läsa/läsa upp historiken och se minst en källbelagd nutidsrad,
3. spara platsen, dela den och se den igen i historiken,
4. få ett ärligt svar även mitt i skogen, med dålig täckning, eller med nekad platsåtkomst,
5. få samma fungerande kort i både Sverige och på Åland.

### Väg framåt

- **Fas 0 – krav och beslut** (klar för granskning): beslut Ö1–Ö12 i [`docs/beslutslogg.md`](docs/beslutslogg.md), simulerade barnfamiljsintervjuer, datakälls-, arkitektur- och skissunderlag.
- **Fas 1 – MVP (webb/PWA)**: F1–F9 + F21 (historia + nutid). Endast webb – ingen native app, ingen appbutik.
- **Fas 2 – V1**: manuell karta, öppettider/säsong, praktiskt, samlingar, export/import av sparade platser, nyheter (efter juridisk prövning), felrapporter, kvalitetsverktyg.
- **Fas 3 – V2**: längs vägen-planering, bidrag, evenemang, CarPlay/Android Auto. Resten av Finland (fastlandet) kan läggas till i en senare fas.
- **Löpande**: innehållskvalitet, källtäckning, kostnad per uppslag, batteri.

### Utanför scope (uttalat)

Navigation och röststyrning av rutt, bokning av boende/aktiviteter, sociala flöden,
spelifiering/badges, community-chatt, redigering av kartdata, internationella resor utanför
Sverige och Åland.
**Native appar och appbutik är utanför scope i första versionen** – webben är produkten.
**Konto, inloggning, registrering och synk mellan enheter är också utanför scope** — appen ska
vara lättviktig och fungera helt utan konto. Överföring mellan enheter sker i stället med
export/import av fil (F19).
**Väder, väglag och trafik hör inte heller till kortet** — fokus är platsens historia och nutid.
**Resten av Finland (fastlandet)** är utanför scope i första versionen och V1 (Ö10).

---

## 5. Användarberättelser med acceptanskriterier

### Epik A – "Var är jag?" (F1, F3, F4)

**A0. Fungera i webbläsaren (Måste).** Som användare vill jag kunna öppna tjänsten i mobilens
webbläsare utan att installera någon app från en appbutik, så att det är enkelt att börja.
- Fungerar i aktuella versioner av iOS Safari och Android Chrome (datorwebbläsare som bonus).
- Ingen appbutik, inget konto och ingen registrering krävs; första besöket kan gå direkt till
  "Var är jag?" efter platsåtkomst.
- PWA-installation på hemskärmen är valfri (F21) och får aldrig krävas för att använda tjänsten.
- Saknar webbläsaren stöd för en funktion (t.ex. uppläsning) faller den tillbaka enligt krav
  och visar aldrig en tyst knapp.

**A1. Ett tryck, inget mer (Måste).** Som bilförare vill jag kunna trycka på en enda stor knapp
och få ett svar, så att jag inte behöver skriva, söka eller välja i menyer medan jag kör.
- Givet att appen är öppen och platsåtkomst är beviljad: när jag trycker "Var är jag?" visas ett
  laddningstillstånd inom 0,3 s och ett kort inom **3 s** vid god täckning.
- Inga obligatoriska fält, ingen inloggning, ingen vald kategori.
- Knappen är nåbar med ett finger utan att titta och fungerar med handskar (stor träffyta).

**A2. Veta var jag är (Måste).** Som användare vill jag att kortet först och tydligast säger var
jag befinner mig, så att jag får fotfäste.
- Kortet visar närmaste ort, kommun och region (län i Sverige, Åland på Åland); samt avstånd och riktning dit när jag inte är i orten.
- Vägnummer visas om vägdata finns.
- Noggrannhet sämre än 200 m markeras som "ungefärligt".

**A3. Flera saker på samma ställe (Måste).** Som användare som stannat vid en kyrka med en
runsten bredvid vill jag kunna välja vilken av sakerna jag menar, så att jag inte får fel historia.
- 2–4 kandidater inom tröskelvärdet visas som klickbara chips under titeln.
- Ett tryck byter kort utan omladdning; fokus och uppläsning följer med.
- Kandidaterna visas i rimlighetsordning och märkta med kategori. Fler än 4: visa 4 bästa + "Visa fler".

**A4. Inget att visa (Måste).** Som användare mitt i ett skogsområde vill jag ändå få något
meningsfullt, så att appen inte känns trasig.
- Inget objekt hittas → områdeskort med ort, kommun, län, landskap och kort ortsbeskrivning.
- Det står uttryckligen att svaret gäller området, inte ett visst objekt.
- Finns inte heller områdesdata visas en ärlig tomvy med förslag på nästa steg.

**A5. Felaktig position eller fördröjd tid (Bör).** Som användare vill jag inte få fel platskort om
appen använt en gammal position.
- Senaste position äldre än 60 s → "positionen kan vara inaktuell" innan kortet; appen försöker hämta ny.
- En plats som inte matchar tidigare besök visas aldrig som om den vore aktuell.

**A6. Jag vet var jag är men vill veta mer om något annat (Bör, V1).** Som användare vill jag
kunna bläddra på en karta och trycka på en plats jag inte står på.
- Kartan är sökbar och använder samma kortmotor (F10). Fungerar utan platsåtkomst.

**A7. Fungera på Åland (Måste).** Som användare på Åland vill jag få samma platskort som i
Sverige, så att tjänsten inte tar slut vid gränsen.
- Position, ankare och platskort fungerar på Åland; kommun visas och regionen visas som Åland.
- Källor som täcker Åland används och visas med licens och attribution precis som övriga källor.
- Där en källa saknas visas "Ingen uppgift" eller områdeskort – aldrig påhittat innehåll.
- Täckningstestet omfattar minst 5 punkter på Åland.

### Epik B – Platskortet (F2, F11)

**B1. Kort historia med källa (Måste).** Som användare vill jag få en kort och konkret historisk
beskrivning, så att jag förstår varför platsen är intressant.
- **Högst 4 meningar** i kort läge, på svenska, med minst ett konkret årtal eller namn om källan har det.
- Minst en källa visas med namn och klickbar länk.
- Texten är hämtad från angiven källa eller sammanfattad ur angivna källor – aldrig påhittad.
- Saknas historik: "Ingen historik finns tillgänglig" hellre än en gissning.
- "Läs mer" visar längre text (max ~200 ord) och alla källor.

**B2. Platsen i dag – nutid (Måste).** Som användare vill jag veta vad platsen är och hur den
används i dag, så att jag förstår platsen både historiskt och i nutid.
- Kortet visar minst en och högst tre konkreta nutidsrader: vad platsen är i dag (verksamhet,
  användning, näring, befolkning) och om den är öppen/aktiv, med källa och datum.
- Nutidsuppgifterna ska vara källans senast uppdaterade uppgift och visas med datum eller
  tidsstämpel; ingen gissning.
- Finns ingen nutidsinformation: "Ingen nutidsinformation finns tillgänglig" hellre än en gissning.
- **Ingen väder-, väglags- eller trafikinformation visas** – kortet handlar om platsen, inte vädret.

**B2b. Senaste nytt (Bör, V1).** Som användare vill jag veta om det har hänt något särskilt på
platsen nyligen, så att jag får en aktuell bild.
- Om en verifierad nyhet om platsen finns publicerad de senaste 12 månaderna visas en kort rad
  med rubrik, datum och källa (t.ex. lokalnyheter, kommunens nyhetssida).
- Nyhetsraden visas bara om den handlar om platsen; annars utelämnas den helt.
- Nyheter är aldrig obligatoriska: kortet fungerar utan.

**B3. Öppettider och säsong (Bör, V1).** Som användare vill jag inte köra 2 mil i onödan till
ett stängt besöksmål.
- Finns öppettider: "Öppet nu / Stängt nu" med källa och senast uppdaterad.
- Finns säsongsinformation visas den ("Sommaröppet juni–augusti").
- Oklara uppgifter visas som "Ingen uppgift om öppettider".

**B4. Värt en avstickare? (Bör).** Som långfärdare vill jag snabbt förstå om platsen är värd att
svänga in till.
- En enkel, ärlig bedömning baserad på kategori, källans beskrivning och ev. betyg – motiverad,
  inte påhittad. (Designas i V1; MVP får utelämna.)

**B5. Källor och transparens (Måste).** Som användare vill jag kunna se var uppgifterna kommer
ifrån, så att jag kan lita på dem och läsa mer.
- Varje block (historia, nutid, nyhet, öppettider) har egen källhänvisning.
- Sidan "Om innehållet" förklarar hur texter tas fram och vad som är AI-sammanfattat.
- Attribution som licenserna kräver (t.ex. CC BY-SA för Wikipedia/Wikidata) visas där det behövs.

**B6. Fel i innehållet (Bör, V1).** Som användare vill jag kunna säga att något är fel.
- "Rapportera fel" nås via menyn på kortet (inte med ett missklick).
- Rapport skickas med plats, fält och frivillig kommentar; ingen platsdata sparas utöver det som behövs.
- Återkoppling visas ("Tack – vi tittar på det").

### Epik C – Körläge och uppläsning (F5)

**C1. Läs upp kortet (Måste).** Som förare vill jag kunna få kortet uppläst, så att jag kan hålla
ögonen på vägen.
- Tydlig "Läs upp"-knapp läser titel, "här är du", historia och nutid på svenska.
- Uppläsningen kan avbrytas med ett tryck och fortsätter inte automatiskt i bakgrunden.
- Använder webbläsarens inbyggda taluppläsning (Web Speech API) och respekterar enhetens
  ljudinställningar. Saknar webbläsaren stöd döljs "Läs upp" och texten visas – ingen tyst knapp.
- Text som läses upp markeras visuellt.

**C2. Körläge (Måste).** Som förare vill jag att appen beter sig annorlunda när jag kör.
- Hastighet över 20 km/h (via Geolocation när webbläsaren kan läsa hastigheten) eller manuellt
  körläge → större text, färre knappar, ingen karta, tydlig "Läs upp"-knapp.
- Inga popup-fönster eller tangentbord i körläge. Rörelse och animationer minskas.
- Saknas hastighetsdata (t.ex. i vissa webbläsare) finns alltid en manuell körlägesknapp.

**C3. Tillbaka till bilen (Bör).** Senast visade kort visas vid återstart utan nytt tryck
(om det inte är äldre än 24 h, då visas startvyn).

### Epik D – Spara, historik och dela (F6, F8)

**D1. Spara en plats (Måste).** Som användare vill jag spara platser jag gillar.
- "Spara" sparar lokalt med titel, position, besökskort och tidpunkt – utan konto och utan inloggning.
- Listan sorteras senast sparad / alfabetiskt / avstånd. Borttagning tar ett tryck + bekräftelse.

**D2. Historik över besökta platser (Måste).** Som användare vill jag se var jag varit.
- Uppslag de senaste 30 dagarna sparas lokalt i en tidslinje (kan stängas av i inställningar).
- Hela historiken kan raderas med en knapp. Ingen historik lämnar enheten utan samtycke.

**D3. Dela ett kort (Måste).** Som användare vill jag kunna dela platsen med mina vänner.
- "Dela" skapar en bild (kortet renderat som bild med appens namn och källa) och en text med
  titel, område och kort sammanfattning, via systemets delningsmeny.
- Delad bild innehåller källhänvisning enligt licensen.

**D4. Samlingar (Bör, V1).** Skapa/byt namn/ta bort samling; lägga till sparade platser;
dela en samling som bild/text.

### Epik E – Offline och tillförlitlighet (F7)

**E1. Dålig täckning (Måste).** Som användare i glesbygd vill jag att appen inte kraschar eller
ger en tom sida.
- Senast hämtade kort per plats-id cachas lokalt (minst 30 dagar).
- Utan nätverk och med cache: visa cachat kort märkt "Visas från cachen, kan vara inaktuellt –
  senast uppdaterad <datum>".
- Utan cache: förklarande vy med "Försök igen" och senaste kända områdesinfo om den finns.

**E2. Offline-förberedelse (Bör, V1).** Ladda ner ett område (t.ex. kommun eller radie runt rutt)
i förväg, med tydlig storleksangivelse, lagringshantering och automatisk uppdatering när nät finns.

**E3. Raskt svar (Måste).** 90 % av uppslag med god täckning ger kort inom 3 s. Vid långsammare
svar visas först ett lokalt "här är du"-kort (ort) som sedan berikas med historia och nutid.

### Epik F – Integritet och behörigheter (F9)

**F1. Platsåtkomst (Måste).** Förklarande skärm innan systemets behörighetsdialog, med exempel och
besked att platsen inte säljs eller delas. Endast "när appen används"-behörighet i MVP (ingen
bakgrundsplats). Nekad plats: appen fungerar med manuell karta/sökning (V1) eller visar tydlig väg
till inställningarna (MVP).

**F2. Ingen spårning utan samtycke (Måste).** Positionshistorik sparas bara lokalt och bara om
historik är påslagen (standard på, tydligt avstängningsbar). Ingen analys eller kraschrapportering
utan samtycke. Policy och personuppgiftsinformation på svenska, ett klick bort.

**F3. Radera allt (Måste).** "Radera all data" tar bort sparade platser, historik och cache och
visar bekräftelse. Eftersom inga konton finns behövs ingen kontoradering – all data är lokal.

### Epik G – Kvalitet på innehållet (interna, F20)

**G1. Innehållsluckor (Bör).** Varje uppslag utan träff, kandidatval och felrapport loggas
aggregerat och anonymt (efter samtycke); lista över vanligaste saknade platser och kategorier.

**G2. Källor som slutar fungera (Bör).** Övervakning av varje källa med larm och status
"senast lyckade hämtning". Fallback till nästa källa eller utelämnad rad när en källa fallerar.

---

## 6. Innehåll och datakällor

Den mest osäkra delen — ska verifieras i fas 0 (licenser, villkor, kostnad, kvalitet).

### Position och omvärld

| Behov | Möjliga källor | Kommentar |
|---|---|---|
| Position | Plattformens GPS (CoreLocation / FusedLocation) | Ingen tredjepart behövs |
| Omvänd geokodning, ort, kommun, län | Kommersiell geokodning (Mapbox/Google/HERE) eller Lantmäteriet | OSM/Nominatim har strikt användningspolicy – utred |
| Vägnamn/vägnummer | Trafikverket (NVDB), OSM | API-åtkomst och licenskrav utreds |
| Fornminnen och kulturarv | Riksantikvarieämbetet (K-samsök, Fornsök) | Öppna data, bra täckning |
| Natur och skyddade områden | Naturvårdsverket, Länsstyrelserna, OSM | Naturreservat, nationalparker, rastplatser |
| Historia, ortsbeskrivning | Wikipedia (sv och andra språk), Wikidata | CC BY-SA – attribution krävs |
| Kommun- och ortnamn | Lantmäteriet, SCB, Wikimedia | Ortnamnsregistret kan ge historiska namn |
| Åland: gränser, orter, vägnamn | Lantmäteriverket i Finland (NLS) öppna data, Ålands landskapsregering, OSM, Wikidata | Svenska myndighetsregister (Lantmäteriet, SCB, RAÄ, Naturvårdsverket, NVDB) täcker inte Åland – egna källor krävs, verifiera |
| Åland: kulturarv, natur och turism | Ålands landskapsregering/Ålands museum, Natura 2000, OSM, Wikipedia/Wikidata, Visit Åland | Verifiera vilka öppna data och API:er som finns |

**Åland:** de svenska register som nämns ovan (Lantmäteriet, SCB, RAÄ, Naturvårdsverket, NVDB)
gäller Sverige. För Åland krävs finska och åländska källor enligt raderna ovan. Källor som fungerar
i båda områdena är OSM, Wikidata och Wikipedia (sv).

### Nutid, öppettider och senaste nytt

| Behov | Möjliga källor | Kommentar |
|---|---|---|
| Nutidsfakta om platsen | Wikipedia/Wikidata, kommuner, verksamheters sidor | Vad platsen är och används till i dag |
| Öppettider | Verksamheters sidor, Google Places, OSM `opening_hours` | Svårt/fragmenterat; kräver källa och färskhet |
| Senaste nytt | Lokala nyhetskällor i Sverige och på Åland (t.ex. Sveriges Radio P4 lokalt, lokaltidningar, kommunens nyhetssida), nyhets-API | Bara nyheter om platsen, max 12 mån, alltid källa och datum; juridisk prövning krävs (V1) |
| Evenemang | Kommuner, regioner, Visit Sweden m.fl. | Fas 3 |

### Principer för innehållet

1. **Källstöd före flyt.** Hellre kort, torrt och sant än långt, vackert och påhittat.
2. **Ingen påhittad fakta.** Språkmodell får bara sammanfatta eller översätta angivna källor;
   resultatet märks som sammanfattning med länkar.
3. **Färskhet synlig.** Varje dynamisk rad visar källa och tid.
4. **Svenska först.** I första versionen används bara svenska källor; översättning av utländska källor först i V1 och ska då märkas.
5. **Licens efterlevs.** Attribution för CC BY-SA m.fl. visas på kortet och i delningar.
6. **Rättelsebart.** Felrapporter och innehållsverktyg är en del av produkten.
7. **Tillgängligt.** Klarspråk, begripligt även för den som inte är svensk.

### Viktiga osäkerheter

- **Täckning:** sannolikt god för kyrkor, naturreservat, tätorter, större sevärdheter; tunn för
  "vanliga" platser längs småvägar. Mät mot verkliga uppslag i hela landet.
- **Öppettider** är dyrast och skörast — bör inte ingå i MVP om det inte kan göras pålitligt.
- **Kostnad per uppslag** för geokodning och ev. språkmodell måste beräknas tidigt.
- **AI-sammanfattning** får inte bli en felkälla: måste vara grundad i uttryckliga källor, märkas
  och utvärderas.
- **Senaste nytt** är ojämnt och kan bli irrelevant; kräver träffsäker relevansfiltrering,
  12-månadersgräns och tydlig källa – annars utelämnas raden.
- **Åland:** svenska myndighetsregister täcker inte Åland; finska och åländska källor måste
  verifieras och täckningen mätas (minst 5 testpunkter i täckningstestet).

---

## 7. Icke-funktionella krav

**Prestanda**
- Första inläsning till interaktiv sida ≤ 2 s på 4G (mobil, senaste 4–5 åren).
- "Var är jag?" → färdigt kort ≤ 3 s vid 4G (median), ≤ 8 s vid dålig täckning/timeout därefter fallback.
- Lokal "här är du"-rad visas inom 500 ms.
- Första inladdning mål < 1 MB överfört (exkl. ev. lokal ortsdata); inga bilder eller externa fonter i första versionen.

**Batteri och data**
- Körläge med skärm på: < 5 % batteri per timme utöver normal användning.
- Inget kontinuerligt GPS-spår i bakgrunden i MVP.
- Dataanvändning per uppslag mål < 200 kB (exkl. kartbilder i V1).

**Tillförlitlighet**
- Inga krascher vid nätverksfel, nekad plats eller timeout.
- Varje uppslag slutar i fallback-trappan (§2) — aldrig i oändlig laddning.
- Källor har timeout (~2 s per källa) och oberoende felhantering.

**Tillgänglighet**
- WCAG 2.1 AA. Skärmläsare (VoiceOver/TalkBack), systemets textskalning och webbläsarzoom,
  kontrast 4.5:1, fokusordning.
- Körläge: tryckyta minst 44×44 pt, läsbart i starkt solljus.
- Uppläsning fungerar utan att förlita sig på syn.

**Säkerhet och integritet**
- GDPR: personuppgiftsbiträdesavtal, dataminimering, rättelse och radering.
- Platsdata lagras inte utan samtycke; koordinater skickas till tredjepart endast vid behov.
- Inga hemligheter i klienten; API-nycklar via backend/proxy. TLS överallt.

**Lättvikt och enkelhet**
- **Inget konto, ingen inloggning, ingen registrering** i någon fas.
- Från öppnad webbsida till första svar: **högst 2 tryck** (platsåtkomst + "Var är jag?"), ingen
  påtvingad onboarding eller intressevalsguide.
- Enda behörighet i MVP: plats "när sidan används" (plus nätverk). Inga andra.
- Lokal lagring av all användardata i webbläsaren; inga användarkonton i backend.
- Snabb första inläsning ≤ 2 s på 4G, liten sidstorlek, ingen bakgrundstjänst och låg
  batteriförbrukning.
- **Webb/PWA först:** ingen native app, ingen appbutik i första versionen; PWA-installation är valfri (F21).

**Plattform och teknik (beslut: webb/PWA)**
- **Webb/PWA (Ö1, Ö2):** responsiv webbapp som körs i mobilens webbläsare (iOS Safari, Android Chrome; datorwebbläsare som bonus). Installerbar på hemskärmen via PWA-manifest och service worker – men ingen native app och ingen appbutik i första versionen.
- **Uppläsning:** webbläsarens inbyggda taluppläsning (Web Speech API). Saknas stöd döljs "Läs upp" och texten visas.
- **Körläge:** växlar automatiskt vid > 20 km/h när Geolocation ger hastighet; annars manuell körlägesknapp.
- **Backend** behövs för att skydda API-nycklar, cacha källor och sammanfatta — appen bör inte
  prata direkt med alla källor. Backend är **stateless**: inga användarkonton, ingen inloggning,
  ingen användardatabas. API-nycklar aldrig i klienten.
- **Geokodning i första versionen:** lokal närmaste-ort-beräkning på öppna data (Lantmäteriet/SCB i Sverige, Lantmäteriverket i Finland för Åland) + batchad platskatalog. Ingen kommersiell geokoder i första versionen.
- All UI-text på svenska (sv-SE).

**Kostnad**
- Mål: < X kr per aktiv användare och månad (sätts när källor är valda). Cachning i backend minskar
  externa anrop. Språkmodell används inte i första versionen; utvärderas först i V1 och bara på
  cachat innehåll. Inga annons- eller analyskostnader i första versionen.

---

## 8. Designprinciper

1. **En knapp, ett svar.** Allt annat är sekundärt.
2. **Ärlighet före fyllighet.** "Ingen uppgift" är ett bra svar.
3. **30 sekunder.** Kortet ska förstås innan nästa avfart.
4. **Bilen först.** Stora ytor, hög kontrast, inget pill, inget tangentbord i körläge.
5. **Lugn svenska.** Klarspråk, inga reklamjinglar, inga utropstecken.
6. **Platsen är huvudpersonen.** Appen skryter inte om sig själv.
7. **Källor synliga.** Användaren ska kunna lita på och gå vidare.
8. **Fungerar sämre men aldrig inte.** Sämre täckning ger sämre svar, inte trasig app.
9. **Lättviktig.** Inga konton, inga guider, inga onödiga steg. Öppna webbläsaren → tryck.
10. **Tidig webb, anpassad för mobil.** Ser ut som en hemsida från 1996 – men är byggd för tummen, solljuset och bilen.
11. **Webb först.** Ingen appbutik, ingen installation – bara en adress i mobilens webbläsare.

### 8.1 Designspråk: "tidig webb, anpassad för mobil" (beslut)

Webbappen ska se ut som en hemsida från internets barndom (ca 1995–2000) – men bete sig som en
modern webbapp anpassad för mobil. Känslan är **tidig webb**: gråa fönsterramar, 3D-gjorda knappar, blå understrukna
länkar, Times och Courier, pixelikoner och synliga kanter. Inte modern "flat design".

Retro är **krom och dekoration**. Innehåll, läsbarhet, säkerhet och tillgänglighet är desamma
som i övriga krav. Designen får aldrig gå ut över 30-sekunderskravet, körläget eller WCAG 2.1 AA.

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

- **Platskortet = ett litet fönster.** Navy titellist med titel och kategori-ikon; vit kropp med
  1–2 px svart ram och klassisk 3D-bevel. Inga falska fönsterknappar (minimera/stäng) – de ser
  tryckbara ut men gör inget.
- **Knappar:** grå med 3D-bevel (ljus över/vänster, mörk under/höger), "intryckt" vid tryck,
  svart text, minst 44×44 pt träffyta. "Läs upp" är störst och tydligast.
- **Länkar:** blå, understrukna, besökta blir lila. Fokusmarkering: prickad 2 px svart ram –
  aldrig borttagen.
- **Avdelare:** 1 px linje med ljus/mörk kant (som `<hr>`).
- **Etiketter/status:** monospace-brickor med hakparentes, t.ex. `[Källa: Wikipedia]`,
  `[Uppdaterad 2024-05]`, `[Från cachen]`, `[AI-sammanfattad]`, `[Nyhet: 2024-08-12]`.
- **Ikoner:** enhetlig pixelkonst, 16/24/32 px, hög kontrast. Inga emoji som UI-ikoner.
- **Bakgrund:** platt grå med valfritt diskret upprepat pixelmönster – aldrig bakom text.
- **Laddning:** klassisk progressbar eller "Laddar…" i monospace; pixel-animation tillåten men
  stängs av vid "minska rörelse".
- **Felsidor/undantag:** klassiska rutor med tydlig text, t.ex. "Sidan kunde inte laddas – försök igen".

**Mått och mobil**

- En kolumn, vertikal scroll, tumvänlig placering av primärknappen.
- 8 px-grundrutnät, 16 px sidmarginal, minst 44×44 pt träffyta även om den synliga knappen är mindre.
- Ingen hover som enda signal; alla tillstånd syns även vid tryck och med skärmläsare.
- Minsta textstorlek 13 pt för metadata, 17 pt för brödtext.

**Får (sparsamt):** klassisk bevel, grå panel, navy titellist, Times/Courier, blå understrukna
länkar, pixelikoner, `[Källa: …]`-etiketter, "Uppdaterad"-stämpel, träffräknare i foten
("Du har sparat 12 platser"), klassiska rutor för tomvyer och fel.

**Får inte:** blinkande text, marquee, autospelande ljud, lågkontrastgrå text, mönster bakom text,
falska fönsterknappar, runda hörn, mjuka skuggor, glaseffekter, emoji-ikoner, Comic Sans, eller
modern "flat design" med retrodekor.

**Körläge:** behåller designspråket men tar bort dekorationen: platt grå ram, vita paneler, större
text (≥ 20 pt), färre etiketter, inga animationer. Retro ska kännas igen även i körläge – men aldrig
störa föraren.

**Delningsbild:** ritas som ett litet retro-fönster med titellist, kortets innehåll, källor och
appnamn – som ett skärmklipp från en gammal hemsida, läsbart i telefonstorlek.

---

## 9. Exempel: en söndag i Sörmland

- **10:14** – Bilen stannar vid en gråstenskyrka utanför Vingåker. Föraren trycker "Var är jag?".
  Kortet visar *Kyrkan i Vingåker* · *Du är i Vingåker, Södermanlands län* · historia i tre
  meningar med årtal · Idag: aktiv församlingskyrka, öppen dagligen 9–18 · Källor: Wikipedia, Riksantikvarieämbetet.
  Föraren trycker "Läs upp" och rösten läser medan hon tittar på tornet.
- **10:40** – Vid en rastplats längs E20 finns inget objekt i katalogen → områdeskort
  "Du är i Hälleforsnäs, Flens kommun" + två meningar om bruksorten.
- **11:05** – Låg täckning vid en sjö: cachat kort visas med grå märkning "från cachen".
  Saknas kort för platsen visas lokal områdesinfo.
- **På kvällen** – Paret öppnar Historik, ser dagens fem platser och delar en bild av runstenskortet.
- **Åland** – Samma flöde fungerar t.ex. vid Kastelholms slott eller en kyrka, med källor och licenser enligt samma regler.

---

## 10. Risker

| Risk | Påverkan | Åtgärd |
|---|---|---|
| Otillräcklig täckning i glesbygd | Kärnfunktionen känns tom | Mät tidigt mot riktiga uppslag; områdeskort + saknade-platser-lista; prioritera breda källor (RAÄ, naturreservat, orter) |
| Felaktig platsidentifiering | Förtroendet skadas | Kandidatchips, osäkerhetsmarkering, svara bara vid stark signal |
| Källor ändras eller stängs | Tyst bortfall | Backend-proxy, cachning, övervakning, fallback |
| Licens- och villkorsbrott | Juridisk risk | Licensgranskning i fas 0; inbyggd attribution; inga otillåtna skrap |
| AI-sammanfattning hallucinerar | Direkt skadligt | Grundad sammanfattning, källänkar, märkning, utvärderingsset |
| Nyhetsraden blir irrelevant eller inaktuell | Förtroendet | Relevansfilter (bara nyheter om platsen), max 12 månader, alltid källa och datum, annars utelämna |
| Batteriförbrukning | Användaren slutar använda den | Ingen bakgrunds-GPS; energimätning i varje release |
| Kostnad per uppslag skenar | Dålig ekonomi | Aggressiv cachning, budget per användare, mätning från dag ett |
| Webbläsarens begränsningar (uppläsning, hastighet, bakgrund) | Körläge/uppläsning fungerar sämre i vissa webbläsare | Fallback och manuell körlägesknapp; testa iOS Safari och Android Chrome tidigt |
| Åländska källor saknas eller är ofullständiga | Luckor i kort och täckning på Åland | Verifiera Åland-källor tidigt; OSM/Wikipedia/Wikidata som bas; åländska källor; minst 5 testpunkter på Åland |
| Webbläsaren rensar lokal lagring | Sparade platser och historik försvinner | Tydlig information + export/import (V1) + diskret hjälp att lägga till på hemskärmen |
| Säkerhet i bilen | Olycksrisk | Körläge, uppläsning, inga blickkrävande interaktioner |
| Användargenererat innehåll (V2) | Modereringsbörda | Skjuts till senare fas med tydlig policy |
| Kontokrav eller onboarding smyger in | Friktion, färre användare, bryter mot kravet | Inga konton i någon fas; varje ny funktion prövas mot lättviktskraven i §1 |

---

## 11. Beslut (Ö1–Ö12)

> Fullständig beslutslogg: [`docs/beslutslogg.md`](docs/beslutslogg.md). Beslutade 2026-12-23 av
> agenten på uppdrag av produktägaren. Inget av detta är kvar som öppen fråga inför bygget.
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
| Andel uppslag som ger kort eller områdeskort | ≥ 95 % |
| Andel kort med minst en källa | 100 % |
| Andel påhittade rader (stickprov) | 0 % |
| Andel kort med minst en källbelagd nutidsrad | ≥ 90 % |
| Nyhetsrad visas bara med källa och datum (V1, stickprov) | 100 % |
| Felrapporter per 1 000 uppslag (mäts i V1 när felrapportering finns) | < 5 första månaden |
| Avbrutna uppslag | < 5 % |
| Skärmläsar- och kontrasttest | Godkänt |
| Kraschfria sessioner | ≥ 99,5 % |
| Konton/registreringar som krävs | 0 |
| Tryck från öppnad webbsida till första svar | ≤ 2 (platsåtkomst + "Var är jag?") |
| Testpunkter i täckningstestet | 50, varav minst 5 på Åland |
| Andel uppslag med kort/områdeskort på Åland | ≥ 95 % |

**Definition av klar för MVP:** en användare kan utföra flödet i §4 utan hjälp och utan konto eller
inloggning, i mobilens webbläsare, i hela Sverige och på Åland, och varje uppslag slutar i ett
ärligt svar enligt fallback-trappan.

---

## 13. Nästa steg i kravfasen

1. Granska besluten och underlagen: [`docs/beslutslogg.md`](docs/beslutslogg.md), [`docs/intervjurapport-barnfamiljer.md`](docs/intervjurapport-barnfamiljer.md), [`docs/datakallor.md`](docs/datakallor.md), [`docs/arkitektur.md`](docs/arkitektur.md) och [`docs/skisser.md`](docs/skisser.md).
2. Efter godkänd granskning: påbörja bygget av första versionen (webb/PWA enligt MVP-avgränsningen i §4).
3. Stäng verifieringsuppgifterna i beslutsloggen (licenser, Åland-källor, varumärke, webbläsartest) före publik lansering.
4. Mät täckning för 50 slumpmässiga punkter längs svenska och åländska vägar (varav minst 5 på Åland): objekt / bara område / inget.
5. Genomför riktiga intervjuer med 3–5 barnfamiljer, varav minst en med Åland-koppling, som validering under byggfasen (se [`docs/intervjuguide.md`](docs/intervjuguide.md)).
6. Löpande under bygget: testa mot måtten i §12 och uppdatera krav, källor och arkitektur vid behov.

---

## 14. Regler för agenten

- **Ingen kod, inget projekt, inga beroenden** förrän användaren har godkänt granskningen och
  uttryckligen säger till. Krav- och beslutsfasen är klar för granskning.
- Fullständiga krav finns i [`docs/requirements.md`](docs/requirements.md); alla beslut finns i
  [`docs/beslutslogg.md`](docs/beslutslogg.md). Detta dokument är sammanfattningen; vid konflikt
  gäller beslutsloggen och därefter `docs/requirements.md` som underlag för diskussion.
- **Ändra inte omfattningen** (MVP/V1/V2/utanför scope) utan att fråga. Föreslå i stället ändringen.
- **Designspråket är beslutat:** tidig webb, anpassad för mobil (§8.1). Föreslå inte modern
  flat design, och bryt inte mot tillgänglighets- eller körlägeskraven för retroeffekters skull.
- **Lättvikt är icke-förhandlingsbart.** Lägg aldrig till inloggning, konto, registrering,
  e-postinsamling, påtvingad onboarding eller behörigheter utöver plats/nätverk. Föreslå inte
  heller serverlagrad användardata eller kontoserver. Fråga om något hotar lättvikten.
- **Webb först:** föreslå inte native appar eller appbutik i första versionen. Föreslå inte heller
  väder-, väglags- eller trafikdata (beslut Ö5).
- **Geografi:** Sverige och Åland i första versionen; resten av Finland är utanför scope (Ö10).
- När kodning väl börjar:
  - All användartext på svenska (sv-SE), klarspråk, lugnt tonläge.
  - Inga påhittade fakta i någon vy eller text. Okänd uppgift = "Ingen uppgift" eller utelämnad rad.
  - Källa och tidsstämpel ska alltid kunna visas för dynamisk data.
  - Varje uppslag måste sluta i ett svar enligt fallback-trappan (§2).
  - Körlägeskrav, tillgänglighetskrav och platsbehörighet "medan sidan används" är icke-förhandlingsbara.
  - Plattform och AI-nivå är beslutade (webb/PWA, ingen generativ AI i första versionen). Följ
    beslutsloggen och `docs/datakallor.md`; stäm av nya leverantörsåtaganden innan du väljer.
- Vid osäkerhet: ställ en fråga hellre än att anta något som påverkar innehåll, integritet eller säkerhet.

---

*Beslut och underlag är klara för granskning (2026-12-23). Beslut finns i [`docs/beslutslogg.md`](docs/beslutslogg.md). Inget är byggt.*
