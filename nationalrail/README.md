# National Rail Memory

Name stations on a map of the UK, then follow your progress by line or region. The current snapshot includes 3,914 stations, 525 groups and 103,198 railway ways. The game lives at [`/nationalrail`](https://seriaura.com/nationalrail), a public route with `noindex, nofollow`.

## Run locally

From the repository root, use `node tools/serve.cjs` and open [the game](http://127.0.0.1:4173/nationalrail). The station inventory, railway and fallback geography are all committed. CARTO supplies an unlabelled background when available. The game can run with external requests blocked.

For the production path, install dependencies with `npm ci`, run `node tools/build-site.cjs` and start `node tools/serve.cjs --built`. The build automatically generates the smaller browser files under `_site/nationalrail/data/`. No source download or rail data rebuild is needed.

## How the map loads

1. The game preloads station and line data so guessing can start while tracks are still loading. The production file `play.json` includes the parts of route titles to reveal as stations are found.
2. A worker projects the tracks, indexes their bounds and sends SVG paths for visible tiles. The production file `tracks.bin` stores repeated line assignments once and encodes successive coordinates as signed differences in millionths of a degree. Every vertex survives the round trip. Unverified assignments stay grey.
3. Selecting a region fetches just its polygon from the built site. The public source files remain unchanged for downloads, direct previews and fallback. The renderer also works without workers or streaming decompression.

Edit the source JSON or its builders, then rebuild the site. Keep generated files out of version control. The encoder lives in `tools/pack-rail.cjs`, the matching decoder in `nationalrail/tracks.mjs`.

## Verification status

**UK coverage is still under review.** `data/coverage.json` deliberately has `complete: false`. It reconciles the ORR 31 March 2026 mainline list and Translink's 54 Northern Ireland mainline names, and includes later mapped openings. The report records unassigned stations, unmatched source records, coordinate conflicts, source hashes and limitations. `sources.html` exposes the same limitations to players.

Service membership remains incomplete. Identifying the predominant operator requires a licensed timetable and a defined frequency window. OSM relations contain partial and historical services. TfL's National Rail operator feeds contain stale memberships and omit several newer stations. Heritage and miniature inventories need operator-by-operator reconciliation. Some regions for OSM-only stations use the nearest NPTG locality and require boundary verification.

## Rebuilding data

Install project dependencies and run the following commands from the repository root.

```powershell
node tools/fetch-rail-references.cjs
node tools/fetch-rail-data.cjs
node tools/build-rail-basemap.cjs
node tools/build-rail-data.cjs
node tools/verify-rail.cjs
```

Downloads are cached in ignored `.tooling/rail/`. Keep dated snapshots when changing the reference date. The builder uses 2026-11-15 to filter future openings. Review the data before advancing that date, and reject failed or incomplete source queries. `RAIL_OVERPASS` may point to another compatible Overpass endpoint.

`tools/fetch-rail-references.cjs` downloads and parses the pinned ORR ODS and retains the manually transcribed Translink map reference. `data/corrections.json` records source-backed corrections. Track coordinates retain their geographic paths at six decimal places. Minor sidings and industrial tracks become visible at zoom 12.

## Checks

- `node tools/verify-rail.cjs` checks source inventories, matching, ambiguous names, interchange membership, saved progress and every projected coordinate and track style in the production pack.
- `node tools/verify-rail.cjs --browser` exercises the source preview in installed Edge through Playwright, with external tiles blocked.
- `node tools/verify-rail.cjs --browser --built` exercises the current `_site` build and checks that the game loads the compact files and individual region boundaries.

The browser stores progress under `seriaura:nationalrail:v1`. Stable CRS/OSM IDs preserve guesses across data refreshes. The game discards removed IDs when loading. Guesses update all assigned memberships. A reused name in different locations requires a typed region, followed by the full station name or local authority district if the region is also shared. Reset only clears this game's save, after confirmation. No progress is sent to a server.

See `sources.html` for licences, source links, and downloads of the derived database.
