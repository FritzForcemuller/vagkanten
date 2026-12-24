# Beslutslogg – Vägkanten

> **Beslut fattade 2026-12-23** av agenten på uppdrag av produktägaren, som delegerat
> besluten (Ö1–Ö12). Besluten bygger på kravdokumentet, den simulerade intervjurapporten och
> datakälls-/arkitekturunderlagen. De kan omprövas om verkliga intervjuer eller juridisk
> prövning ger nytt underlag.
>
> **Status: redo för granskning.** Ingen kod är skriven. Bygget av första versionen börjar
> först när granskningen är godkänd.

## 1. Sammanfattning

| Nr | Fråga | Beslut |
|---|---|---|
| Ö1 | Plattform först? | **Webb/PWA** – responsiv webbapp i mobilens webbläsare |
| Ö2 | Appbutik eller webb? | **Ingen appbutik** i första versionen; distribution via webbadress |
| Ö3 | Konto eller lokalt? | **Inget konto, ingen inloggning, ingen registrering** |
| Ö4 | Hur mycket AI? | **Ingen generativ AI i första versionen** – utdrag ur källor + mallar |
| Ö5 | Väder/väglag/trafik? | **Nej.** "Senaste nytt" och öppettider skjuts till V1 |
| Ö6 | Monetarisering? | **Ingen** i första versionen – gratis, inga annonser, ingen analys som standard |
| Ö7 | Språk? | **Endast svenska (sv-SE)** – gäller även Åland |
| Ö8 | Namn? | **Vägkanten** som arbets- och produktnamn i första versionen |
| Ö9 | Användarbidrag? | **Nej** i första versionen (V2) |
| Ö10 | Geografi? | **Sverige + Åland** i första versionen; resten av Finland skjuts fram |
| Ö11 | Historiklagring? | **30 dagar lokalt** i webbläsaren, raderbart och avstängningsbart |
| Ö12 | Vad är ett "bra" svar? | **Måtten i §12** i kravdokumentet, inkl. Åland |

## 2. Detaljerade beslut

### Ö1 – Plattform: webb/PWA

**Beslut:** Den första versionen är en responsiv **webbapp** som fungerar i mobilens
webbläsare (iOS Safari och Android Chrome; datorwebbläsare som bonus). Den byggs som en
**PWA** med manifest och service worker så att den kan läggas till på hemskärmen och cacha
kort offline – men det är valfritt för användaren och inget krav.

**Varför:** Produktägaren vill att det ska fungera i webbläsaren, helst utan app. Det ger
snabbaste vägen till bevis, ingen appbutiksfriktion, lägst underhåll och bäst lättvikt.

**Konsekvenser**

- Uppläsning sker med **Web Speech API**. Saknar webbläsaren stöd döljs "Läs upp" och
  texten visas – ingen tyst knapp.
- Körläge växlar vid hastighet över 20 km/h när webbläsaren kan läsa positionens hastighet
  (**Geolocation**). Saknas hastigheten finns en manuell körlägesknapp.
- Ingen bakgrundsplats, inga pushnotiser, ingen bakgrundstjänst.
- Användarens sparade platser och historik ligger i webbläsarens lokala lagring och kan
  rensas av webbläsaren. Export/import av fil (V1) och en diskret tipsrad om att lägga
  till på hemskärmen mildrar detta.
- Test sker i iOS Safari och Android Chrome tidigt i byggfasen.

**Förkastat:** native iOS+Android, delat ramverk och App Store/Google Play i första versionen.

### Ö2 – Distribution: ingen appbutik

**Beslut:** Ingen appbutik i första versionen. Appen nås via en vanlig webbadress. Native
appar och butiksnärvaro är utanför scope till efter V1 och omprövas då utifrån verklig
användning.

### Ö3 – Konton: nej (tidigare beslutat)

**Beslut:** Inget konto, ingen inloggning, ingen registrering, ingen e-post, inget
telefonnummer, inga sociala inloggningar. All data ligger lokalt i webbläsaren.
Export/import av fil (F19) finns i V1 i stället för synk.

### Ö4 – AI: ingen generativ AI i första versionen

**Beslut:** Historik och nutid hämtas som **utdrag** ur Wikipedia/Wikidata och kompletteras med
**mallar** (t.ex. "Naturreservat sedan 1998"). Inga språkmodeller används i första versionen.

