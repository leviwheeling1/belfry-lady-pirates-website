# Lady Pirates highlights

The [Belfry girls varsity basketball archive](https://fan.hudl.com/usa/ky/belfry/organization/21194/belfry-high-school/team/162927/girls-varsity-basketball/video?shared=true) belongs to organization 21194 and team 162927. Only this team's public Share players are supported. The site stores metadata and links. Opening a completed game with a recap loads Hudl’s player above the box score. The player requests muted autoplay unless the visitor has enabled reduced motion or data saver. Hudl may show an ad first. If the browser blocks autoplay, use the player’s Play button. The pinned recap appears first, and visitors can switch between recaps in the same player. Other pages load a player only when a visitor selects a video.

## Add a game or backfill a season

1. Sign in at `/admin`, then open **Highlights**. **Completed games without a recap** includes archived results. Choose a game and paste its official Share link or embed. Confirm that the school permits publication.
2. For a batch, **Download game list** gives you a two-column sheet of missing games. Add the available links in the second column. Copy filled rows and open **Import older highlights**. Paste up to 300 share links, one per line. You can copy two spreadsheet columns with a link and the full game title in either order. A title like `Belfry at Tolsia • Game Recap • Feb 21, 2026` selects the corresponding final. Preview any video, correct selections or skip entries, then save. Titled Share iframes and JSON lists import directly. Duplicate IDs leave existing edits intact.
3. **Pin** puts the clip first in Recent highlights. **Hide** removes it from public pages. Select **No game link** to disable matching. The archive is newest first. Each public clip has a share link at `/highlights/<id>`.
4. If a video stops working, hide it. The browser cannot reliably inspect errors inside another origin's player. Visitors can use **Open on Hudl**. An authorized feed can mark videos private, unavailable or removed. A missing feed entry alone never deletes a video.

Match by opponent and game date against exactly one completed game. Publication date never determines the match. Current results come from the existing schedule. The 29 finals at `/schedule/2025-26` come from [Kentucky Hoops Source](https://www.kentuckyhoopssource.com/kygbk25/team/53042/) via its [open results API](https://www.kentuckyhoopssource.com/data/), event `kygbk25`, team 53042. The prior season stays separate from current statistics.

Two January 2026 listings use the names and dates from the results archive. West Logan is listed as West Logan Christian Academy on January 2. Hudl labels the Knott County Central road recap January 4. Both [Belfry](https://www.kentuckyhoopssource.com/kygbk25/team/53042/) and [Knott County Central](https://kentuckyhoopssource.com/kygbk25/team/53166/) record that game on January 3, a 58–39 win for Knott. The December game was at Belfry.

## Render

Deploy the normal Node service with its existing dedicated `LADY_PIRATES_DB` and admin settings. Keep the existing build and start commands. The server installs the two highlight tables and inserts the verified starters once per ID without replacing edits. The regular migration also installs them. The public cache lasts 30 seconds and editor saves clear it. The site can still serve basketball pages if the video database is offline.

- By default the Render web process checks at startup and every 15 minutes for a due daily run. The database schedules the next run 24 hours after a claim. It imports explicit, unique Hudl Watch links stored in completed schedule entries across seasons. **Sync now** also checks those links. This works without a separate service. [Free web services sleep](https://render.com/docs/free), so an overdue run occurs on wake.
- For a daily run even while the website sleeps, create the **separate** [Render cron job](https://render.com/docs/cronjobs) in `render-highlights.yaml` with the same database. Set `HUDL_SYNC_MODE=cron` on the web service when the job is active. The job runs `npm run sync:highlights -- --now` at 10:00 UTC daily. Render bills at least $1 per month for a cron job.
- For automatic discovery beyond stored team links, configure `HUDL_FEED_URL` and, if needed, `HUDL_FEED_TOKEN` on the web service and any cron job. Use a school-authorized HTTPS metadata endpoint in the format below. Leave both unset until one is available. Keep secrets in Render. A team page URL, login cookie or player URL cannot supply this feed.

[Hudl's terms](https://www.hudl.com/terms) restrict automated access and extraction. No public team discovery API was verified. This integration does not scrape Hudl, follow redirects, download footage, or place ads or sponsor marks inside the player. Keep footage separate from promotions and confirm sharing rights before publishing.

## Optional metadata contract

This is the input format accepted by this site. An approved provider may need to map its fields to this format. Send a JSON object with `organizationId` and `highlights`. Include older items in the first feed response to backfill them. This example uses an existing clip.

```json
{
  "organizationId": 21194,
  "highlights": [
    {
      "source": "https://www.hudl.com/embed/video/2/162927/6b309e7f060a6f04c034f180",
      "title": "Belfry at Floyd Central Highlights",
      "opponent": "Floyd Central",
      "gameDate": "2026-12-21"
    }
  ]
}
```

Send `source`, `embedUrl` or `originalUrl` and a title. A titled Share iframe supplies both. Optional fields include `publishedAt` (ISO date or timestamp), `thumbnailUrl` (HTTPS on vc.hudl.com, static.hudl.com or images.hudl.com), `duration` (seconds) and `views`. For removals, send the existing 24-character `id` with `status` set to `private`, `removed` or `unavailable`. Restore visibility by sending the full public record again. Staff overrides remain in place.

A feed is limited to 2,000 entries, 3 MB and 15 seconds. The server uses a Bearer token if set, supports ETag and 304, honors Retry-After, and stores a sync checkpoint and error for the editor. A failed import keeps the previous library. Concurrent updates use a database lease. Only a valid team player can be embedded.

## Verification

Run `npm run build`, `npm test` and `npm run test:site`. Use `npm run test:highlights:db` only with the dedicated development database. It tests the authenticated API and simulated feed in a temporary transactional schema that rolls back.
