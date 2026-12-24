# Vägkanten (arbetstitel)

Reseapp för **bilburna roadtrips i Sverige och på Åland**. Mitt i en bilkörning trycker du på
**"Var är jag?"** och får ett kort **platskort**: var du är, kort historia med källa och platsen i
dag (nutid, samt senaste nytt om det finns).

**Status: krav- och beslutsfas klar för granskning (2026-12-23).** Inget är byggt. Bygget av den
första versionen börjar först när granskningen är godkänd.

## Dokument

| Fil | Innehåll |
|---|---|
| [`AGENT.md`](AGENT.md) | Kortversion av kraven och besluten, skriven för kodagenter. Börja här. |
| [`docs/requirements.md`](docs/requirements.md) | Fullständiga krav: flöde, platskort, funktioner F1–F21, användarberättelser, datakällor, design, icke-funktionella krav, risker och beslut. |
| [`docs/beslutslogg.md`](docs/beslutslogg.md) | Alla beslut (Ö1–Ö12 + D13–D23), motiveringar och verifieringsuppgifter. |
| [`docs/intervjurapport-barnfamiljer.md`](docs/intervjurapport-barnfamiljer.md) | **Simulerade** intervjuer med sex fiktiva barnfamiljer – underlag, inte bevis. |
| [`docs/intervjuguide.md`](docs/intervjuguide.md) | Guide för riktiga målgruppsintervjuer: hypoteser, rekrytering, frågor, etik, analys. |
| [`docs/datakallor.md`](docs/datakallor.md) | Datakälls- och licensinventering: källor per behov, Åland, attribution, juridisk checklista, kostnader. |
| [`docs/arkitektur.md`](docs/arkitektur.md) | Arkitekturunderlag: webb/PWA-först, stateless backend, datakontrakt, uppslagspipeline, cache, integritet. |
| [`docs/skisser.md`](docs/skisser.md) | Textskisser av flödet och skärmarna i designspråket tidig webb. |
| [`docs/deploy.md`](docs/deploy.md) | Så publicerar du appen (GitHub + Render m.m.), miljövariabler och checklista före publik lansering. |

## Beslutade vägval

- **Webb/PWA först (Ö1, Ö2).** Responsiv webbapp i mobilens webbläsare (iOS Safari, Android
  Chrome). PWA-installation på hemskärmen är valfri. Ingen native app, ingen appbutik i första
  versionen.
- **Lättvikt (Ö3).** Ingen inloggning, inget konto, ingen registrering, ingen påtvingad
  onboarding. All data (sparade platser, historik, cache) ligger lokalt i webbläsaren.
  Export/import av fil i V1.
- **Historia + nutid (Ö5).** Kortet handlar om platsen ur ett historiskt och nutidsperspektiv.
  Ingen väder-, väglags- eller trafikdata. Senaste nytt och öppettider skjuts till V1.
- **Ingen generativ AI i första versionen (Ö4).** Utdrag ur Wikipedia/Wikidata och mallar, alltid
  med källa och datum.
- **Sverige + Åland (Ö10).** Samma funktion i båda områdena. Resten av Finland (fastlandet)
  skjuts fram.
- **Svenska (Ö7), gratis utan annonser (Ö6), Vägkanten som namn (Ö8), inga användarbidrag
  (Ö9), 30 dagars lokal historik (Ö11), mått enligt §12 (Ö12).**
- **Designspråk:** "tidig webb, anpassad för mobil" – gråa fönsterramar, 3D-knappar, blå
  understrukna länkar, Times och Courier, pixelikoner, men med stora tryckytor, hög kontrast,
  körläge och WCAG AA.

## Nästa steg

1. **Granska** beslutsloggen, kravdokumentet och underlagen.
2. Efter godkänd granskning: **bygg första versionen** (webb/PWA, F1–F9 + F21 – historia och nutid; nyheter, öppettider, praktiskt och karta ligger i V1).
3. Stäng verifieringsuppgifterna (licenser, Åland-källor, varumärke, webbläsartest) före publik
   lansering.
4. Mät täckningen i 50 punkter (minst 5 på Åland) och gör riktiga intervjuer med 3–5
   barnfamiljer som validering.

*Simulerade deltagare, citat och siffror i intervjurapporten är fiktiva.*

## Köra och publicera

```bash
npm install          # utvecklingsverktyg (test/browser)
npm start            # live-server på http://127.0.0.1:3000
npm test             # enhetstester
npm run test:e2e     # E2E-tester i Brave/Chromium
npm run smoke        # live-smoke mot Wikipedia, Wikidata och OSM
```

Vill du köra med syntetiska demokällor i stället för nätverk:
`VAGKANTEN_SOURCES=demo npm start`.

Publicerad på Render: **https://vagkanten-51c7.onrender.com** (gratisnivå, Frankfurt,
automatisk deploy vid push till `main`).

Publicering: se [`docs/deploy.md`](docs/deploy.md). Kort version: GitHub Pages
klarar bara statiska filer och kan inte köra vår Node-server. Lägg koden på
GitHub och koppla repot till t.ex. Render (gratisnivå) med `HOST=0.0.0.0`,
`VAGKANTEN_USER_AGENT` och startkommandot `npm start`. Du får HTTPS och
automatisk deploy vid push.
