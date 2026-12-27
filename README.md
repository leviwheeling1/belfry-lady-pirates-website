# Belfry Lady Pirates

[Visit the team website](https://belfry-lady-pirates.leviwheeling.chatgpt.site/) · [Program history and sources](docs/history.md)

Girls basketball at Belfry High School in Belfry, Kentucky. The site covers the schedule, scores, individual game reports, player profiles, season stats and six regional championship teams. Dr. Tiffany Todd Duncan sponsors the site.

## Run locally

Use Node.js 24.14 or a later 24.x release.

```sh
npm ci
npm run build
npm start
```

Open [localhost:4321](http://localhost:4321/). For development, use `npm run dev` after installing packages.

The preview uses the bundled 2026–27 season data and generates [jersey artwork](docs/art.md) locally during installation. No accounts or credentials are needed. If you installed with scripts disabled, run `npm run prepare` once before building.

## Render

Use the [web service settings](render.yaml) on branch `main`. Set `LADY_PIRATES_DB` to the dedicated production pool URL in Render and configure `LP_ADMIN_PASSWORD` and `LP_SESSION_SECRET` there. Keep `ARBITER_FETCH_ENABLED=false` while the existing score feed runs separately. The service reads the shared scores and roster directly from PostgreSQL. Keep the migration URL off the web service.

On Render, the build checks and installs the team photographs from the dedicated media store before Vite bundles the site. No separate photography credentials are required. The server checks the exact pooled hostname against a stored fingerprint before opening a connection. It also checks the account and database and requires TLS verification. A missing local `.env` is expected when Render supplies the variables.

## Checks

```sh
npm test
npm run build
npm run test:site
```

The site checks start a temporary server and verify the pages, linked assets, player cards and score graphics.

## How it works

- React and TypeScript render the pages on the server and hydrate them in the browser. Vite builds both bundles.
- The [season feed](server/feed.mjs) combines published results with editor corrections. [Source adapters](server/open-feed.mjs) handle schedule, roster and game updates.
- The Express editor uses PostgreSQL. For an independent deployment, configure your own dedicated database hosts in [server/db.mjs](server/db.mjs), use the variables in [.env.example](.env.example) locally and run `npm run migrate` against your database. The editor stays disabled in the standalone preview.
- The live site and its score updates run separately. The [example workflow](docs/season.example.yml) is inactive. A separate Sites deployment needs its own project, storage, sync credentials, HTTPS origin and database host in [scripts/sync.mjs](scripts/sync.mjs). Publishing this repository does not change the live site.

Game photography by Makaylin Meade Photography. Headshots by Ray Justice Photography. The [deployment manifest](src/lib/site-photos.json) contains file paths and checksums. The original albums and photo files stay outside this repository.
