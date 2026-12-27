# Seriaura · performance and design notes

The biggest gains came from sending smaller photos, loading the rail map in a worker, and waiting to prepare controls until a visitor approaches them. **My next three changes would be larger Writings details, portable rail saves, and an opt-in quiet reading mode.** Each solves a problem a visitor can encounter without changing the site's character.

## What changed in the build

| Cold page load | Requests before → built | Resource bytes before | Resource bytes built | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Home | 72 → 40 | 3,984,455 | 1,655,657 | 58.4% |
| Vibes | 47 → 32 | 7,683,432 | 1,373,199 | 82.1% |
| *Excellence, born of insecurity* | 42 → 16 | 906,229 | 554,148 | 38.9% |
| Credits | 44 → 24 | 1,367,059 | 650,264 | 52.4% |
| Brand guidelines | 63 → 23 | 1,358,625 | 551,291 | 59.4% |

These are local measurements in Edge at 1440 × 930, comparing the original checkout (`3fdcd9d`) with a production-mode build. Each page used a fresh browser context, the same random seed and a single sample 150 ms after the entrance finished. The totals use Resource Timing body sizes. They exclude the HTML document, headers, later interactions and requests still in flight. The local server serves uncompressed responses. Vibes varies with the shuffle. Device pixel density, browser caching, network compression and screen size all affect real visits.

Run `npm run build` followed by `npm run measure` for a new sample. Set `VERCEL_ENV` to `production` before building to include the production analytics loader. `npm run measure -- --source` measures the current source, which already includes the code improvements. It cannot reproduce the old checkout.

### National Rail

| Local test | Before | Built |
| --- | ---: | ---: |
| Initial resources | 30.70 MB | 4.86 MB |
| Station input ready | 250 ms | 124 ms |
| Map ready | 627 ms | 367 ms |
| Synchronous work to submit Paddington | 88.8 ms | 26 ms |

The timing figures are medians from three alternating runs per version in Edge at 1440 × 1000, with reduced motion and external map tiles blocked. Startup timings begin at the first HTML response byte. The submission measure ends when the handler returns. It excludes painting and the arrival animation.

The packed track file is 2,736,493 bytes, down from about 27.8 MB of JSON. The round-trip check covers all 820,106 vertices. All 3,914 stations and 525 groups remain in the snapshot. Geographic and service coverage still have [documented limits](nationalrail/README.md#verification-status).

### Other checks

- **Brand alarm** — The four blasts retain all 64,800 samples exactly. The duration, peak, loop endpoints and player volume are unchanged. In the 720–980 ms portion of each second, measured energy fell by about 25 dB below 300 Hz and 13 dB above 6 kHz. Background sound coinciding with the blasts was deliberately left alone.
- **Countdowns** — A five-second trace went from 312 progress updates to one. The colon still animated across the same 312 frames. A WebKit crash during a countdown handover was fixed by keeping the scrollbar state stable through the transition.
- **Vibes** — The revised placement algorithm matched the earlier coordinates across 42 seeded layouts. In an isolated calculation, those layouts took about 159 ms combined, down from 1,279 ms. Browser layout and image decoding take additional time.
- **Photos** — The build generated 115 smaller gallery variants. High-density screens can still request larger files, and opening a preview loads the original. Resizing and WebP encoding can change individual thumbnail pixels.

## Recommendations for the next pass

The suggestions below would change the design, content or behaviour. They are separate from the changes already made.

### Start here

1. **Raise the floor on Writings type.** At a 1440 px desktop width, the Writings labels can be around 7.5 px. Try a 12 px minimum, allow the title to move down by a few pixels, and enlarge the invisible hit area for the rating flower. Compare the longest title and “Considerable” at 1101 px and 200% zoom.
2. **Let players carry their map between devices.** Add *Export progress* and *Import progress* beside the rail reset control. Store station IDs, save version and snapshot date. Show the number of new, duplicate and retired IDs before merging, and keep a recoverable copy of the old save. Then a player with hundreds of stations can switch browsers without starting over.
3. **Give readers a single quiet switch.** Put a small *Quiet reading* action in Motion. Pause the ribbon and heading, soften the text texture, stop autoplay and mute surprise sounds. Keep pronunciation available on deliberate activation. Turning the switch off should restore each person's earlier settings, including custom colours and speeds.

### Make things easier to find

4. **Keep a complete writing index.** Once a fifth essay appears, add *All writings* beside the Substack link. Generate a chronological index from the saved archive and preserve the four-item selection on Home. A year heading and the existing importance marks are enough to start.
5. **Make the social pager self-explanatory.** Try three tiny marks around the centre number, with the current one filled. On focus or hover, reveal “Next links · 1 of 3”. Check whether a first-time visitor can find Snapchat without being told to click the number.
6. **Let regulars pin the section names.** Rotating Musings and Thousings synonyms reward repeat visits. Offer *Keep these names* in Options so a reader can return to the same labels when following a recommendation from a friend.
7. **Give individual passages an address.** Add quiet copy-link controls to essay headings and footnotes on hover or keyboard focus. Generate stable anchors from the source so inserting a paragraph leaves earlier links intact.

### Keep the personal details

8. **Turn the monthly archive into a visual diary.** Pair each update with one existing Polaroid and a one-line caption. Show it when a month is opened. The archive could link directly to a race film or essay from the same month.
9. **Let someone send a Vibes arrangement to a friend.** Keep the random first visit. Add *Copy this shuffle* in the viewer with a short seed and gallery revision in the URL. Preserve the image order on different screen sizes and let the layout adapt.
10. **Carry the typography into link previews.** Home currently uses the favicon as its sharing image. Make a landscape card with the Sentient title, one fragment of ribbon and the orange flower. Use a route line for Rail and the essay title for Writings. Check the centre square crop as well as the wide version.
11. **Give finished races an ending.** After each race, let the countdown fold into the actual finish time and one small memory from the day. Keep the original target visible on demand. That would make the archive worth returning to after the clock stops.
12. **Try a daily rail challenge.** Pick a reproducible regional set for the day. Keep daily results separate from the lifetime map, allow a hint after the first few guesses, and offer a spoiler-free text result. Start with a region whose assignments have been checked.

### Keep releases reliable

13. **Make the performance checks routine.** Attach the five-page measurements to changes in the gallery, fonts or footer. Start by flagging a 15% increase for review. Use several runs and a fixed viewport before treating a difference as a regression. Run the lossless rail check whenever the snapshot or packer changes.
14. **Test on real phones before changing defaults.** Prioritise iPhone Safari with collapsing browser bars, a mid-range Android phone on a slow connection and a tablet in split view. Exercise an interrupted Options animation, a deep link to Writings, map panning and a full-photo preview. Desktop WebKit and touch emulation do not cover device memory pressure.
15. **Publish a short rail data changelog.** For each refresh, show station additions, renamed IDs and disputed line memberships. Link questionable assignments to the existing source report. This also gives players a reason to revisit a completed region.