Om språkmodell används senare (V1 eller senare) gäller: bara sammanfattning eller översättning
av uttryckliga källutdrag, låg kreativitet, faktakontroll mot källan, märkning
"Sammanfattat ur källorna" och alltid länkar till originalen. Juridisk prövning av CC BY-SA
och utgivarrätt krävs innan.

**Varför:** snabbare, billigare, trognare källan och lägre risk för påhittade fakta.

### Ö5 – Väder, väglag, trafik, nyheter och öppettider

**Beslut:** Ingen väder-, väglags- eller trafikdata i kortet. Fokus är platsen ur ett
historiskt och nutida perspektiv.

- **Nutid i första versionen:** vad platsen är och används till i dag, samt öppet/aktivt där
  det finns källbelagt (t.ex. från Wikidata, Wikipedia, Naturvårdsverket).
- **Senaste nytt:** V1. Visas bara med verifierad källa och datum, max 12 månader gammalt,
  och först efter juridisk prövning (utgivarrätt/public service-villkor). Annars utelämnas raden.
- **Öppettider:** strukturerad öppettidsdata (F12) är V1 eller senare, beroende på om en
  pålitlig källa finns. En nutidsrad får nämna att en plats är öppen eller aktiv om källan
  uttryckligen säger det – det är en nutidsfakta, inte strukturerad öppettidsdata.

### Ö6 – Monetarisering: ingen i första versionen

**Beslut:** Gratis, inga annonser, inga prenumerationer, inga analys- eller annons-SDK:er som
standard. Inga intäkter i första versionen. Eventuell framtida modell får aldrig kräva konto
eller inloggning.

### Ö7 – Språk: svenska

**Beslut:** All text, alla felmeddelanden och alla källor som visas är på svenska (sv-SE).
Gäller även Åland, som är svenskspråkigt. Ingen översättning och ingen engelsk UI i första
versionen; källor på andra språk utelämnas hellre än maskinöversätts.

### Ö8 – Namn: Vägkanten

**Beslut:** **Vägkanten** används som arbetsnamn och produktnamn i första versionen.
Varumärkes- och domänkontroll görs före publik lansering.

### Ö9 – Användarbidrag: nej i första versionen

**Beslut:** Ingen användargenererad text, inga bilder och ingen moderering i första versionen.
Användarbidrag (F16) skjuts till V2. Anonym felrapportering (F20/B6) ligger i V1.

### Ö10 – Geografi: Sverige + Åland

**Beslut:** Den första versionen täcker **Sverige och Åland**. Resten av Finland (fastlandet)
skjuts fram till en senare fas.

**Vad det innebär**

- Samma funktion, samma kort och samma design i båda områdena.
- I Sverige visas **län**; på Åland visas **Åland (landskap)** och **kommun**.
- Svenska myndighetsregister som Lantmäteriet, SCB, Riksantikvarieämbetet, Naturvårdsverket
  och Trafikverkets NVDB täcker **inte** Åland. För Åland behövs finska och åländska källor:
  Lantmäteriverket i Finland (NLS) för gränser och ortnamn, Ålands landskapsregering för
  bl.a. kulturarv, natur och vägar, samt OSM, Wikidata och Wikipedia (sv). Detta måste
  verifieras före publik lansering (se [`datakallor.md`](datakallor.md)).
- **Resten av Finland:** påverkar inte arkitekturen i första versionen. När Finland läggs till
  behövs finska källor och finskspråkigt innehåll; den finska basdata som ändå tas in för
  Åland kan då återanvändas. Skjuts därför fram.

### Ö11 – Historik: 30 dagar lokalt

**Beslut:** Historik över besökta platser sparas i webbläsaren i 30 dagar. Den kan stängas av
i inställningar och raderas med ett tryck ("Radera all data"). Om webbläsaren rensar lagringen
försvinner historiken – det informeras om i klartext.

### Ö12 – Mått och definition av klar

**Beslut:** Måtten i [`requirements.md`](requirements.md) §12 och `AGENT.md` §12 gäller,
inklusive tid till kort, andel kort med källa, andel nutidsrader, felrapporter och Åland.

