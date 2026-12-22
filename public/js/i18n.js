// Text and number formatting, shared by the server and the browser.
import { NORTH_ZONES, against, withTax } from './price.js';

export const SITE = 'Strömläget';
export const ZONES = { SE1: 'Luleå', SE2: 'Sundsvall', SE3: 'Stockholm', SE4: 'Malmö' };
export const FUELS = ['water', 'wind', 'nuclear', 'other'];
export const COLORS = { water: '#3987e5', wind: '#199e70', nuclear: '#9085e9', other: '#d95926' };
export const fuelKey = (f) => (f in COLORS ? f : 'other');

const sv = {
  locale: 'sv-SE',
  nav: { map: 'Karta', dash: 'Översikt', plants: 'Kraftverk', article: 'Snitten', status: 'Datakällor', about: 'Om' },
  fuel: { water: 'Vattenkraft', wind: 'Vindkraft', nuclear: 'Kärnkraft', other: 'Värmekraft och övrigt' },
  fuelShort: { water: 'Vatten', wind: 'Vind', nuclear: 'Kärnkraft', other: 'Övrigt' },
  fuelSubject: { water: 'Vattenkraften', wind: 'Vindkraften', nuclear: 'Kärnkraften', other: 'Värmekraften' },
  country: { NO: 'Norge', DK: 'Danmark', FI: 'Finland', LT: 'Litauen', PL: 'Polen', DE: 'Tyskland' },
  headline: (fuel, pct) => [`${fuel} ger mest el i Sverige, `, pct],
  produced: (time, gw) => `Klockan ${time} producerade landet ${gw}.`,
  exporting: (gw, to) => `Just nu går ${gw} netto ut ur landet, mest till ${to}.`,
  importing: (gw, from) => `Just nu köper Sverige ${gw} netto, mest från ${from}.`,
  mix: 'Elen kommer från', mixAt: (t) => `Mätt kl. ${t}`,
  frequency: 'Frekvens', frequencyNote: 'Samma i hela Norden. Normalt 49,9–50,1 Hz.',
  steady: 'Balans', slow: 'Förbrukningen är högre än produktionen', fast: 'Produktionen är högre än förbrukningen',
  price: 'Elpris just nu', priceNote: 'Spotpris utan skatt, moms och elnätsavgift.', ore: 'öre/kWh',
  priceGap: (n, s) => `Elen kostar ${n} i Luleå och ${s} i Malmö.`,
  payGap: (n, s) => `Med skatt och moms kostar elen ${n} i Luleå och ${s} i Malmö.`,
  pay: 'Med energiskatt och moms', payNote: 'Spotpris med energiskatt och 25 % moms. Påslag och elnätsavgift tillkommer. Luleå har lägre energiskatt.',
  usual: ['mycket lägre än snittet', 'lägre än snittet', 'ungefär som snittet', 'högre än snittet', 'mycket högre än snittet'], usualNote: (d) => `Jämfört med snittet för de senaste ${d} dagarna.`,
  share: { button: 'Dela', copied: 'Länken är kopierad', failed: 'Kopiera länken:' },
  stale: (t) => `Sparad kopia från ${t}. Hämtar nya siffror …`, find: 'Hitta kraftverk',
  offline: (t) => `Kunde inte hämta nya siffror. Visar dem från ${t}.`, retry: 'Försök igen', loading: 'Hämtar …', noScript: 'Kartan och diagrammen kräver JavaScript.',
  age: { now: 'nu', min: (n) => `${n} min sedan`, hour: (h, m) => `${h} h${m ? ` ${m} min` : ''} sedan`, late: 'Försenad', forecast: 'prognos', until: (t) => `uppmätt till ${t}` },
  trend: { up: (v, t) => `Upp ${v} sedan ${t}`, down: (v, t) => `Ner ${v} sedan ${t}`, flat: (t) => `Oförändrat sedan ${t}`, none: 'För få värden för en trend' },
  combo: { count: (n) => (n === 1 ? '1 träff' : `${n} träffar`), error: 'Kunde inte hämta listan.', clear: 'Rensa' },
  sheet: 'Lager och uppspelning', layers: 'Visa på kartan',
  legend: (pay) => `Öre per kWh${pay ? ', med skatt och moms' : ''}`, legendOver: 'över',
  mapLoading: 'Hämtar kartan …', mapError: 'Kartan kunde inte visas. Priser och siffror fungerar ändå.', mapList: 'Se alla kraftverk som lista',
  mapSummary: 'Kartan visar pris i varje elområde, flödet mellan områdena och till grannländerna samt kraftverken. Samma uppgifter finns som text på sidan.',
  contents: 'Innehåll', north: 'norrut', south: 'söderut',
  flow: { title: 'Flödet genom snitten', cut: (n) => `Snitt ${n}`, note: 'Pilens tjocklek följer flödet. Priserna är spotpriser utan skatt och moms.' },
  cables: 'Utbyte med grannländerna', out: 'ut', in: 'in', exportWord: 'export', importWord: 'import', none: 'inget flöde',
  sections: 'Från norr till söder', windLayer: 'Vind', motion: 'Pausa ljuspunkterna', mapLabel: 'Karta över Sveriges elnät',
  reset: 'Hela Sverige', close: 'Stäng', more: 'Mer om kraftverket', capacity: 'Effekt', source: 'Kraftslag', area: 'Elområde', operator: 'Ägare eller operatör',
  outNow: 'Ur drift just nu', outUntil: (mw, t) => `${mw} borta till ${t}`, planned: 'planerat', unplanned: 'oplanerat',
  noOutage: 'Ingen anmäld begränsning just nu', noLive: 'Aktuell produktion visas bara för kärnkraftverken. För övriga visas effekt och anmälda avbrott.',
  allSources: 'Alla källor', closer: 'Zooma in på kraftverket', makes: 'Producerar nu', measured: (mw) => `${mw}, uppmätt av OKG`, worked: (mw) => `omkring ${mw}, beräknat`, about: 'ca ', together: (mw) => `Forsmark och Ringhals ger nu omkring ${mw} tillsammans`,
  carbon: 'Koldioxid', carbonNow: (g, fc) => `${g} g CO₂ per kWh${fc ? ', prognos' : ''}`,
  cuts: 'Strömavbrott', cutsLayer: 'Strömavbrott', cutsNone: 'Inga avbrott rapporterade just nu',
  cutsNow: (n, a, b) => `${n} kunder utan el. ${a} oplanerade och ${b} planerade avbrott.`, cutsNote: (ops) => `Från ${ops}. E.ON och de flesta mindre nätbolag saknas.`,
  cutCard: (n) => (n === null ? 'Okänt antal kunder' : n === 1 ? '1 kund utan el' : `${n} kunder utan el`), cutUntil: (t) => `Väntas vara klart ${t}`,
  late: 'Vissa siffror är försenade.', unavailable: 'Uppgift saknas just nu',
  dash: {
    title: 'Sveriges el i dag', kpis: 'Läget i korthet', kpiNote: 'Produktion minus förbrukning är nettot. Värdena är från olika tider och stämmer därför inte exakt ihop.', desc: 'Dagens produktion, elpris, utbyte med grannländerna och frekvens i diagram.',
    now: 'Just nu', today: 'I dag', produced: 'Produktion', used: 'Förbrukning', net: 'Netto till utlandet', spread: 'Prisskillnad SE4–SE1',
    supply: 'Produktion per kraftslag', supplySub: 'GW, varje kvart', priceT: 'Spotpris per elområde', priceSub: 'öre/kWh, varje kvart, hela dygnet',
    netT: 'Utbyte med utlandet', netSub: 'GW. Över noll säljer Sverige mer än det köper.', freqT: 'Frekvensen den senaste timmen', freqSub: 'Hz. Normalområdet är 49,9–50,1.',
    cablesT: 'Förbindelser just nu', cablesSub: 'MW per förbindelse', carbonT: 'Koldioxid per kilowattimme', carbonSub: 'Gram CO₂-ekvivalenter per kWh i dag, enligt Energy-Charts. Efter den streckade linjen är det prognos.', kind: 'Typ', fc: 'prognos', real: 'utfall', table: 'Visa som tabell', time: 'Tid', at: (t) => `kl. ${t}`,
    netLag: 'De senaste kvarterna saknas tills mätvärdena från utlandsförbindelserna har kommit in', link: 'Förbindelse', direction: 'Riktning', nowMark: 'Nu',
  },
  plants: { title: 'Sveriges kraftverk', desc: 'Kraftverk på minst 30 MW, med effekt, elområde och anmälda avbrott.', name: 'Namn', state: 'Läge', full: 'Inget', count: (n) => `${n} kraftverk på minst 30 MW, enligt OpenStreetMap.`,
    search: 'Sök namn', type: 'Kraftslag', all: 'Alla elområden', only: 'Bara ur drift', filter: (n) => (n ? `Filter (${n})` : 'Filter'), sort: 'Sortera', shown: (n, of) => `Visar ${n} av ${of}`, clear: 'Rensa filter', none: 'Inget kraftverk passar filtren. Ta bort något av dem.', noName: 'Inget kraftverk med det namnet. Listan har bara kraftverk på minst 30 MW.',
    sorts: { mw: 'Störst effekt', name: 'Namn A–Ö', zone: 'Elområde', out: 'Mest ur drift' } },
  plant: { desc: (p) => `${p.name}: ${p.mw} MW i elområde ${p.zone}. Effekt och anmälda avbrott just nu.`, all: 'Alla kraftverk', onMap: 'Visa på kartan', available: 'Tillgängligt', of: (a, b) => `${a} av ${b} MW`, where: (name, z) => `${name} på en karta över Sveriges elområden, i ${z}`, more: (fuel, z) => `${fuel} i ${z}` },
  status: {
    title: 'Datakällor', desc: 'Vilka datakällor som är uppdaterade just nu.', allOk: 'Alla datakällor är uppdaterade', some: (n, of) => `${n} av ${of} datakällor är försenade eller nere`,
    source: 'Källa', data: 'Data', state: 'Läge', newest: 'Senaste data', age: 'Ålder', ok: 'Uppdaterad', lateS: 'Försenad', down: 'Nere',
    names: { production: 'Produktion och förbrukning', flows: 'Flöden', frequency: 'Frekvens', prices: 'Spotpriser', outages: 'Avbrott i kraftverk', okg: 'Oskarshamn 3', carbon: 'Koldioxid', cuts: 'Strömavbrott', areas: 'Produktion per elområde', wind: 'Vind' },
  },
  notFound: { title: 'Sidan finns inte', body: 'Adressen leder ingenstans. Kartan finns kvar.', back: 'Till kartan' },
  desc: 'Karta över Sveriges el just nu: var den görs, vart den går och vad den kostar i varje elområde.',
  title: 'Sveriges el just nu',
  foot: 'Fristående från Svenska kraftnät och övriga datakällor',
  skip: 'Hoppa till innehållet',
  past: {
    headline: (fuel, pct) => [`${fuel} gav mest el i Sverige, `, pct],
    exporting: (gw, to) => `Då gick ${gw} netto ut ur landet${to ? `, mest till ${to}` : ''}.`,
    importing: (gw, from) => `Då köpte Sverige ${gw} netto${from ? `, mest från ${from}` : ''}.`,
    gap: (n, s) => `Elen kostade ${n} i Luleå och ${s} i Malmö.`, payGap: (n, s) => `Med skatt och moms kostade elen ${n} i Luleå och ${s} i Malmö.`,
    at: (day, time) => `${day} kl. ${time}`, price: 'Elpris då', notSaved: 'Inte sparat för den här tiden',
  },
  replay: { open: 'Spela upp', play: 'Spela', pause: 'Pausa', live: 'Till nu', day: 'Dag', time: 'Tid på dygnet', loading: 'Hämtar dagen …', busy: 'Arkivet tar emot få frågor åt gången. Dagen hämtas strax …', failed: 'Dagen gick inte att hämta', partial: 'Flöden mellan områden, frekvens och strömavbrott finns bara för tider vi själva har sparat.' },
  place: {
    title: 'Din ort', label: 'Din ort eller ditt postnummer', go: 'Visa', none: 'Ingen träff. Prova en större ort i närheten eller ett postnummer.',
    then: 'Då', cheapest: 'Billigast', dearest: 'Dyrast', of: (name) => `Pris i ${name}`, ofPast: (name, when) => `Pris i ${name} ${when}`, about: (name) => `Mer om ${name}`, noPrice: 'Priset saknas för den här tiden.',
    area: (z, city) => `Elområde ${z} (${city})`, border: 'Nära gränsen till ett annat elområde. Kontrollera på din elräkning.',
    now: 'Just nu', cheap: (d, a, b) => `Billigast ${d} ${a}–${b}`, dear: (d, a, b) => `Dyrast ${d} ${a}–${b}`, today: 'i dag', tomorrow: 'i morgon', avg: (v) => `${v} i snitt`,
    cutsNear: (n, k) => `${n} strömavbrott inom 25 km, ${k} kunder`, cutsOne: (k) => `1 strömavbrott inom 25 km, ${k} kunder`, cutsNone: 'Inga strömavbrott inom 25 km hos de nätbolag vi täcker. E.ON saknas.',
    map: 'Visa på kartan', forget: 'Glöm orten', chart: 'Pris framåt', more: 'Pris framåt och strömavbrott',
    usual: (word, avg, d) => `Priset är ${word}. De senaste ${d} dagarna var det i snitt ${avg}.`,
    north: 'Här är energiskatten 9,6 öre lägre före moms.', payNote: 'Med energiskatt och 25 % moms. Påslag och elnätsavgift tillkommer.',
  },
  run: { title: 'Vad ska du köra?', hours: 'Timmar', what: { dish: 'Diskmaskin', wash: 'Tvättmaskin', dry: 'Torktumlare', car: 'Ladda bilen', sauna: 'Bastu' }, start: (t, next) => `Start ${t}${next ? ' i morgon' : ''}`, now: 'Start nu', nowBest: 'Start nu är billigast', note: 'Uppskattning med energiskatt och moms. Elnätsavgift och påslag tillkommer.', short: 'Priserna räcker inte så långt framåt än. Morgondagens brukar komma omkring kl. 13.' },
  tomorrow: {
    title: 'Elpriset i morgon', wait: 'Morgondagens priser brukar komma omkring kl. 13.', late: 'Morgondagens priser har inte kommit än.', sub: (d) => `Snitt för ${d} i öre/kWh, jämfört med i dag`,
    less: 'billigare', more: 'dyrare', all: (word) => `I morgon blir elen ${word} i hela landet.`, some: (a, b) => `I morgon blir elen ${[a && `billigare i ${a}`, b && `dyrare i ${b}`].filter(Boolean).join(' och ')}.`, same: 'I morgon kostar elen ungefär som i dag.',
    down: (v) => `${v} lägre`, up: (v) => `${v} högre`, flat: 'ungefär som i dag', best: (a, b) => `Billigast ${a}–${b}`, short: 'I morgon', today: 'I dag', hour: 'Timme',
  },
  town: {
    index: 'Elpris i dag på din ort', indexDesc: 'Elpriset just nu och i morgon i 50 svenska städer, med billigaste och dyraste tid.', indexLead: 'Priset är detsamma i ett helt elområde. Välj en ort för billigaste tid, elpriset i morgon och strömavbrott i närheten.', all: 'Elpris på alla orter',
    title: (n) => `Elpris i ${n} i dag`, desc: (n, z) => `Elpriset i ${n} (${z}) just nu, timme för timme och i morgon. Se billigaste tid att ladda bilen, tvätta och diska.`,
    lead: (n, z, city) => `${n} ligger i elområde ${z}, ${city}.`, now: (p) => `Just nu kostar elen ${p} per kWh.`, avg: (p) => `Snittet för hela dagen är ${p}.`, none: 'Priset går inte att visa just nu.',
    run: 'Bästa tid att köra', hours: 'Timme för timme', chart: 'Elpris i dag och i morgon', near: 'I närheten', plants: 'Större kraftverk inom 100 km', km: (n) => `${n} km bort`, map: 'Visa orten på kartan', others: (z) => `Fler orter i ${z}`, more: (n) => `Elpris i ${n}: i dag, i morgon och timme för timme`,
  },
  turbine: { title: 'Vindkraftverk', height: (m) => `${m} m högt`, year: (y) => `i drift sedan ${y}`, unknown: 'Inga uppgifter om modellen' },
  areasT: 'Produktion per elområde', areasSub: (d) => `GWh under ${d}, det senaste dygnet som är helt avräknat av eSett. Siffrorna kan vara lägre än Svenska kraftnäts, mest för vindkraft.`, total: 'Totalt',
};

