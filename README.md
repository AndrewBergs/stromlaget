# Strömläget

A live map of Sweden's electricity, in Swedish and English.

## Run

    npm install
    npm start        # http://localhost:4650
    npm test

Needs Node 22 or later. Set `PORT` and `SITE_ORIGIN` (for example `https://example.se`) when hosting it.

## History

While the server runs it saves a line every 15 minutes to `data/history/`: link flows, frequency, power cuts and reactor output. No open archive has these, so gaps while it is off cannot be filled later. Past days fetched for replay are kept in `data/cache/`. Set `DATA_DIR` to move both, and `RECORD=0` to turn saving off. When hosting, put `DATA_DIR` on storage that survives a redeploy.

## Hosting for free

Vercel runs the site on its free Hobby plan, for personal, non-commercial use. GitHub saves the history, because Vercel keeps no files.

1. Put this folder in a **public** repository on github.com. Scheduled jobs are free there without a monthly limit.
2. In the repository: Actions, "Save history", Run workflow. It creates the `history` branch.
3. On vercel.com: Add New, Project, import the repository, Deploy. `vercel.json` holds all settings.

What to expect:

- Vercel starts the site when someone visits (`api/index.js`), so the first page after a quiet spell takes a little longer. If the server is slow to answer, returning visitors see their last saved copy meanwhile (`public/sw.js`).
- Every push to `main` goes live. The `history` branch carries its own `vercel.json` that turns publishing off, since it changes 96 times a day.
- GitHub's own timer skips most starts (once in ten hours when measured), so an outside timer starts the job. It sends `POST https://api.github.com/repos/<owner>/<repo>/actions/workflows/history.yml/dispatches` every 15 minutes with the body `{"ref":"main"}` and a fine-grained key that has only Actions: read and write on this repository. The job stops being started when the key expires.
- Frequency has no gaps as long as a job runs each hour.
- Vercel runs the tests while building, and keeps the old version online if one fails. GitHub runs them on every push too.
- The history job opens an issue in the repository when a source has been late or down for about three hours, or when `public/js/price.js` lacks the energy tax two weeks before a new year.
- The map files are rebuilt on the 2nd of each month. A result that looks broken is not published.
- GitHub turns scheduled jobs off in a public repository after 60 days without activity, and sends an email first. Open Actions and enable them again.

The site finds the history through the repository name that Vercel provides. Use `HISTORY_URL` to point it somewhere else. `render.yaml` runs the same site on Render.

## Layout

- `lib/app.js`: answers requests: pages, files, security headers, JSON endpoints
- `server.js`, `api/index.js`: run it as an ordinary server, or on Vercel
- `lib/sources.js`: fetches each source when a visitor needs it and keeps the last good answer
- `lib/history.js`: saves readings and serves past days
- `lib/derive.js`: turns raw data into figures; tested in `test/`
- `lib/pages.js`, `lib/prose.js`: pages and articles
- `public/js/home.js`: the map page; `map.js` draws the map, `labels.js` decides which labels fit, `place.js` and `replay.js` run the panel
- `public/js/dash.js`, `plants.js`, `cuts.js`: one script per page
- `public/js/parts.js`: markup that both the server and the browser write; `combobox.js`, `charts.js` and `i18n.js` (all text) are shared too
- `public/js/town.js`, `towns.js`, `run.js`, `stretch.js`: the pages under `/elpris`, the list of towns, what it costs to run something, and sums over prices
- `public/site.css`: all styles; the rules behind them are in `design-system/stromlaget/MASTER.md`
- `tools/refresh-map.mjs`: downloads and rebuilds the map files in `public/` and `data/plants.json`
- `public/js/count.js`: counts visits with Vercel Web Analytics on the public site, by path only
- `public/sw.js`: keeps a copy of the last visit in the browser
- `tools/save-history.sh`, `tools/check-sources.mjs`: what the GitHub job runs
- `tools/share-images.mjs`: draws the preview pictures without figures, used when prices are missing
- `lib/picture.js`: draws the day's picture with prices, from the layers in `public/share/` that `tools/share-day.mjs` makes. Run that tool again if the map or the words change.

## Before publishing

- Svenska kraftnät, Statnett and Nord Pool UMM are read through undocumented endpoints. Check their terms of reuse.
- Power cuts come from powercut.io, which gathers the grid companies' public maps. Vattenfall Eldistribution and Ellevio state no licence, and Göteborg Energi allows non-commercial use only.
- OKG's reactor figure and Energy-Charts' carbon series are also undocumented endpoints.
- Energy-Charts allows about two requests a minute for each kind of data, so many visitors replaying different days will sometimes be asked to wait.
- Open-Meteo's free tier is for non-commercial use.
- The name has not been checked for trademarks or an available domain.
