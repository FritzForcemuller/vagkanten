# Publicera Vägkanten

Appen är en **Node-server + statiska filer** (webbapp/PWA). Den har inga
produktionsberoenden (allt i `package.json` är utvecklingsverktyg för test) och
ingen databas. Det som behövs är en värd som kan köra en vanlig Node-process
och nås över HTTPS.

> **Kort svar på GitHub-frågan:** GitHub Pages kan bara visa statiska filer och
> kan därför **inte** köra vår Node-server (`/api/lookup` m.m.). GitHub själv
> erbjuder ingen gratis drift av godtyckliga servrar (utom Codespaces, som är
> för utveckling/demo). Det enklaste är att lägga koden på GitHub och koppla
> repot till en gratis Node-värd, till exempel **Render**. Då får du HTTPS,
> automatisk deploy vid push och en adress av typen `https://<namn>.onrender.com`.

## 1. Lägg koden på GitHub – privat repo

**Ja, du kan ha koden i ett privat GitHub-repo.** GitHub Free tillåter obegränsat
antal privata repon (vissa funktioner som Actions-minuter och sidor är begränsade).
GitHub Pages på privat repo kräver betalplan, men det behövs inte här – appen
körs på Render i stället.

Skapa ett tomt repo på github.com (välj **Private**; lägg inte till README,
.gitignore eller licens eftersom filerna redan finns lokalt). Kör sedan:

```bash
# I projektroten
git add .
git commit -m "Vägkanten 0.1"
git branch -M main
git remote add origin https://github.com/<ditt-konto>/<repo>.git
git push -u origin main
```

Om Git inte har namn/e-post konfigurerat:

```bash
git config user.name "Ditt Namn"
git config user.email "du@example.com"
```

**Autentisering mot GitHub:** Använd SSH-nyckel
(`git@github.com:<ditt-konto>/<repo>.git`) eller en personlig åtkomsttoken (PAT)
som lösenord när du pushar över HTTPS. GitHub CLI (`gh`) är smidigt men ingår
inte här; installera i så fall med `brew install gh` och kör
`gh auth login`.

`node_modules` och `.env` ignoreras av `.gitignore` och ska inte committas.
`package-lock.json` ska däremot med. Inga API-nycklar eller hemligheter finns i
koden – allt som behövs är offentliga datakällor.

**Kontrollera:** öppna repot på GitHub – det ska stå **Private** bredvid namnet.

**Koppla Render till det privata repot:** När du skapar Web Service på Render får
du installera Renders GitHub-app och ge den åtkomst till just detta repo.
Automatisk deploy vid push fungerar även för privata repon. Om du senare vill
göra repot publikt: GitHub → Settings → General → Change visibility (tänk på att
hela historiken blir publik; inga hemligheter finns där i nuläget).

## 2. Render – gratis webbtjänst (rekommenderas)

### Enklast: Blueprint (repot har redan `render.yaml`)

