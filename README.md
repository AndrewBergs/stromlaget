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

Render runs the site. GitHub saves the history, because files on Render's free plan are lost at every restart.

1. Put this folder in a **public** repository on github.com. Scheduled jobs are free there without a monthly limit.
2. In the repository: Actions, "Save history", Run workflow. It creates the `history` branch.
3. On render.com: New, Blueprint, choose the repository. `render.yaml` holds all settings.

What to expect:

- The site sleeps after 15 minutes without visitors and takes about a minute to wake. Returning visitors see their last saved copy meanwhile (`public/sw.js`). A second outside timer that opens `/icon.svg` every 10 minutes keeps it awake. That uses up to 744 of Render's 750 free hours a month, so it only works for one free service.
- GitHub's own timer skips most starts (once in ten hours when measured), so an outside timer starts the job. It sends `POST https://api.github.com/repos/<owner>/<repo>/actions/workflows/history.yml/dispatches` every 15 minutes with the body `{"ref":"main"}` and a fine-grained key that has only Actions: read and write on this repository. The job stops being started when the key expires.
- Frequency has no gaps as long as a job runs each hour.
- Render runs the tests while building, and keeps the old version online if one fails. GitHub runs them on every push too.
- The history job opens an issue in the repository when a source has been late or down for about three hours, or when `public/js/price.js` lacks the energy tax two weeks before a new year.
- The map files are rebuilt on the 2nd of each month. A result that looks broken is not published.
- GitHub turns scheduled jobs off in a public repository after 60 days without activity, and sends an email first. Open Actions and enable them again.

`RECORD=0` is set on Render so that only GitHub saves readings. The site finds the history through `RENDER_GIT_REPO_SLUG`, which Render sets. Use `HISTORY_URL` to point it somewhere else.

## Layout

- `server.js`: web server, security headers, JSON endpoints
- `lib/sources.js`: fetches each source when a visitor needs it and keeps the last good answer
- `lib/history.js`: saves readings and serves past days
- `lib/derive.js`: turns raw data into figures; tested in `test/`
- `lib/pages.js`, `lib/prose.js`: pages and articles
- `public/js/`: map, charts and shared text (`i18n.js`)
- `tools/refresh-map.mjs`: downloads and rebuilds the map files in `public/` and `data/plants.json`
- `public/sw.js`: keeps a copy of the last visit in the browser
- `tools/save-history.sh`, `tools/check-sources.mjs`: what the GitHub job runs
- `tools/share-images.mjs`: draws the preview pictures for shared links

## Before publishing

- Svenska kraftnät, Statnett and Nord Pool UMM are read through undocumented endpoints. Check their terms of reuse.
- Power cuts come from powercut.io, which gathers the grid companies' public maps. Vattenfall Eldistribution and Ellevio state no licence, and Göteborg Energi allows non-commercial use only.
- OKG's reactor figure and Energy-Charts' carbon series are also undocumented endpoints.
- Energy-Charts allows about two requests a minute for each kind of data, so many visitors replaying different days will sometimes be asked to wait.
- Open-Meteo's free tier is for non-commercial use.
- The name has not been checked for trademarks or an available domain.
