# Flödes- och gränssnittsskisser (tidig version)

> Textskisser, inte färdig design. Designspråket är "tidig webb, anpassad för mobil"
> (se [`requirements.md`](requirements.md) §8.1). Plattform: webb/PWA i mobilens webbläsare
> (Ö1/Ö2). Flödet är detsamma i Sverige och på Åland. Allt är förslag att prova i intervjuer
> och pappersprototyper. **Ingen kod.**

## 0. Startskärmen

```
┌──────────────────────────────────────────────┐
│ ▓▓ Vägkanten ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │  ← navy titellist, vit text
├──────────────────────────────────────────────┤
│                                              │
│   [pixel-ikon: vägskylt]                     │
│                                              │
│            V Ä G K A N T E N                 │
│                                              │
│   ┌──────────────────────────────────────┐   │
│   │                                      │   │
│   │           VAR ÄR JAG?                │   │  ← störst, 3D-bevel,
│   │                                      │   │    min 44×44 pt, helst större
│   └──────────────────────────────────────┘   │
│                                              │
│   Inga konton · ingen inloggning            │
│   Senast: Kyrkan i Vingåker  ›               │
├──────────────────────────────────────────────┤
│ [Sparade] [Historik] [Inställningar]         │  ← understrukna länkar
└──────────────────────────────────────────────┘
```

- Startskärmen visar senast visade kort (om < 24 h) som en textrad.
- Inget konto, ingen registrering, ingen guide, ingen appbutik. Fungerar i mobilens webbläsare
  (PWA); "Lägg till på hemskärmen" är ett valfritt tips, aldrig en grind.

## 1. Platsåtkomst (bara en gång)

```
┌──────────────────────────────────────────────┐
│ ▓▓ Plats                             [X]     │
├──────────────────────────────────────────────┤
│  Vi behöver din plats för att kunna svara    │
│  på "Var är jag?".                           │
│                                              │
│  • Platsen används bara när appen är öppen   │
│  • Vi säljer eller delar inte din plats      │
│  • Ingen historik skickas iväg               │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │           TILLÅT PLATS                 │  │
│  └────────────────────────────────────────┘  │
│      Inte nu – visa område ändå  ›            │
└──────────────────────────────────────────────┘
```

## 2. Laddning

```
┌──────────────────────────────────────────────┐
│ ▓▓ Vägkanten                         […]    │
├──────────────────────────────────────────────┤
│                                              │
│   Söker efter platsen…                       │
│                                              │
│   [████████████░░░░░░░░░░░░░░░░░░░]          │  ← klassisk progressbar
│                                              │
│   Du är i Vingåker, Södermanlands län        │  ← visas inom 500 ms
│                                              │
│   Källor: Wikipedia, RAÄ                     │
└──────────────────────────────────────────────┘
```

## 3. Platskortet (dominant träff)

```
┌──────────────────────────────────────────────┐
│ ▓▓ [kyrk-ikon] KYRKAN I VINGÅKER        [i]  │  ← navy titellist
├──────────────────────────────────────────────┤
│ Du är i Vingåker, Södermanlands län          │
│ På Västra Vägen, 300 m från kyrkan           │
├──────────────────────────────────────────────┤
│ HISTORIA                                     │
│ Kyrkan är en av Södermanlands äldsta och     │
│ byggdes på 1100-talet. …                     │
│ [Läs mer ›]     Källor: [Wikipedia] [RAÄ]    │
├──────────────────────────────────────────────┤
│ IDAG                                         │
│ · Aktiv församlingskyrka, öppen 9–18         │
│ · Senaste nytt: renovering klar 2024         │  ← bara om det finns
│ Källor: [Wikipedia] [Uppdaterad 2024-05]     │
├──────────────────────────────────────────────┤
│ BRA ATT VETA (V1, utelämnas i MVP)           │
│ Parkering · toalett · hund tillåten          │
├──────────────────────────────────────────────┤
│ ┌──────────┐ ┌──────────┐ ┌────────────────┐ │
│ │ LÄS UPP  │ │ SPARA    │ │ DELA           │ │
│ └──────────┘ └──────────┘ └────────────────┘ │
└──────────────────────────────────────────────┘
```

- "Är det något av dessa?"-chips ligger direkt under titeln när det finns fler kandidater:

