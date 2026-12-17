# Strömläget design system

Generated with ui-ux-pro-max ("energy dashboard real-time map public data", density 8, motion 3, variance 4), then reconciled with the KEEP list. Where they differ, KEEP wins. Read this before building any page.

## Taken from the skill
- Dense dashboard spacing (8–32px) and a top bar, filter bar, status strip, primary data, detail order.
- Dark only. Subtle motion. Contrast 4.5:1 for text, 3:1 for control edges and icons.
- Choropleth: one hue, numeric legend, regions labelled directly, sortable table as the text alternative.
- Map region gets a name, a one-sentence summary and a feature list that follows the filters.
- Camera moves are skipped with reduced motion. Space is reserved for anything that loads.

## Rejected from the skill
| Suggested | Used instead | Why |
|---|---|---|
| Slate palette #0F172A, green accent #22C55E | Current palette, yellow accent | KEEP, and green means wind |
| Fira Code / Fira Sans | Schibsted Grotesk | KEEP |
| Text glow 0 0 10px | None | KEEP |
| GSAP scroll reveals | None. CSS only | No new library. Motion only explains a change |
| Sidebar app shell | Top bar | Public site with five pages |

## Color
| Token | Value | On page / card | Use |
|---|---|---|---|
| --bg | #0a1a1f | – | Page, sea |
| --surface | #0f2126 | – | Panels, sheet, fields |
| --raised | #18303a | – | Hover, selected row |
| --ink | #edf3ee | 15.8 / 14.7 | Text, export, frequency |
| --soft | #a9bcb8 | 9.0 / 8.4 | Secondary text |
| --line | #23393f | 1.5 / 1.4 | Decorative dividers only |
| --edge | #6b8a88 (was #35525a) | 4.8 / 4.4 | Edges of controls. The old value was 2.1 and failed 3:1 |
| --accent | #f3c94b | 11.2 / 10.5 | Price, selection, focus |
| --import | #6f8b88 | 4.8 / 4.5 | Import |
| --warn | #f3c94b + triangle icon + word | 11.2 / 10.5 | Delayed |
| --error | #ff8f73 + cross icon + word | 8.0 / 7.4 | Failed |

Energy types only: hydro #3987e5, wind #199e70, nuclear #9085e9, thermal #d95926. Always with a name beside them.

Price scale on the map, öre/kWh as shown: under 50 #1f3637, 50–100 #36423a, 100–200 #4f4e35, 200–300 #69592f, over 300 #836a2b. Fixed limits, so two days can be compared. Labels in --ink pass 4.5:1 on every step.

## Type
Schibsted Grotesk. 12 (chart axes, map sub-labels), 14 secondary, 16 body, 20, 28, 36. Weights 400, 500, 600.
Numerals: equal-width digits everywhere figures update or line up. This typeface also widens the decimal mark, so the mark keeps its normal width.
Swedish 21,9 GW and 09.42. English 21.9 GW and 09:42.

## Space, shape, motion
- 4px grid: 4, 8, 12, 16, 24, 32. Radius 8 controls, 12 panels. Hairlines, no shadows or gradients.
- Every target at least 44×44px, with 8px between separate ones.
- 150ms for hover and press, 200ms for sheet and list, 250ms for a changed figure. Opacity and transform only. Off with reduced motion.

## Breakpoints
- Under 861: one column, bottom sheet. 861–1199: 360px panel, stacked playback. From 1200: 420px panel.

## States (map, every chart, search)
| State | What shows |
|---|---|
| Loading | Fixed-size frame with the axis or outline and "Hämtar …" |
| Empty | A sentence saying what is missing and one thing to try |
| Delayed | Old figures stay. Clock time, age, triangle icon and "Försenad" |
| Error | Last good figures if any, "Kunde inte hämtas" and a retry button |

## Priority of map labels
1 price areas, 2 flow between areas, 3 chosen place, 4 nuclear plants, 5 neighbouring countries. A lower one moves to a free side first, and is hidden only if none is free. Hidden figures remain in the panel lists.
