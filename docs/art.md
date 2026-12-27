# Team artwork

The live website features game photography by Makaylin Meade Photography and headshots by Ray Justice Photography. This repository excludes the photos, cutouts, coach portrait and photographic wallpapers.

On Render, [photo preparation](../scripts/render-photos.mjs) runs at the start of `npm run build`. It reads the 42 approved web exports from Belfry’s `lp_media` table using the existing pooled connection. Each media ID is the first 32 hex characters of the file’s SHA-256 digest as a UUID. The build checks every complete digest against [the manifest](../src/lib/site-photos.json) before serving the files. A missing or mismatched file stops the build. The server serves the resulting local images for the whole release. Replacing an export changes its browser URL.

For an artwork change, register only the approved web copy in Belfry’s media store, update its manifest entry and rebuild. Keep the game and studio credits attached to their respective images.

For local development, the [preview script](../scripts/preview-art.mjs) uses the team's jersey template, crest, lettering and court artwork. It reads player names and numbers from the saved season and creates the image sizes used on the homepage, roster, profile pages and share cards. It runs during `npm ci`, leaves existing files alone and never downloads photographs.

The [lineup](../src/lib/photo-set.json) matches each player by season and roster ID. The ordering controls the homepage rotation. The opening player changes at midnight in Kentucky. Players without a matching entry get a jersey on the roster.

Generated graphics and site-only media paths are ignored by Git. Use only photos you have permission to publish. Keep original files outside the web root.