1. Logga in på [render.com](https://render.com) och välj **New → Blueprint**.
2. Välj ditt GitHub-repo (godkänn Renders GitHub-app och ge den åtkomst till
   det privata repot om den frågar).
3. Render läser `render.yaml` och föreslår tjänsten **vagkanten** på
   gratisnivån i Frankfurt med Node 22, health check `/api/health`,
   `HOST=0.0.0.0`, automatisk deploy vid push och en **VAGKANTEN_USER_AGENT**
   som du fyller i när Render frågar (den sparas inte i repot).
4. Klicka **Apply/Deploy** och vänta på första deployen.

### Eller: manuell Web Service

1. Logga in på [render.com](https://render.com) och välj **New → Web Service**.
2. Koppla ditt GitHub-konto och välj repot.
3. Använd inställningarna:
   - **Runtime:** Node
   - **Build Command:** `npm ci --omit=dev`
   - **Start Command:** `npm start`
   - **Plan:** Free (gratisnivån kan sova vid inaktivitet; kontrollera aktuella villkor)
   - **Health check path:** `/api/health`
4. Lägg in följande **miljövariabler** under *Environment*:

   | Variabel | Värde | Kommentar |
   |---|---|---|
   | `HOST` | `0.0.0.0` | **Måste** sättas – annars lyssnar servern bara på localhost och tjänsten når inte fram |
   | `VAGKANTEN_USER_AGENT` | `Vagkanten/0.1 (https://<din-sida>; kontakt: <din-e-post>)` | Krävs för att Wikimedia och OSM Nominatim ska se dina anrop som identifierbara. Byt ut mot riktig kontaktväg. |
   | `NODE_VERSION` | `22` | Valfritt; `engines` i `package.json` kräver Node ≥ 22 |
   | `VAGKANTEN_TIMEOUT_MS` | `7500` | Valfritt, standard är 7500 ms |

   `PORT` sätts av Render och behöver inte anges.
5. Klicka **Create Web Service**. Första bygget tar några sekunder (ingen
   kompilering behövs, `npm ci --omit=dev` installerar bara tomma utvecklings-
   beroenden och hoppar över dem).
6. Din app ligger nu på `https://<tjänstenamn>.onrender.com` med HTTPS.
   Platsdelning i webbläsaren fungerar på HTTPS och på `localhost`.
7. Framtida ändringar: `git push` räcker – Render deployar automatiskt.

**Bra att veta om gratisnivån:** Tjänsten kan somna efter inaktivitet och första
anropet kan då ta 30–60 sekunder (kallstart). Kortcache och källor ligger i minnet
och försvinner vid omstart – det är avsiktligt (ingen användardatabas). Betrakta
gratisnivån som demo/test; kontrollera villkoren hos leverantören innan skarp
drift.

## 3. Andra vägar

- **Tillfällig demo från din dator:** kör `npm start` lokalt och dela porten med
  en HTTPS-tunnel, t.ex. `cloudflared tunnel --url http://localhost:3000` eller
  `ngrok http 3000`. Bra för att visa någon – inte en permanent publicering.
- **GitHub Codespaces:** starta en Codespace för repot, kör `npm start` och
  vidarebefordra port 3000 offentligt. Bra för utveckling/demo, inte hosting.
- **Fly.io, Koyeb, Railway m.fl.:** fungerar också för en vanlig Node-process
  (sätt `HOST=0.0.0.0`, `VAGKANTEN_USER_AGENT` och låt plattformen sätta `PORT`).
  Deras gratisnivåer/krediter ändras över tid – kontrollera aktuella villkor.
- **Vercel/Netlify/Cloudflare Pages + Functions (gratisnivåer finns):** kräver
  att vår Node-server byggs om till serverfunktioner (eller att klienten pratar
  direkt med Wikipedia/Wikidata/Nominatim). Det är inte drop-in, och vår
  servercache/artighetskö fungerar sämre i serverless-miljö. Rekommenderas inte
  som första publicering.
- **GitHub Pages:** bara statiska filer. Sidan skulle laddas, men alla
  `/api/*`-anrop saknar server. Kräver antingen en separat API-server (t.ex.
  Render) eller en omskrivning till klientanrop – inte rekommenderat i det här
  läget.
- **GitHub Student Developer Pack:** om du är student ger det krediter/villkor
  hos partnerföretag, men det behövs inte för Render-vägen ovan.

## 4. Innan du publicerar publikt

- [ ] Sätt en riktig `VAGKANTEN_USER_AGENT` med kontaktväg.
- [ ] Kontrollera att du får använda källorna enligt deras licenser och villkor
      (Wikipedia CC BY-SA 4.0, Wikidata CC0, OpenStreetMap ODbL 1.0 och
      Nominatims användarvillkor – max ca 1 anrop/sek, ingen tung last, caching).
      Attribution visas redan på korten och i delningsbilden.
- [ ] Kontrollera varumärket/namnet "Vägkanten" och eventuell domän.
- [ ] Lägg gärna upp en publik integritetssida (webbadress) – appens
      "Om innehållet" beskriver redan databehandlingen.
- [ ] Testa på riktig mobil över HTTPS (platsdelning fungerar inte över vanlig
      HTTP på annan värd än localhost).
- [ ] Räkna med att Wikimedia ibland kan svara långsamt eller strypa anrop vid
      hög belastning; appen faller då tillbaka på områdeskort eller cachade kort.

## 5. Felsökning

| Symptom | Trolig orsak |
|---|---|
| Tjänsten svarar inte / health check misslyckas | `HOST=0.0.0.0` saknas, eller fel `PORT` (ska vara plattformens, inte hårdkodad) |
| 502 eller långsam första förfrågan | Gratisnivån har somnat och kallstartar |
| Alla kort blir områdeskort eller "Kunde inte hämta" | Källorna nås inte (nätverk/rate limit) – kontrollera loggen och `VAGKANTEN_USER_AGENT`; försök igen |
| Platsdelning fungerar inte i mobilen | Sidan körs över HTTP i stället för HTTPS (eller localStorage rensat) |
| Gammal version visas efter deploy | Service workern cachar app-skalet; ladda om sidan eller höj `CACHE_NAME` i `public/sw.js` vid större utsläpp |

---

*Detta är en publiceringsguide för första versionen. Inga hemligheter eller
API-nycklar krävs i dagsläget.*