const en = {
  locale: 'en-GB',
  nav: { map: 'Map', dash: 'Overview', plants: 'Power plants', article: 'Bottlenecks', status: 'Data sources', about: 'About' },
  fuel: { water: 'Hydropower', wind: 'Wind', nuclear: 'Nuclear', other: 'Thermal and other' },
  fuelShort: { water: 'Hydro', wind: 'Wind', nuclear: 'Nuclear', other: 'Other' },
  fuelSubject: { water: 'Hydropower', wind: 'Wind', nuclear: 'Nuclear', other: 'Thermal power' },
  country: { NO: 'Norway', DK: 'Denmark', FI: 'Finland', LT: 'Lithuania', PL: 'Poland', DE: 'Germany' },
  headline: (fuel, pct) => [`${fuel} makes the most of Sweden’s electricity, `, pct],
  produced: (time, gw) => `At ${time} the country was producing ${gw}.`,
  exporting: (gw, to) => `Right now ${gw} net is leaving the country, most of it to ${to}.`,
  importing: (gw, from) => `Right now Sweden is buying ${gw} net, most of it from ${from}.`,
  mix: 'Where the power comes from', mixAt: (t) => `Measured at ${t}`,
  frequency: 'Frequency', frequencyNote: 'Shared by the Nordic grid. Normally 49.9–50.1 Hz.',
  steady: 'In balance', slow: 'Demand is ahead of supply', fast: 'Supply is ahead of demand',
  price: 'Power price now', priceNote: 'Spot price before tax, VAT and grid fees.', ore: 'öre/kWh',
  priceGap: (n, s) => `Power costs ${n} in Luleå and ${s} in Malmö.`,
  payGap: (n, s) => `With tax and VAT, power costs ${n} in Luleå and ${s} in Malmö.`,
  pay: 'With energy tax and VAT', payNote: 'Spot price with energy tax and 25% VAT. Supplier markup and grid fees come on top. Luleå has a lower energy tax.',
  usual: ['far below average', 'below average', 'about average', 'above average', 'far above average'], usualNote: (d) => `Compared with the average of the last ${d} days.`,
  share: { button: 'Share', copied: 'Link copied', failed: 'Copy the link:' },
  stale: (t) => `Saved copy from ${t}. Fetching new figures …`, find: 'Find a power plant',
  offline: (t) => `Could not fetch new figures. Showing those from ${t}.`, retry: 'Try again', loading: 'Loading …', noScript: 'The map and the charts need JavaScript.',
  age: { now: 'now', min: (n) => `${n} min ago`, hour: (h, m) => `${h} h${m ? ` ${m} min` : ''} ago`, late: 'Delayed', forecast: 'forecast', until: (t) => `measured until ${t}` },
  trend: { up: (v, t) => `Up ${v} since ${t}`, down: (v, t) => `Down ${v} since ${t}`, flat: (t) => `Unchanged since ${t}`, none: 'Too few values for a trend' },
  combo: { count: (n) => (n === 1 ? '1 match' : `${n} matches`), error: 'Could not fetch the list.', clear: 'Clear' },
  sheet: 'Layers and replay', layers: 'Show on the map',
  legend: (pay) => `Öre per kWh${pay ? ', with tax and VAT' : ''}`, legendOver: 'over',
  mapLoading: 'Loading the map …', mapError: 'The map could not be shown. Prices and figures still work.', mapList: 'See all power plants as a list',
  mapSummary: 'The map shows the price in each area, the flow between areas and to neighbouring countries, and the power plants. The same figures are on the page as text.',
  contents: 'Contents', north: 'north', south: 'south',
  flow: { title: 'Flow through the cuts', cut: (n) => `Cut ${n}`, note: 'The thicker the arrow, the larger the flow. Prices are spot prices before tax and VAT.' },
  cables: 'Exchange with neighbours', out: 'out', in: 'in', exportWord: 'export', importWord: 'import', none: 'no flow',
  sections: 'From north to south', windLayer: 'Wind', motion: 'Pause moving lights', mapLabel: 'Map of Sweden’s power grid',
  reset: 'All of Sweden', close: 'Close', more: 'More about this plant', capacity: 'Capacity', source: 'Energy source', area: 'Price area', operator: 'Owner or operator',
  outNow: 'Out of service now', outUntil: (mw, t) => `${mw} out until ${t}`, planned: 'planned', unplanned: 'unplanned',
  noOutage: 'No limits reported right now', noLive: 'Current output is shown for the nuclear plants only. Others show capacity and reported outages.',
  allSources: 'All sources', closer: 'Zoom in on the plant', makes: 'Producing now', measured: (mw) => `${mw}, measured by OKG`, worked: (mw) => `about ${mw}, calculated`, about: 'c. ', together: (mw) => `Forsmark and Ringhals are now making about ${mw} together`,
  carbon: 'Carbon', carbonNow: (g, fc) => `${g} g CO₂ per kWh${fc ? ', forecast' : ''}`,
  cuts: 'Power cuts', cutsLayer: 'Power cuts', cutsNone: 'No cuts reported right now',
  cutsNow: (n, a, b) => `${n} customers without power. ${a} unplanned and ${b} planned cuts.`, cutsNote: (ops) => `From ${ops}. E.ON and most smaller grid companies are missing.`,
  cutCard: (n) => (n === null ? 'Unknown number of customers' : n === 1 ? '1 customer without power' : `${n} customers without power`), cutUntil: (t) => `Expected back ${t}`,
  late: 'Some figures are late.', unavailable: 'Not available right now',
  dash: {
    title: 'Sweden’s electricity today', kpis: 'At a glance', kpiNote: 'Production minus consumption is the net. The readings are from different times, so they do not add up exactly.', desc: 'Today’s production, prices, exchange with neighbours and frequency in charts.',
    now: 'Right now', today: 'Today', produced: 'Production', used: 'Consumption', net: 'Net to other countries', spread: 'Price gap SE4–SE1',
    supply: 'Production by source', supplySub: 'GW, every 15 minutes', priceT: 'Spot price by area', priceSub: 'öre/kWh, every 15 minutes, whole day',
    netT: 'Exchange with other countries', netSub: 'GW. Above zero, Sweden sells more than it buys.', freqT: 'Frequency over the last hour', freqSub: 'Hz. The normal band is 49.9–50.1.',
    cablesT: 'Links right now', cablesSub: 'MW per link', carbonT: 'Carbon per kilowatt-hour', carbonSub: 'Grams of CO₂ equivalent per kWh today, from Energy-Charts. After the dashed line it is a forecast.', kind: 'Type', fc: 'forecast', real: 'actual', table: 'Show as table', time: 'Time', at: (t) => `at ${t}`,
    netLag: 'The newest quarters are missing until readings from the cross-border links arrive', link: 'Link', direction: 'Direction', nowMark: 'Now',
  },
  plants: { title: 'Sweden’s power plants', desc: 'Plants of 30 MW and up, with capacity, price area and reported outages.', name: 'Name', state: 'State', full: 'None', count: (n) => `${n} plants of at least 30 MW, from OpenStreetMap.`,
    search: 'Search by name', type: 'Energy source', all: 'All price areas', only: 'Out of service only', filter: (n) => (n ? `Filters (${n})` : 'Filters'), sort: 'Sort by', shown: (n, of) => `Showing ${n} of ${of}`, clear: 'Clear filters', none: 'No plant matches these filters. Remove one of them.', noName: 'No plant by that name. The list only has plants of 30 MW and up.',
    sorts: { mw: 'Largest capacity', name: 'Name A–Z', zone: 'Price area', out: 'Most out of service' } },
  plant: { desc: (p) => `${p.name}: ${p.mw} MW in price area ${p.zone}. Capacity and reported outages right now.`, all: 'All plants', onMap: 'Show on the map', available: 'Available', of: (a, b) => `${a} of ${b} MW`, where: (name, z) => `${name} on a map of Sweden’s price areas, in ${z}`, more: (fuel, z) => `${fuel} in ${z}` },
  status: {
    title: 'Data sources', desc: 'Which data sources are up to date right now.', allOk: 'Every data source is up to date', some: (n, of) => `${n} of ${of} data sources are late or down`,
    source: 'Source', data: 'Data', state: 'State', newest: 'Newest data', age: 'Age', ok: 'Up to date', lateS: 'Late', down: 'Down',
    names: { production: 'Production and consumption', flows: 'Flows', frequency: 'Frequency', prices: 'Spot prices', outages: 'Plant outages', okg: 'Oskarshamn 3', carbon: 'Carbon', cuts: 'Power cuts', areas: 'Production by price area', wind: 'Wind' },
  },
  notFound: { title: 'Page not found', body: 'Nothing lives at this address. The map is still there.', back: 'To the map' },
  desc: 'A map of Sweden’s electricity right now: where it is made, where it goes and what it costs in each price area.',
  title: 'Sweden’s electricity, right now',
  foot: 'Independent of Svenska kraftnät and the other data sources',
  skip: 'Skip to content',
  past: {
    headline: (fuel, pct) => [`${fuel} made the most of Sweden’s electricity, `, pct],
    exporting: (gw, to) => `${gw} net was leaving the country${to ? `, most of it to ${to}` : ''}.`,
    importing: (gw, from) => `Sweden was buying ${gw} net${from ? `, most of it from ${from}` : ''}.`,
    gap: (n, s) => `Power cost ${n} in Luleå and ${s} in Malmö.`, payGap: (n, s) => `With tax and VAT, power cost ${n} in Luleå and ${s} in Malmö.`,
    at: (day, time) => `${day}, ${time}`, price: 'Power price then', notSaved: 'Not saved for this time',
  },
  replay: { open: 'Replay', play: 'Play', pause: 'Pause', live: 'Live', day: 'Day', time: 'Time of day', loading: 'Fetching the day …', busy: 'The archive takes few requests at a time. The day will load shortly …', failed: 'That day could not be fetched', partial: 'Flows between areas, frequency and power cuts exist only for times we saved ourselves.' },
  place: {
    title: 'Your place', label: 'Your place or postcode', go: 'Show', none: 'No match. Try a larger place nearby or a postcode.',
    then: 'Then', cheapest: 'Cheapest', dearest: 'Dearest', of: (name) => `Price in ${name}`, ofPast: (name, when) => `Price in ${name}, ${when}`, about: (name) => `More about ${name}`, noPrice: 'There is no price for this time.',
    area: (z, city) => `Price area ${z} (${city})`, border: 'Close to another price area. Check your electricity bill.',
    now: 'Right now', cheap: (d, a, b) => `Cheapest ${d} ${a}–${b}`, dear: (d, a, b) => `Dearest ${d} ${a}–${b}`, today: 'today', tomorrow: 'tomorrow', avg: (v) => `${v} on average`,
    cutsNear: (n, k) => `${n} power cuts within 25 km, ${k} customers`, cutsOne: (k) => `1 power cut within 25 km, ${k} customers`, cutsNone: 'No power cuts within 25 km from the grid companies we cover. E.ON is missing.',
    map: 'Show on the map', forget: 'Forget this place', chart: 'Price ahead', more: 'Price ahead and power cuts',
    usual: (word, avg, d) => `The price is ${word}. The last ${d} days averaged ${avg}.`,
    north: 'The energy tax here is 9.6 öre lower before VAT.', payNote: 'With energy tax and 25% VAT. Supplier markup and grid fees come on top.',
  },
  run: { title: 'What will you run?', hours: 'Hours', what: { dish: 'Dishwasher', wash: 'Washing machine', dry: 'Tumble dryer', car: 'Charge the car', sauna: 'Sauna' }, start: (t, next) => `Start ${t}${next ? ' tomorrow' : ''}`, now: 'Start now', nowBest: 'Starting now is cheapest', note: 'An estimate with energy tax and VAT. Grid fees and supplier markup come on top.', short: 'Prices do not reach that far ahead yet. Tomorrow’s usually arrive around 13:00.' },
  tomorrow: {
    title: 'Tomorrow’s power price', wait: 'Tomorrow’s prices usually arrive around 13:00.', late: 'Tomorrow’s prices have not arrived yet.', sub: (d) => `Average for ${d} in öre/kWh, compared with today`,
    less: 'cheaper', more: 'dearer', all: (word) => `Tomorrow power will be ${word} in the whole country.`, some: (a, b) => `Tomorrow power will be ${[a && `cheaper in ${a}`, b && `dearer in ${b}`].filter(Boolean).join(' and ')}.`, same: 'Tomorrow power will cost about the same as today.',
    down: (v) => `${v} lower`, up: (v) => `${v} higher`, flat: 'about the same as today', best: (a, b) => `Cheapest ${a}–${b}`, short: 'Tomorrow', today: 'Today', hour: 'Hour',
  },
  town: {
    index: 'Today’s power price where you live', indexDesc: 'The power price now and tomorrow in 50 Swedish towns, with the cheapest and dearest times.', indexLead: 'The price is the same in a whole price area. Pick a town for the cheapest time, tomorrow’s price and power cuts nearby.', all: 'Power prices in every town',
    title: (n) => `Power price in ${n} today`, desc: (n, z) => `The power price in ${n} (${z}) now, hour by hour and tomorrow. See the cheapest time to charge the car, wash clothes and do the dishes.`,
    lead: (n, z, city) => `${n} is in price area ${z}, ${city}.`, now: (p) => `Right now power costs ${p} per kWh.`, avg: (p) => `The average for the whole day is ${p}.`, none: 'The price cannot be shown right now.',
    run: 'Best time to run it', hours: 'Hour by hour', chart: 'Power price today and tomorrow', near: 'Nearby', plants: 'Larger power plants within 100 km', km: (n) => `${n} km away`, map: 'Show the town on the map', others: (z) => `More towns in ${z}`, more: (n) => `Power price in ${n}: today, tomorrow and hour by hour`,
  },
  turbine: { title: 'Wind turbine', height: (m) => `${m} m tall`, year: (y) => `running since ${y}`, unknown: 'No details about the model' },
  areasT: 'Production by price area', areasSub: (d) => `GWh on ${d}, the latest day settled in full by eSett. Figures can be lower than Svenska kraftnät’s, mostly for wind.`, total: 'Total',
};