```
│ Är det något av detta?                       │
│ [Kyrkan] [Runstenen] [Rastplatsen] [Fler ›]  │
```

## 4. Områdeskort (ingen träff)

```
┌──────────────────────────────────────────────┐
│ ▓▓ [skog-ikon] VINGÅKEROMRÅDET          [i]  │
├──────────────────────────────────────────────┤
│ Du är i Flens kommun, Södermanlands län      │
│ 4 km sydväst om Hälleforsnäs                 │
│                                              │
│ Detta gäller området, inte en viss plats.     │
├──────────────────────────────────────────────┤
│ HISTORIA                                     │
│ Bruksorten växte fram kring järnbruket …      │
│ Källor: [Wikipedia]                          │
├──────────────────────────────────────────────┤
│ IDAG                                         │
│ · Tätort med ca 1 500 invånare               │
│ Källor: [SCB] [Uppdaterad 2024]              │
├──────────────────────────────────────────────┤
│ [LÄS UPP] [SPARA] [DELA]                     │
└──────────────────────────────────────────────┘
```

## 5. Cachat kort (dålig täckning)

```
┌──────────────────────────────────────────────┐
│ ▓▓ KYRKAN I VINGÅKER                         │
├──────────────────────────────────────────────┤
│ [FRÅN CACHEN · senast uppdaterad 2025-05-04] │  ← monospace-etikett
├──────────────────────────────────────────────┤
│ (kortets innehåll, samma som tidigare)        │
├──────────────────────────────────────────────┤
│ Försök igen ›                                │
└──────────────────────────────────────────────┘
```

## 6. Tomvy / fel

```
┌──────────────────────────────────────────────┐
│ ▓▓ Sidan kunde inte laddas                   │
├──────────────────────────────────────────────┤
│ Vi hittar inget om den här platsen ännu.    │
│                                              │
│ Du är i Flens kommun, Södermanlands län.     │
│                                              │
│ [FÖRSÖK IGEN]                                │
└──────────────────────────────────────────────┘
```

## 7. Körläge

```
┌──────────────────────────────────────────────┐
│ KYRKAN I VINGÅKER                            │
│ Vingåker, Södermanlands län                  │
├──────────────────────────────────────────────┤
│ Kyrkan byggdes på 1100-talet …               │  ← ≥ 20 pt
├──────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────┐ │
│ │              LÄS UPP                     │ │  ← stor knapp
│ └──────────────────────────────────────────┘ │
│ ┌──────────────┐ ┌───────────────────────┐   │
│ │ SPARA        │ │ DELA                  │   │
│ └──────────────┘ └───────────────────────┘   │
└──────────────────────────────────────────────┘
```

- Inga chips eller menyer i körläge. Dekorationen bortplockad; formerna och färgerna kvar.

## 8. Sparade och historik

```
┌──────────────────────────────────────────────┐
│ ▓▓ Sparade platser                           │
├──────────────────────────────────────────────┤
│ Kyrkan i Vingåker          Vingåker     ›    │
│ Runstenen vid Västra vägen 300 m       ›    │
│ Hälleforsnäs bruk          Hälleforsnäs ›    │
├──────────────────────────────────────────────┤
│ Du har sparat 3 platser                      │  ← låg träffräknare
│ [✔ Raderar allt]                             │
└──────────────────────────────────────────────┘
```

## 9. Inställningar (minimala i MVP)

```
┌──────────────────────────────────────────────┐
│ ▓▓ Inställningar                             │
├──────────────────────────────────────────────┤
│ Plats: När appen används ›                   │
│ Historik: [på]                               │
│ Körläge: [automatiskt]                       │
│ Läs upp: röst › hastighet ›                  │
│ Skicka anonyma felrapporter: [av]            │
│ Radera all data                              │
│ Om innehållet ›                              │
└──────────────────────────────────────────────┘
```

## 10. Vad skisserna medvetet inte visar

- Ingen karta, ingen sökfunktion, inget tangentbord i MVP.
- Inga kontoskärmar, ingen registrering, ingen onboarding.
- Ingen native app och ingen appbutik i första versionen – webben är produkten.
- Ingen väder-, väglags- eller trafikpanel.
- Inga bilder eller foton i kortet (håller appen lätt och undviker bildrättigheter).

---

*Skisserna är ett samtalsunderlag för intervjuer och nästa steg – inte en slutlig UI-design.*
