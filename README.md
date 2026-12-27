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
| `npm run measure` | Cold local requests and resource bytes for five pages. Add `-- --source` for the unbuilt checkout |

See [the performance report and ideas for the site](RECOMMENDATIONS.md) for measurements, limitations and suggested next steps.
