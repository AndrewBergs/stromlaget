export const ARTICLE = {
  sv: {
    title: 'Snitten: därför kostar elen olika i norr och söder',
    desc: 'Sverige har fyra elområden. Gränserna mellan dem går där ledningarna inte alltid räcker till.',
    html: `<p class="lead">Mycket av Sveriges vattenkraft finns i norr. De flesta som använder elen bor i söder. Däremellan går ledningarna, och ibland räcker de inte till.</p>
<h2>Fyra elområden</h2>
<p>Sedan den 1 november 2011 är Sverige delat i fyra elområden: Luleå (SE1), Sundsvall (SE2), Stockholm (SE3) och Malmö (SE4). Gränserna följer inte län eller kommuner. De går där elnätet har sina trånga passager, som kallas snitt.</p>
<h2>Vad ett snitt är</h2>
<p>Ett snitt är ett tänkt streck tvärs över alla stamledningar mellan två delar av landet. Snitt 1 ligger mellan SE1 och SE2, snitt 2 mellan SE2 och SE3 och snitt 4 mellan SE3 och SE4. Summan av det som går genom ledningarna är flödet genom snittet.</p>
<p>På kartan visas de tre flödena som ljuspunkter som rör sig längs ledningarna vid gränsen. Siffran bredvid är uppmätt. Hur flödet fördelas mellan ledningarna är förenklat: punkterna delas lika.</p>
<h2>Så påverkas priset</h2>
<p>Elpriset sätts per elområde på en gemensam europeisk marknad. Om ledningarna räcker till blir priset detsamma på båda sidor av snittet. När handeln vill skicka mer el än ledningarna klarar stannar en del av den billiga elen kvar i norr. Då sjunker priset där, och söder om snittet behövs dyrare el från andra kraftverk eller från grannländerna.</p>
<p>Därför kan samma kilowattimme kosta flera gånger mer i Malmö än i Luleå. Priserna för varje kvart i dag finns under <a href="/oversikt#c-price">Översikt</a>.</p>
<h2>Vad som kan ändra det</h2>
<p>Två saker minskar skillnaden: fler ledningar genom snitten, eller mer produktion söder om dem. Svenska kraftnät bygger ut stamnätet i nord-sydlig riktning, men en ny stamledning tar många år att få på plats.</p>`,
  },
  en: {
    title: 'Why power costs more in southern Sweden',
    desc: 'Sweden has four price areas. The borders between them run where the power lines cannot always carry enough.',
    html: `<p class="lead">Much of Sweden’s hydropower is in the north. Most of the people who use it live in the south. The lines in between cannot always carry enough.</p>
<h2>Four price areas</h2>
<p>Since 1 November 2011 Sweden has been split into four price areas: Luleå (SE1), Sundsvall (SE2), Stockholm (SE3) and Malmö (SE4). The borders do not follow counties. They run through the narrow passages of the grid, which Swedish engineers call <span lang="sv">“snitt”</span>, or cuts.</p>
<h2>What a cut is</h2>
<p>A cut is an imagined stroke across every transmission line between two parts of the country. Cut 1 lies between SE1 and SE2, cut 2 between SE2 and SE3, and cut 4 between SE3 and SE4. Add up what each line carries and you have the flow through the cut.</p>
<p>The map shows the three flows as points of light moving along the lines at each border. The number beside them is measured. How the flow divides between the lines is simplified: the points are shared equally.</p>
<h2>What it does to the price</h2>
<p>Power is priced by area on a shared European market. If the lines can carry enough, the price is the same on both sides of a cut. When the market wants to send more than the lines can take, some of the cheap power stays in the north. The price falls there, and south of the cut dearer power is needed from other plants or from neighbouring countries.</p>
<p>That is how one kilowatt-hour can cost several times more in Malmö than in Luleå. Today’s prices for every quarter of an hour are in the <a href="/en/oversikt#c-price">Overview</a>.</p>
<h2>What could change it</h2>
<p>Two things narrow the gap: more lines through the cuts, or more production south of them. Svenska kraftnät is expanding the north–south grid, but a new transmission line takes many years.</p>`,
  },
};