export const TEXT = { sv, en };
export const href = (lang, path) => (lang === 'en' ? `/en${path === '/' ? '' : path}` : path);

export function formatters(lang) {
  const { locale } = TEXT[lang];
  const num = (v, d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const tz = 'Europe/Stockholm';
  const sep = (s) => (lang === 'sv' ? s.replace(':', '.') : s);
  return {
    num,
    power: (mw) => (Math.abs(mw) >= 1000 ? `${num(Math.abs(mw) / 1000, 1)} GW` : `${num(Math.abs(mw))} MW`),
    pct: (v) => (lang === 'sv' ? `${num(v)} %` : `${num(v)}%`),
    ore: (v) => `${num(v)} öre`,
    time: (t) => sep(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(t)),
    day: (t) => new Intl.DateTimeFormat(locale, { timeZone: tz, day: 'numeric', month: 'long' }).format(t),
  };
}

/** One sentence on what a plant is producing, or null when nothing is known. */
export function liveText(live, lang) {
  if (!live) return null;
  const T = TEXT[lang], f = formatters(lang);
  if (live.together !== undefined) return T.together(f.power(live.together));
  return `${T.makes}: ${(live.measured ? T.measured : T.worked)(f.power(live.mw))}`;
}

/** The numbers and sentences at the top of the map. Any part whose source is down is null. */
export function summary(snap, lang, now = Date.now(), past = false, pay = false) {
  const T = TEXT[lang], f = formatters(lang), V = past ? T.past : T;
  const p = snap.production?.at(-1) ?? null;
  const mix = p && FUELS.map((k) => ({ key: k, mw: p[k], share: (p[k] / p.total) * 100 }));
  const top = mix && [...mix].sort((a, b) => b.mw - a.mw)[0];
  const spot = snap.prices && Object.fromEntries(Object.entries(snap.prices.zones).map(([z, rows]) => [z, rows.find((r) => r.t <= now && now < r.end)?.ore ?? null]));
  const prices = spot && Object.fromEntries(Object.entries(spot).map(([z, v]) => [z, v === null || !pay ? v : withTax(v, now, NORTH_ZONES.has(z))]));
  const usual = !past && spot && snap.usual ? Object.fromEntries(Object.entries(spot).filter(([z, v]) => v !== null && snap.usual.zones[z] !== undefined).map(([z, v]) => [z, T.usual[against(v, snap.usual.zones[z]) + 2]])) : {};
  const sentences = [];
  if (p) sentences.push(T.produced(f.time(p.t), f.power(p.total)));
  if (snap.flows) {
    const net = snap.flows.netExport, sign = Math.sign(net) || 1;
    const most = Object.entries(snap.flows.countries).sort((a, b) => sign * (b[1] - a[1]))[0]?.[0];
    sentences.push((net >= 0 ? V.exporting : V.importing)(f.power(net), T.country[most]));
  }
  const gap = prices?.SE1 != null && prices?.SE4 != null ? (pay ? V.payGap : past ? V.gap : T.priceGap)(f.ore(prices.SE1), f.ore(prices.SE4)) : null;
  const c = snap.carbon?.findLast((r) => r.t <= now) ?? null;
  const carbon = c && T.carbonNow(f.num(c.g), c.forecast);
  const k = snap.cuts;
  const planned = k?.list.filter((o) => o.planned).length;
  const cuts = k && (k.list.length ? T.cutsNow(f.num(k.customers), k.list.length - planned, planned) : T.cutsNone);
  const cutsNote = k && T.cutsNote(new Intl.ListFormat(T.locale).format(k.operators));
  return { carbon, carbonG: c?.g ?? null, carbonForecast: c?.forecast ?? null, cuts, cutsNote, at: p?.t ?? null, total: p?.total ?? null, mix, top: top?.key ?? null, prices, spot, usual, headline: top ? V.headline(T.fuelSubject[top.key], f.pct(top.share)) : [T.title, ''], detail: sentences.join(' '), gap };
}
