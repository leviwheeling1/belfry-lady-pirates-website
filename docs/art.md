# Team artwork

Makaylin Meade Photography took the game photos and Ray Justice Photography supplied ten studio portraits. Arionna Smith’s separately supplied headshot appears in the homepage rotation, roster, player card and wallpapers. This repository excludes the photos, cutouts, coach portraits and photographic wallpapers.

On Render, [photo preparation](../scripts/render-photos.mjs) runs at the start of `npm run build`. It reads the approved web exports from Belfry’s `lp_media` table using the existing pooled connection. Each media ID is the first 32 hex characters of the file’s SHA-256 digest as a UUID. The build checks every complete digest against [the manifest](../src/lib/site-photos.json) before serving the files. A missing or mismatched file stops the build. The server serves the resulting local images for the whole release. Replacing an export changes its browser URL.

For an artwork change, register only the approved web copy in Belfry’s media store, update its manifest entry and rebuild. Keep the game and studio credits attached to their respective images.

For local development, the [preview script](../scripts/preview-art.mjs) uses the team's jersey template, crest, lettering and court artwork. It reads player names and numbers from the saved season and creates the image sizes used on the homepage, roster, profile pages and share cards. It runs during `npm ci`, leaves existing files alone and never downloads photographs.

The [photo list](../src/lib/photo-set.json) matches each player by season and roster ID. The player list controls the homepage rotation. The opening player changes at midnight in Kentucky. Players without a matching entry get a jersey on the roster.

The `teamLineup` order controls the [team banners](../scripts/team-lineup.py) and [wallpapers](../scripts/wallpapers.py). Rebuild both sizes and the roster thumbnail after changing the lineup or a portrait. Each team wallpaper uses all eleven headshots once.

Generated graphics and site-only media paths are ignored by Git. Use only photos you have permission to publish. Keep original files outside the web root.
