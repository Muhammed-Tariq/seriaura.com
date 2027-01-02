# Seriaura

[seriaura.com](https://www.seriaura.com/) is a personal site with a photo collage, essays, countdowns, a brand manual and a [National Rail memory game](nationalrail/README.md). It runs as plain HTML, CSS and JavaScript. Vercel builds a smaller copy for visitors and serves the latest public Substack posts alongside the saved archive.

**To preview an edit**, run `node tools/serve.cjs` from the repository root and open [localhost on port 4173](http://127.0.0.1:4173/). The source preview only needs Node. Refresh the page after saving.

## Build and preview

Use Node 24 with npm. Stop the source server with Ctrl+C before starting the built preview on the same port.

```sh
npm ci
npm run build
npm run preview
```

`npm start` runs the source server. If dependencies are already installed, you can also use `node tools/build-site.cjs` and `node tools/serve.cjs --built` directly. `npm run build` recreates `_site/` from scratch, so keep hand edits in the source files. It works offline once dependencies are installed. It creates smaller image variants, packs the rail data, minifies and groups scripts and styles, and stamps the footer with the Git revision date. Full-resolution photos remain available for zooming. Leave `node_modules/`, `_site/` and `.preview-refresh/` out of Git.

## Where to edit

| Change | Source |
| --- | --- |
| Home, Musings and Thousings | [index.html](index.html) for prose, [style.css](style.css) and [mediaqueries.css](mediaqueries.css) for layout |
| Current month and archive | `#now-copy` in Home and [now-archive.json](now-archive.json) |
| Polaroids, dates and event films | [content.js](content.js), [event media notes](assets/events/README.md) |
| Vibes gallery | [vibes/content.js](vibes/content.js) and [vibes/vibes.js](vibes/vibes.js) |
| Year in Review | [2026](2026/index.html) and the earlier year folders, [viewer and artwork](assets/reviews/) |
| Ribbon, text background and article arcs | [assets/text-art.txt](assets/text-art.txt), shared through [entrance.js](entrance.js) |
| Navigation and footer | [sidebar.js](sidebar.js), [footer.js](footer.js) and [icon credits](assets/icons/README.md) |
| Options and return links | [site-options.js](site-options.js), [options-window.js](options-window.js), [site-options.css](site-options.css) and [layout-choices.css](layout-choices.css) |
| Brand manual and audio | [brand-guidelines/](brand-guidelines/), [pronunciation.js](pronunciation.js) and [audio sources](assets/brand/audio-sources.md) |
| Writings template and live feed | [tools/sync-substack.cjs](tools/sync-substack.cjs) and [api/writings.mjs](api/writings.mjs) |
| Rail data, coverage and rebuilds | [National Rail guide](nationalrail/README.md) |

### Home and notes

`/home`, `/musings`, `/thousings` and `/writings` are sections of one document. Keep their IDs stable so direct links, history and the sidebar flower agree. `/vibing` redirects to `/vibes`.

For a monthly update, change the contents of `#now-copy` and set `data-month` to `YYYY-MM`. Add the same entry at the start of `now-archive.json` with `month`, `recordedOn` (`YYYY-MM-DD`) and `html`. Keep the older entries.

Put a footnote immediately after the text it explains. Numbering follows reading order. Templates accept normal HTML, including links and lists.

```html
A claim worth qualifying<sup data-footnote><template>
  This is the qualification. <em>Possibly.</em>
</template></sup>
```

### Photographs and type

- Put the original in `assets/photos/` and add its `id`, `src`, `alt`, frame `width` and `height`, and `rotation` in degrees to `siteContent.polaroids`. Use `gallery: 'opening'` for the collage or `'closing'` for the portraits beside Writings. A higher `layer` brings a frame forward.
- To move a frame, find its selector, such as `[data-photo="sunset"]`. Adjust `--collage-x` and `--collage-y` in `style.css` and `--compact-x` and `--compact-y` in `mediaqueries.css`. Check both sides of 1100 px.
- Use `crop: '50% 35%'` for a focal point or `cropBox: [10, 15, 80, 70]` for a rectangle measured from the left and top, then width and height, all in percentages. Use `quarterTurn: -1` on its own to rotate an image anticlockwise.
- For Vibes, use orientation-corrected image dimensions and descriptive alt text. Matching `group` values keep related images together when the gallery shuffles.
- Sentient sets the prose, Space Grotesk the controls and figures, Source Code Pro the text art, and IBM Plex Mono the pronunciations. Keep font licences with their files.

### Year in Review

The routes `/2024`, `/2025` and `/2026` open directly on a collage. Direct visits and **Replay** reveal the lettering alone through slanted flashes. Once the lettering turns from white to colour, the seven hearts fly in from above and settle into place. Selecting another year keeps the current picture in place until the next artwork loads, then morphs the lettering and hearts. Browser Back and Forward work across years.

Hover over, focus or tap **About this collage** to read the year's note. Escape dismisses the note first. [info.js](assets/reviews/info.js) stores the text and creation times. The age at creation stays fixed and the current age updates while the note is visible. Both use the same UTC birthday intervals as the main clock.

Zoom unlocks when the opening finishes or you skip it. Click or tap to look closer, scroll or pinch to zoom, and drag either the print or the small overview to pan. Use **+**, **−**, the **arrow keys**, **0** to fit, **F** for full screen, **R** to replay and **Escape** to skip or return. **P** switches between the moving artwork and a still print. Reduced motion opens the still print immediately.

Run `npm run preview:reviews` for local file previews. Open `.preview-refresh/year-in-review/2026.html` directly. Keep the generated files together in the checkout so the viewer can load the other years and full-size downloads. These copies use a query parameter for year changes because browsers prevent switching file paths in place. The site uses each year's own URL.

The build bundles the viewer into one module. File previews pair each HTML page with a local `YYYY-art.js` file. The opening loads the print and logo first, then requests each group of moving textures in cue order. The viewer stops redrawing the animation layer when the visible area contains only still artwork.

Each `assets/reviews/<year>/review.png` is a full-resolution web and download copy with the duplicate title removed. The heading above the print uses `title.svg`, with Nexa Heavy outlines and the gradient from that year's artwork. The 2024 title uses lighter blues for contrast on the dark page. Keep the originals, intermediate files and PSDs outside the published tree. The 1080p opening uses the finished artwork. The moving details below have their own small image sheets.

- `wordmark.webp` and `sky.webp` provide the lettering and the sky behind the moving pieces. The seven 64 px slots in each row of `hearts.webp` share the annual print’s silhouettes. The top row holds their printed colours and the bottom row uses the grey borders and faces of the site's white logo.
- `cuts.webp` is a lossless index map. Red + 256 × green selects a piece, starting at 1. Blue selects an optional backing colour for overlapping pieces.
- `motion.json` lists each piece as `[x, y, width, height, startMs, durationMs, motion]` in the 1920 × 1080 presentation. The 20 Collage-ception enlargements also have an anchor X and Y. Each wordmark is followed by its seven hearts. The paired stroke points in `logo` describe the lettering contours in the same order across years.
- The 2026 `quiet.webp` includes the original photo behind DIAGNOSED and the layers beneath the cross and hollow stars. The caption and stars share one pulse. `lights.webp` contains masks for six race times, the beams, total distance and Mockfish grade.
- `objectives.webp` supplies the foreground and background of The Gap Year and its 52 floating notes. Each `cards` entry in `motion.json` is `[x, y, width, height, sheetX, sheetY, depth, page, left, top]` in print coordinates. Depths 0, 1 and 2 correspond to the back, middle and front. The last three fields locate the four-times-larger artwork in `cards/` for close-ups. Draw the logo glow over all three layers.
- `orbit.webp` and `spiral.js` draw the gold arrow and the text helix. `impact.webp` contains the [Impact First](https://www.impactfirst.org.uk/) artwork and the background under it. `impact.js` animates 152 fragments defined in `motion.json` and a rotating asteroid from `meteor.webp`.
- `inlays.webp` holds the A-level, Arb Research and FABRIC highlights, the ribbon alphabet and the mask for the running routes. `inlays.js` follows the upper curve of the homepage ribbon and fades the eight lines of type at the edges. `sheen.js` draws the moving highlights together. The higher-resolution `letter-light.webp` masks are only needed at close range.
- The timeline shapes in `motion.json` follow the original red outline and blue and green Bézier paths. `outlines.webp` restores the thin strips behind them so they can move without leaving a second edge.
- `albums.webp` holds the 36 Liquicity sleeves in print order, four 256 px squares per row. The first pass preserves their positions. The continuing loop uses 32 detailed covers so the remaining miniatures stay at the far end. `emblem.webp` holds the fixed emblem and shadow. The two flags in `ribbons.webp` have separate backgrounds and transparent fabric. At close range, `ribbons-hd.webp` supplies double-resolution fabric. Blend the moving edge back into the fixed emblem.
- The paths in `motion.json` follow the arrows and rifts at full resolution. Negative x coordinates flag points obscured by other elements. `ink.webp` confines the moving light to the visible marks, including the individual dashes and fine cracks in the rifts. Path 440 runs from the timetable through the dashes and fork to The Gap Year in one direction. The `crossings` entries assign separate masks to each stroke where paths meet.
- The 2026 Oxford card runs the site's live `time.js` and rolling digits inside a noninteractive frame. `minute.js` repeats the final minute with one second at zero. `oxford.mp4` is a small silent version of the existing film and `window.webp` places the original green rings over it.
- `mockfish.mp4` is a silent crop of the portfolio game. Both insets follow the print in `insets.js`. Keep the video element at its native 900 × 762 and scale it with the camera to preserve detail in WebKit. The still image stays underneath if playback is unavailable.
- Keep the index map, timings, wordmark and overview together when changing the art. Re-encoding the index map with lossy compression breaks the cutouts. Run `node tools/review-tiles.cjs 2026` after updating that year's print and opening assets. Omit the year to regenerate all three sets.

#### Zoom detail

The viewer prepares `focus.webp` at 3840 px during the opening on fast connections. It prioritises the closest 960 px WebP tiles as the camera moves. Each tile has a two-pixel overlap. The build adds lossless PNG tiles for viewing near native size. The download link always points to the full PNG.

At deep zoom, `lens/` adds a 2× pass over the finished print, preserving sharp edges. `review-magnify.cjs` generates the tiles with a four-pixel overlap. They load once the view settles above 1.65 screen pixels per print pixel. They are skipped on 2G and when data saving is enabled. Keep the original photographs, type and vector detail above this pass.

For a close-up, `photos.json` positions the higher-resolution crops in `photos/`. Each row starts with `[name, low, high, a, b, c, d, e, f]`. The six numbers from `a` to `f` map a unit square to print pixels using a canvas transform. Keep the rows in increasing order of `low`. A crop loads above `low` and up to `high` screen pixels per print pixel, or at all higher densities if `high` is zero. The previous level remains visible while a sharper one loads. Use the same name prefix before the first dash for every tile of a single source. The viewer uses that prefix to avoid drawing lower resolutions again when all visible sharp tiles have arrived.

When an original has more than 12 source pixels per print pixel, append its native density, rounded up to the next tenth, as a tenth field on its full-resolution crops. Calculate it as `sqrt(width × height / abs(a × d − b × c))` using the crop’s pixel dimensions. This lets the viewer zoom farther while that crop is visible.

Check new crops against the finished print. Preserve all occlusions, remove metadata and exclude sensitive or mosaicked content before exporting. Update `protectedAreas` in [review-magnify.cjs](tools/review-magnify.cjs) when adding redactions. The tests check that both detail layers leave those areas clear. Regenerate the local file previews after editing a map. Run `node tools/build-site.cjs` and `node tools/verify-reviews.cjs --built --full` to check the assets and viewer.

### Options, motion and sound

The footer’s **Options** window controls Glow, Background and Motion. Subpages use the Bookplate arrow with an upright Home label.

Drag the title bar or focus it and use the arrow keys. Minimise to keep the editor handy, maximise for more room, or press Escape to close it. Set a speed to zero to pause that effect. Preferences stay in the current browser profile and update in other open tabs. **Reset all** restores the editor defaults.

Edit `siteContent.time.events` with explicit UTC offsets for each local date. Set `durationMinutes` for events that count up after their start and `at: null` for an unconfirmed date. Check [the countdown page](countdowns/index.html) and [Oxford](countdowns/oxford.html) after changing timing or video framing.

Run `node tools/build-social-icons.cjs` to refresh the inline footer icons after changing their source artwork. The brand manual's drag interaction lives in `brand-guidelines/logo-clearspace.js`. To regenerate just the alarm, use `python tools/generate-brand-audio.py --alarm-only` with NumPy and FFmpeg installed. The [audio notes](assets/brand/audio-sources.md) describe the protected samples and sources.

## Publishing Writings

Edit posts on Substack. Run `npm run sync:blog` to refresh the archive or `npm run sync:blog -- --feed-file path/to/feed.xml` to import a saved public feed. Review the diff before committing. The importer sanitises posts, converts footnotes and updates the generated pages and the Home list. Home shows *Excellence, born of insecurity* followed by up to three other recent posts.

`writings/posts.json` retains posts that drop out of the rolling feed. To withdraw a post, unpublish it at the source, remove its cached entry and generated directory, then sync again. Direct edits to generated article HTML disappear on the next sync.

[The archive workflow](.github/workflows/pages.yml) runs on pushes to `main`, daily at 06:23 UTC and on manual dispatch. On the live site, the Writings list and open articles also check for updates when visible, at 30-second intervals and when the reader returns. The API falls back to cached or archived content if the feed fails. Local static previews use the saved posts.

[Vercel](vercel.json) installs production dependencies, runs the build and serves `_site/`. Only production builds inject analytics and only `www.seriaura.com` loads the Cloudflare beacon. [Exclude your own visits](https://www.seriaura.com/analytics.html) separately in each browser profile.

## Checks

Browser checks use installed Microsoft Edge or Chrome. Install Playwright's WebKit once with `npx playwright install webkit`. Run these commands from the repository root. Checks marked `--built` and `npm run measure` need a fresh build.

| Command | Checks |
| --- | --- |
| `npm run test:styles -- --built --capture` | Original menu, sidebar, Writings and upright Bookplate links. Screenshots go to `.preview-refresh/` |
| `node tools/verify-layout-choices.cjs --browser` | Layout, footer, countdown and article geometry |
| `npm run test:blog` | Writings, footnotes, responsive layouts and reading without JavaScript |
| `node --test tools/verify-live-writings.mjs` | Simulated publication, edits and feed outages |
| `node tools/verify-time.cjs` | Clocks, event changes and responsive countdowns |
| `node tools/verify-brand-manual.cjs` and `node tools/verify-clearspace.cjs` | Brand interactions, pronunciation and dragging |
| `node tools/verify-social-menu.cjs` | Social links, paging, gestures and keyboard operation |
| `npm run test:rail -- --browser --built` | Packed map fidelity, guesses, persistence, regions and fallbacks |
| `npm run test:reviews -- --built --full` | All three openings, lossless tile and overview comparisons, desktop and touch controls, reduced motion and static fallback |
| `npm run measure` | Cold local requests and resource bytes for five pages. Add `-- --source` for the unbuilt checkout |

See [the performance report and ideas for the site](RECOMMENDATIONS.md) for measurements, limitations and suggested next steps.