const credits = (t) => `<ul>
<li><a href="https://www.svk.se/om-kraftsystemet/kontrollrummet/">Svenska kraftnät, Kontrollrummet</a>: ${t[0]}</li>
<li><a href="https://driftsdata.statnett.no/">Statnett, driftsdata</a>: ${t[1]}</li>
<li><a href="https://www.elprisetjustnu.se/">Elpriset just nu.se</a>: ${t[2]}</li>
<li><a href="https://umm.nordpoolgroup.com/">Nord Pool UMM</a>: ${t[3]}</li>
<li><a href="https://www.okg.se/">OKG</a>: ${t[8]}</li>
<li><a href="https://www.energy-charts.info/">Energy-Charts</a>, CC BY 4.0: ${t[9]}</li>
<li><a href="https://powercut.io/se/">powercut.io</a>: ${t[10]}</li>
<li><a href="https://opendata.esett.com/">eSett</a>: ${t[12]}</li>
<li><a href="https://www.geonames.org/">GeoNames</a>, CC BY 4.0: ${t[13]}</li>
<li><a href="https://open-meteo.com/">Open-Meteo</a>, CC BY 4.0: ${t[4]}</li>
<li>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, ODbL: ${t[5]}</li>
<li><a href="https://openfreemap.org">OpenFreeMap</a>, © <a href="https://www.openmaptiles.org/">OpenMapTiles</a>: ${t[11]}</li>
<li><a href="https://github.com/EnergieID/entsoe-py">entsoe-py</a>, MIT: ${t[6]}</li>
<li><a href="https://www.naturalearthdata.com/">Natural Earth</a>: ${t[7]}</li></ul>`;

