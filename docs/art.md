# Team artwork

The live website features game photography by Makaylin Meade Photography and headshots by Ray Justice Photography. This repository excludes the photos, cutouts, coach portrait and photographic wallpapers.

The [preview script](../scripts/preview-art.mjs) uses the team's jersey template, crest, lettering and court artwork. It reads player names and numbers from the saved season and creates the image sizes used on the homepage, roster, profile pages and share cards. It runs during `npm ci`, leaves existing files alone and never downloads photographs.

The [lineup](../src/lib/photo-set.json) matches each player by season and roster ID. The ordering controls the homepage rotation. The opening player changes at midnight in Kentucky. Players without a matching entry get a jersey on the roster.

Generated graphics and site-only media paths are ignored by Git. Use only photos you have permission to publish. Keep original files outside the web root.
