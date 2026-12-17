# Wireframes and files

Desktop = 1440×900, mobile = 375×812. Both languages use the same layout.

## Hem (Karta)

Mobile, nothing chosen
```
┌─────────────────────────────┐   0
│ ϟ Strömläget        English │
│ Karta Översikt Kraftverk …  │  96
│ Vattenkraften ger mest el   │
│ i Sverige, 50 %             │ 168
│ Din ort eller ditt postnr   │
│ [ Sök ort …        ][ Visa ]│ 248
├─────────────────────────────┤ 264
│      KARTA                  │
│  190 öre   Luleå SE1        │
│  1,4 GW ↓                   │
│  204 öre   Stockholm SE3    │
│ [öre/kWh ▁ ▂ ▃ ▄ ▅ 0…300+]  │
│                        [+-] │
├─────────────────────────────┤ 756
│ ▔  Lager och uppspelning  ⌃ │ 812  sheet, closed
└─────────────────────────────┘
  then: tax switch, prices, energy mix, frequency, exchange, power cuts
```
Mobile, place chosen: this block sits between the search and the map
```
│ Örebro · SE3        [Byt]   │
│ Just nu   Billigast  Dyrast │
│ 204 öre   164 öre    238 öre│
│           21–00      16–19  │
│ ▲ Ungefär som 30-dagarssnittet│
```
Mobile, sheet open
```
├─────────────────────────────┤
│ ▔  Lager och uppspelning  ⌄ │
│ Visa på kartan              │
│ [ ] Vind   [ ] Strömavbrott │
│ [ Hitta kraftverk …       ] │
│ [ Hela Sverige ]            │
│ Spela upp en dag            │
│ [Spela]  [2026-12-16]       │
│ ●────────────────────  18.30│  slider on its own row, full width
│ [Till nu]  [Dela]           │
└─────────────────────────────┘
```
Desktop
```
┌──────────────────────────────────────────────────────────────┐
│ ϟ Strömläget      Karta Översikt Kraftverk Snitten Om  English│
├──────────────────────┬───────────────────────────────────────┤
│ Vattenkraften ger    │ [Vind|Strömavbrott|Spela upp]         │
│ mest el, 50 %        │ [Hela Sverige][Hitta kraftverk …   ]  │
│ [ Sök ort… ][ Visa ] │                                       │
│ ┌ Örebro · SE3 ────┐ │            KARTA                      │
│ │ 204  │ 164 │ 238 │ │   labels never under a control        │
│ │ nu   │21–00│16–19│ │                                       │
│ └──────────────────┘ │                                       │
│ [x] Energiskatt, moms│ [legend öre/kWh]               [+][-] │
│ Elpris: 4 areas      │ ┌ Uppspelning ──────────────────────┐ │
│  ▲▲ mycket högre     │ │[Spela][dag]        [Till nu][Dela]│ │
│ Energimix            │ │●───────────────────────────  18.30│ │
│ Frekvens, utbyte …   │ └───────────────────────────────────┘ │
└──────────────────────┴───────────────────────────────────────┘
```
During playback the place block reads "Pris i Örebro 16 december 18.30" and shows that day's price, cheapest and dearest time.

## Översikt

```
Desktop                                   Mobile
Sveriges el i dag                         Sveriges el i dag
Produktion − förbrukning = netto          
┌──────────┬──────────┬────────┬───────┐  ┌──────────────┐
│1 Produkt.│2 Förbruk.│3 Netto │4 CO₂  │  │1 Produktion  │
│21,9 GW   │18,7 GW   │+2,5 GW │24 g   │  │21,9 GW  ╱╲_  │
│╱╲_ 6 h   │╱╲_       │╱╲_     │╱╲_    │  │08.30 · 1 h   │
│08.30     │07.45     │09.42   │Prognos│  └──────────────┘ ×4, one column
│1 h sedan │▲ Försenad│nu      │       │  charts, one column
└──────────┴──────────┴────────┴───────┘  price charts 2 × 2
Note under the strip: the readings are from different times, so they do not add up exactly.
Production by source (main chart)         [Visa som tabell] under every chart
Spot price ×4 [x] Energiskatt och moms
Production by area
Exchange │ Frequency
Carbon
Links right now
```