export const ABOUT = {
  sv: {
    title: 'Om Strömläget',
    desc: 'Vad som är uppmätt, vad som är förenklat och vad som saknas.',
    html: `<p class="lead">Strömläget visar Sveriges el: var den görs, vart den går och vad den kostar.</p>
<h2>Uppmätt</h2>
<p><b>Produktion per kraftslag</b> kommer från Svenska kraftnät, en siffra per kvart, ofta en halvtimme till en och en halv timme efteråt. Svarar de inte används Energy-Charts, som släpar några timmar. <b>Flöden</b> till grannländerna och mellan elområdena kommer från Statnett och uppdateras varje minut. <b>Frekvensen</b> är Nordens gemensamma, också från Statnett. <b>Oskarshamn 3</b> redovisas av ägaren OKG.</p>
<p><b>Koldioxid</b> kommer från Energy-Charts (Fraunhofer ISE). Uppmätta värden släpar ett par timmar, så siffran för just nu är oftast en prognos.</p>
<p>Varje siffra visar när den är uppmätt. Förbrukningen kommer en timme i taget och är ofta upp till två timmar gammal. <b>Försenad</b> står det när produktionen är äldre än 90 minuter, förbrukning och utbyte 150, flöden 15, frekvens 5 och strömavbrott 45.</p>
<h2>Rättat</h2>
<p>Svenska kraftnät publicerar produktionen innan värdena från utlandsförbindelserna har kommit in. Tills dess blir förbrukningen flera gigawatt för hög. De kvarterna känns igen på att utbytet står nästan stilla kring noll, och visas inte i förbrukning och utbyte. Nettot ”just nu” räknas i stället ihop från flödet i varje förbindelse.</p>
<p>I Statnetts data har två förbindelser, till Litauen och till Själland, omvänt tecken jämfört med de andra. Vi vänder dem. Den 16 december 2026 låg summan då nära Svenska kraftnäts eget netto en timme tidigare. Utan rättningen blev den omkring 3 gigawatt för låg.</p>
<h2>Beräknat</h2>
<p><b>Forsmark och Ringhals</b>: vi tar kärnkraftens uppmätta summa, drar bort Oskarshamn 3 och får vad de två ger tillsammans. När alla reaktorer i drift går nära full effekt delar vi summan mellan verken. Annars visar vi bara summan. Vattenfall visar exakta siffror per reaktor på <a href="https://karnkraft.vattenfall.se/forsmark/produktion/">sin egen sida</a>.</p>
<h2>Förenklat</h2>
<p>Ljuspunkterna på kartan följer riktiga ledningar vid gränserna mellan elområden, men flödet delas lika mellan dem. Förbindelserna till utlandet är ritade ungefär där de går.</p>
<h2>Spela upp</h2>
<p>Du kan spela upp varje dag sedan den 1 november 2022. Produktion och utbyte per land kommer då från Energy-Charts och priser från Elpriset just nu. Flödet genom varje förbindelse och mellan elområdena, frekvensen och strömavbrotten finns inte i något öppet arkiv. Dem sparar vi själva ungefär var femtonde minut sedan den 16 december 2026. Saknas något står det så. Kraftverken visas med full effekt, eftersom gamla avbrott inte ingår.</p>
<h2>Produktion per elområde</h2>
<p>Siffrorna kommer från eSett, som räknar av elmarknaden i Norden. Kärnkraft och vattenkraft stämmer väl med Energy-Charts. Vindkraften låg 5 respektive 21 procent lägre två dygn vi jämförde i december 2026.</p>
<h2>Saknas</h2>
<p><b>Produktionen i vatten-, vind- och värmekraftverk</b>, ett och ett, har vi inte hittat öppet i realtid. Där visar kartan effekten, och vad som är anmält ur drift hos Nord Pool. Enskilda vindkraftverk visas när du zoomar in, men inte om de snurrar. Anmälningarna kopplas till kraftverk via namnet, så någon kan saknas. <b>Solkraft</b> redovisas inte för sig av Svenska kraftnät.</p>
<p><b>Bortkopplad vindkraft</b> visas inte. Vi har inte hittat någon öppen källa för hur mycket vindkraft som dras ned just nu.</p>
<p><b>Strömavbrott</b> saknas för E.ON och de flesta mindre nätbolag. Platserna är avrundade till ungefär en kilometer.</p>
<h2>Priser</h2>
<p>Spotpris per kvart, utan skatt, moms, påslag och elnätsavgift. Med <b>energiskatt och moms</b> lägger vi till årets energiskatt enligt <a href="https://www.skatteverket.se/foretag/skatterochavdrag/punktskatter/energiskatter/skattpael">Skatteverket</a> och sedan 25 procent moms på summan. I Norrbotten, Västerbotten, Jämtland och nio kommuner till är skatten 9,6 öre lägre före moms. Elhandelns påslag och elnätsavgiften tillkommer alltid.</p>
<p><b>Snittet</b> är medelpriset i elområdet de senaste 30 hela dygnen. Skillnader under 10 öre eller 15 procent kallar vi ”ungefär som snittet”. Från 50 procent heter det ”mycket”. Kartans färger följer i stället priset självt, med fasta gränser vid 50, 100, 200 och 300 öre, så att olika dagar går att jämföra.</p>
<p><b>Vad det kostar att köra</b> något är en uppskattning: elpriset med energiskatt och moms gånger den el du anger, jämnt fördelad över tiden. Förvalen är ungefärliga, så kolla gärna din egen maskin. Elnätsavgift och elhandelns påslag tillkommer.</p>
<h2>Integritet</h2>
<p>Inga kakor. Vi räknar besök med Vercel, som också driver sidan. Då sparas vilken sida du öppnar, tidpunkten, var du kom ifrån, ungefärlig ort, webbläsare och typ av enhet. Vercel känner igen ett besök i högst 24 timmar och kopplar det inte till dig som person. Orter och sökningar du skriver skickas aldrig med. Ber din webbläsare om det med Global Privacy Control räknas du inte alls.</p>
<p>Orten du skriver under Din ort stannar i din webbläsare, som minns den tills du väljer Glöm orten. Delar du en länk till orten ligger namnet i länken. Webbläsaren sparar också dina val för pris och vad du vill köra, och en kopia av sidorna du öppnat, så att de kan visas direkt när vår server sover. När du spelar upp en dag hämtas den från vår server. När du zoomar in på kartan hämtar din webbläsare gatukartan från OpenFreeMap, som då ser din IP-adress och vilken del av kartan du tittar på. I övrigt görs inga anrop till andra.</p>
<h2>Källor</h2>
${credits(['produktion och förbrukning', 'flöden och frekvens', 'spotpriser från ENTSO-E', 'avbrott i kraftverk', 'vind på 100 meters höjd', 'kraftledningar, kraftverk och vindkraftverk', 'elområdenas gränser', 'land och sjöar', 'Oskarshamn 3', 'koldioxid och tidigare dagar', 'strömavbrott från Vattenfall Eldistribution, Ellevio, Mälarenergi, Öresundskraft, Skellefteå Kraft och Göteborg Energi', 'gator, hus och ortnamn', 'produktion per elområde', 'orter och postnummer'])}`,
  },
  en: {
    title: 'About Strömläget',
    desc: 'What is measured, what is simplified and what is missing.',
    html: `<p class="lead">Strömläget, roughly “the state of the current”, shows Sweden’s electricity: where it is made, where it goes and what it costs.</p>
<h2>Measured</h2>
<p><b>Production by source</b> comes from Svenska kraftnät, the Swedish grid operator: one figure per quarter of an hour, often 30 to 90 minutes late. If they do not answer, we use Energy-Charts, which runs a few hours late. <b>Flows</b> to neighbouring countries and between price areas come from Statnett, the Norwegian operator, every minute. <b>Frequency</b> is shared by the Nordic grid and also comes from Statnett. <b>Oskarshamn 3</b> is reported by its owner, OKG.</p>
<p><b>Carbon</b> comes from Energy-Charts (Fraunhofer ISE). Actual values run a couple of hours late, so the figure for right now is usually a forecast.</p>
<p>Every figure says when it was measured. Consumption arrives an hour at a time and is often up to two hours old. A figure is marked <b>Delayed</b> when production is older than 90 minutes, consumption and exchange 150, flows 15, frequency 5 and power cuts 45.</p>
<h2>Corrected</h2>
<p>Svenska kraftnät publishes production before readings from the cross-border links have arrived. Until they do, consumption reads several gigawatts too high. Those quarters show an exchange that hardly moves from about zero, and are left out of consumption and exchange. The net figure for “right now” is added up from the flow on each link instead.</p>
<p>In Statnett’s data two links, to Lithuania and to eastern Denmark, have the opposite sign to the rest. We turn them round. On 16 December 2026 that put the total close to Svenska kraftnät’s own net figure from an hour earlier. Uncorrected, it came out about 3 gigawatts too low.</p>
<h2>Calculated</h2>
<p><b>Forsmark and Ringhals</b>: we take the metered nuclear total, subtract Oskarshamn 3 and get what the two make together. When every reactor in service runs near full power, we share the sum between the plants. Otherwise we show only the sum. Vattenfall shows exact figures per reactor on <a href="https://karnkraft.vattenfall.se/forsmark/produktion/">its own page</a>.</p>
<h2>Simplified</h2>
<p>The points of light follow real power lines at the borders between price areas, but the flow is shared equally between them. Links to other countries are drawn roughly where they run.</p>
<h2>Replay</h2>
<p>You can replay any day since 1 November 2022. Production and exchange by country then come from Energy-Charts, and prices from Elpriset just nu. The flow through each link and between price areas, the frequency and the power cuts are in no open archive. We have saved those ourselves, about every 15 minutes, since 16 December 2026. Where something is missing, it says so. Plants are shown at full capacity, because old outages are not included.</p>
<h2>Production by price area</h2>
<p>These figures come from eSett, which settles the Nordic power market. Nuclear and hydro agree closely with Energy-Charts. Wind was 5 and 21 per cent lower on the two days we compared in December 2026.</p>
<h2>Missing</h2>
<p><b>The output of each hydro, wind and thermal plant</b> is something we have not found openly published live. For those the map shows capacity, and what has been reported out of service to Nord Pool. Single wind turbines appear as you zoom in, but not whether they are turning. Reports are matched to plants by name, so one can be missed. <b>Solar</b> is not listed separately by Svenska kraftnät.</p>
<p><b>Curtailed wind</b> is not shown. We have not found an open source for how much wind power is being turned down right now.</p>
<p><b>Power cuts</b> are missing for E.ON and most smaller grid companies. Positions are rounded to about one kilometre.</p>
<h2>Prices</h2>
<p>Spot price per quarter of an hour, before tax, VAT, supplier markup and grid fees. <b>With energy tax and VAT</b> adds this year’s energy tax, from <a href="https://www.skatteverket.se/foretag/skatterochavdrag/punktskatter/energiskatter/skattpael">the Swedish Tax Agency</a>, and then 25 per cent VAT on the sum. In Norrbotten, Västerbotten, Jämtland and nine more municipalities the tax is 9.6 öre lower before VAT. Supplier markup and grid fees always come on top.</p>
<p><b>The average</b> is the mean price in the area over the last 30 full days. We call differences under 10 öre or 15 per cent “about average”. From 50 per cent it says “far”. The colours on the map follow the price itself instead, with fixed limits at 50, 100, 200 and 300 öre, so that days can be compared.</p>
<p><b>What it costs to run something</b> is an estimate: the price with energy tax and VAT times the power you enter, spread evenly over the time. The suggested values are rough, so check your own machine. Grid fees and supplier markup come on top.</p>
<h2>Privacy</h2>
<p>No cookies. We count visits with Vercel, which also runs the site. It stores which page you open, the time, where you came from, your approximate town, your browser and the type of device. Vercel recognises a visit for at most 24 hours and does not tie it to you as a person. Places and searches you type are never sent along. If your browser asks for it with Global Privacy Control, you are not counted at all.</p>
<p>The place you enter under Your area stays in your browser, which remembers it until you choose Forget this place. If you share a link to the place, its name is in the link. Your browser also keeps your choices of price and what to run, and a copy of the pages you have opened, so they can be shown at once while our server is asleep. A day you replay is fetched from our server. When you zoom in on the map, your browser fetches the street map from OpenFreeMap, which then sees your IP address and which part of the map you are viewing. There are no other calls to anyone else.</p>
<h2>Sources</h2>
${credits(['production and consumption', 'flows and frequency', 'spot prices from ENTSO-E', 'plant outages', 'wind at 100 metres', 'power lines, plants and wind turbines', 'price area borders', 'land and lakes', 'Oskarshamn 3', 'carbon and past days', 'power cuts from Vattenfall Eldistribution, Ellevio, Mälarenergi, Öresundskraft, Skellefteå Kraft and Göteborg Energi', 'streets, buildings and place names', 'production by price area', 'places and postcodes'])}`,
  },
};