## 3. Övriga beslut som hör till första versionen

| # | Beslut |
|---|---|
| D13 | **PWA-installation är valfri** (F21): appen fungerar i webbläsaren utan installation. En diskret ledtråd om "Lägg till på hemskärmen" får visas, men aldrig som påtvingad onboarding. |
| D14 | **TTS:** Web Speech API med svensk röst; fallback är att dölja "Läs upp" och visa texten. |
| D15 | **Körläge:** växlar automatiskt vid > 20 km/h när Geolocation ger hastighet; annars manuell knapp. Inga popup-fönster eller tangentbord i körläge. |
| D16 | **Geokodning i första versionen:** lokal närmaste-ort-beräkning på öppna data (Lantmäteriet/SCB för Sverige, Lantmäteriverket i Finland för Åland), kompletterad med en batchad platskatalog. Ingen kommersiell geokoder i första versionen; utvärderas i V1. |
| D17 | **Backend:** stateless API-proxy/cache/katalog som skyddar API-nycklar. Ingen användardatabas, inga konton, ingen användarloggning. Drift inom EU/EES. Hosting- och databasval är implementationdetaljer i byggfasen. |
| D18 | **Platskatalog:** batch-import från OSM, Wikidata, RAÄ, Naturvårdsverket, Lantmäteriet/SCB samt för Åland NLS/Ålands landskapsregering (verifieras). Inga liveanrop till fem källor per tryck. |
| D19 | **Nyheter och öppettider:** V1, inte i första versionen. |
| D20 | **Felrapportering:** enkel anonym, opt-in rapport i V1; inte i första versionen. |
| D21 | **Simulerade intervjuer** (se [`intervjurapport-barnfamiljer.md`](intervjurapport-barnfamiljer.md)) är underlag för besluten, inte bevis. Riktiga intervjuer med 3–5 barnfamiljer, varav minst en med Åland-koppling, rekommenderas som validering under byggfasen men blockerar inte byggstart. |
| D22 | **Webbläsarstöd:** aktuella versioner av iOS Safari och Android Chrome; datorwebbläsare som bonus. Funktioner som inte stöds i en webbläsare faller tillbaka enligt krav (t.ex. dölj "Läs upp"). |
| D23 | **Arkitektur:** följer [`arkitektur.md`](arkitektur.md) med de beslut som står här. Öppna implementationdetaljer (ramverk, databas, hosting) avgörs i byggfasen inom ramarna. |

## 4. Verifieringsuppgifter (blockerar inte granskningen, men måste lösas före publik lansering)

- [ ] Licenser och villkor för Lantmäteriet, SCB, RAÄ, Naturvårdsverket, Trafikverket NVDB.
- [ ] Källor för Åland: Lantmäteriverket i Finland (NLS), Ålands landskapsregering, kulturarv,
      natur, vägnät, nyheter – vilka öppna data/API:er finns och får vi använda dem?
- [ ] Wikipedia/Wikidata: attribution och eventuell dela-lika för utdrag; juridisk bedömning.
- [ ] OSM: ODbL-krav, attribut i kort och delad bild; egen Nominatim/Overpass eller leverantör.
- [ ] Nyheter (V1): utgivarrätt och eventuella avtal.
- [ ] Varumärket "Vägkanten" och domän.
- [ ] Test av TTS, Geolocation-hastighet och PWA-installation i iOS Safari och Android Chrome.
- [ ] GDPR: personuppgiftsbiträdesavtal med leverantörer, drift inom EU/EES.

## 5. Nästa steg efter godkänd granskning

1. **Bygg första versionen (webb/PWA)** enligt MVP-avgränsningen i §4 i kravdokumentet:
   F1–F9 + F21 (historia + nutid).
2. **Testa löpande** mot måtten i §12, inkl. testpunkter på Åland (minst 5 av 50).
3. **Parallellt:** stäng verifieringsuppgifterna i §4 ovan.
4. **Validering:** riktiga intervjuer med barnfamiljer (inkl. Åland) under byggfasen.
5. **Därefter:** V1 (nyheter, öppettider, praktiskt, manuell karta, samlingar, export/import).

---

*Besluten är fattade av agenten på uppdrag av produktägaren och är öppna för granskning och
ändring till dess att granskningen är godkänd.*