## Kraftverk

```
Desktop
Sveriges kraftverk   122 kraftverk
[ Sök namn …     ] [Vatten][Vind][Kärnkraft][Värme]  [Elområde: alla ⌄] [ ] Ur drift
Visar 18 av 122                                                  [Rensa filter]
Namn ⇅              Kraftslag     Effekt ↓   Elområde ⇅   Ur drift ⇅
Harsprångets …      ■ Vatten      977 MW     SE1          –
Stornorrfors        ■ Vatten      599 MW     SE2          ▲ 102 MW

Mobile
[ Sök namn …               ]
[Filter (2) ⌄]  [Sortera: effekt ⌄]
┌───────────────────────────┐
│ Stornorrfors       599 MW │
│ ■ Vatten · SE2   ▲ 102 MW │  two lines, whole row opens the plant
├───────────────────────────┤
```
One list instead of four tables. Filters live in the address (?typ=vatten&omrade=SE2), so they can be shared. Without JavaScript the full list still shows.

## Kraftverk, detalj

```
Desktop: facts left, map right            Mobile: facts, bar, map
Alla kraftverk
Ringhals kärnkraftverk                    ┌ small map ┐
Producerar nu: omkring 1,1 GW, beräknat   │  Sweden   │
Tillgängligt 1 109 av 2 190 MW            │   ●       │
[██████████░░░░░░░░░░]                    │ SE3       │
Block 3: 1 081 MW borta till 27 december  └───────────┘
[Visa på kartan]                          drawn from our own map file, no extra requests
```

## Snitten

```
Why power costs more in southern Sweden
┌ Live diagram, kl. 09.42 ──────┐
│ SE1 Luleå       190 öre       │
│   ↓ 1,4 GW   Snitt 1          │  arrow thickness = flow, number always shown
│ SE2 Sundsvall   190 öre       │
│   ↓ 7,1 GW   Snitt 2          │
│ SE3 Stockholm   204 öre       │
│   ↓ 2,8 GW   Snitt 4          │
│ SE4 Malmö       206 öre       │
└───────────────────────────────┘
Article text unchanged. Desktop: diagram beside the first two sections. Mobile: above them.
```

## Om and Datakällor

```
Om                                        Datakällor
Contents list, then the current text      Summary line
16px text, 66 characters wide             Data | Källa | Läge | Ålder
                                          ● Uppdaterad / ▲ Försenad / ✕ Nere, icon + word
                                          Mobile: two-line rows
Footer on all pages: Fristående från Svenska kraftnät och övriga datakällor
```

## Files

Changed
| File | What |
|---|---|
| public/site.css | Tokens, controls, sheet, all page layouts |
| lib/pages.js | Markup for every page, footer |
| public/js/i18n.js | Texts, number format, age and delay wording |
| public/js/map.js | Padding, label collisions, legend, marker offset, states |
| public/js/place.js | Result first, playback sync, search states |
| public/js/replay.js | New panel layout, shares its day with the place block |
| public/js/price.js | Fixed price scale |
| public/js/charts.js, dash.js | Small trends, ages, states |
| lib/prose.js | Texts that describe the changed parts |
| lib/app.js | Only if a new page script needs it |
| test/*.test.js | New tests, the existing 30 stay |

New
| File | What |
|---|---|
| public/js/combobox.js | Searchable list for places and plants |
| public/js/labels.js | Which map labels fit, tested without a map |
| public/js/sheet.js | Bottom sheet on phones |
| public/js/plants.js | Search, filters and sorting |

Not touched: lib/sources.js, lib/derive.js, lib/history.js, tools/, data/, .github/, vercel.json, addresses.
No new dependencies.
