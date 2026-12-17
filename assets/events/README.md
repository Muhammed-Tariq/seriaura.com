# Event identities

## Battersea Park films and badges

The February 2027 event pages link to RunThrough films of earlier editions. Both countdowns use 20-second edits with the start, the course and the finish, at 25 fps in silent H.264 with fast-start metadata. Each has a 1920 × 1080 desktop version, a 1280 × 720 smaller version and a WebP poster. Only the featured race loads a film.

- [Battersea Park 5K](https://www.runthrough.co.uk/event/battersea-park-5k-10k--half-marathon-february-2027) uses [Racing the Park, May 2026](https://www.youtube.com/watch?v=xnMkWfiJgvc). The film ends on the Millennium Arena track. The badge comes from the [official event shirt](https://www.runthroughkit.com/cdn/shop/files/Event_T-Shirt_-_2026-06-19T121547.050.png?v=1781867754&width=1556) and lists all three distances.
- [Chase the Moon 10K](https://www.runthrough.co.uk/event/chase-the-moon-battersea-park-5k-10k-february-2027) uses [Battersea Park Chase the Moon, October 2023](https://www.youtube.com/watch?v=s-gc6XwEmnw). The film opens at the bandstand and follows the runners to the finish arch. The badge comes from the [official Chase the Moon shirt](https://www.runthroughkit.com/cdn/shop/files/Event_T-Shirt_-_2026-01-21T124245.791.png?v=1768999406).

Both encodes of each race cut on the same frames. Each entry in `film.framing` pairs a shot's start time in seconds with its CSS `object-position`. The horizontal percentage controls the mobile crop and the vertical percentage keeps heads visible in the wide banner. Update these cues if the edit changes.

The SVGs frame the original RunThrough Kit chest prints. The race names and distances are also available in the link titles and image descriptions. The original footage and artwork belong to their respective rights holders.

## Bath Half background film

`bath-half-loop.mp4` is a silent, 20-second excerpt (00:08–00:28) from **Bath Half 2022**, the official event film by Suited & Booted Studios: https://www.youtube.com/watch?v=ZixL16g_TWg. It shows the race through Bath, rather than generic running footage. Retrieved 10 November 2026; original footage remains copyright Suited & Booted/the event rights holders, not covered by this repository's licence. Source attribution is retained here; the visible source link was removed at the owner's request. `bath-half-poster.webp` is a still from the same excerpt. The smaller clip is 1280×720; `bath-half-loop-1080.mp4` is a separate 1920×1080 encode from the original full-HD source, selected above 1100px viewport width. Both use H.264 at 25fps, without audio, with fast-start metadata. Only these excerpts and the poster are shipped, not the complete source film.

Each background is tied to its event's `film` configuration and replaced when another event becomes featured. Reduced-motion and data-saving preferences use the poster without fetching the video; playback pauses when offscreen or the tab is hidden. The play/pause icon controls playback independently of the countdown and retains an accessible action label. The featured band spans the viewport without side fades. Timer-colon opacity follows the device clock, reaching zero at each seconds tick.

## Oxford interview film

The Oxford Interview countdown loops the full 32.4 seconds of [Galaxy Brain Meme | Remastered](https://www.youtube.com/watch?v=CWExUQcTxB8). At every viewport width it serves the downloaded 1920 × 1080, 60 fps AV1 video to browsers that support it. Other browsers use a silent H.264 copy at the same resolution and frame rate. Both posters show the frame at 00:16.

## Logos

Local transparent assets used as links to the corresponding event/organisation.

- `tmua.svg`: vector reconstruction of the rings and dot in the supplied TMUA artwork, with thicker, constant-width strokes for smooth rendering at any size. The complete mark is contained within its logo slot, including when featured.
- `tmua.png`: original user-provided `TMUA-Masthead-Icon.png`, preserved unchanged as the reference.
- `uat-uk.svg`: previous header identity from https://esat-tmua.ac.uk/about-the-tests/tmua-test/, retained but no longer displayed. Dark text lightened for this site's background; coloured identity retained.
- `bath.svg`: inline header identity from https://www.londonmarathonevents.co.uk/bath-half. Black lettering changed to off-white for this site's background.
- `bath-stacked.svg`: the same original vector paths rearranged with GetPRO centred above Bath Half, allowing larger event lettering. The horizontal source is preserved in `bath.svg`.
- `brighton.svg`: inline header identity from https://www.londonmarathonevents.co.uk/brighton-marathon-weekend.
- `ironman-wales.png`: transparent negative logo from https://www.ironman.com/sites/default/files/2026-09/IM_Wales_Anniversary_LogoNeg%20%281%29.png, linked from the Wales race page.
- `oxford.svg`: https://commons.wikimedia.org/wiki/File:University_of_Oxford.svg (University of Oxford; vector version by Moonrivers). Displayed in white via CSS for the dark background. Links to Oxford's interview guidance.

Retrieved 30 September 2026. Logo ownership remains with the respective organisations. The official Brighton Marathon Weekend identity is retained because a suitable transparent 2027-specific marathon logo was not found.

The countdown page uses Space Grotesk at weight 600 for numbers (including TBC) and weight 500 for labels and units. Static font files are served locally. The Space Grotesk OFL licence is alongside the fonts in `assets/fonts/`.

Updated 17 October 2026:

- `ironman-france.png`: official reversed Ramify IRONMAN France Nice logo, from https://www.ironman.com/sites/default/files/styles/logo/public/2026-01/IM25_IRONMAN_Nice_Ramify_Logo_251023_Neg_0.png?itok=WCILrCo5
- `ironman-703-tallinn.png`: official reversed IRONMAN 70.3 Tallinn logo, from https://www.ironman.com/sites/default/files/styles/logo/public/2024-10/IM%2070.3%20Tallinn%20Event%20logo%20reversed.png?itok=3Mjh8XD1
- Race dates verified against the visible dates and SportsEvent metadata on https://www.ironman.com/races/im-france (12 September 2027) and https://www.ironman.com/races/im703-tallinn (8 August 2027). The Nice start is provisionally 07:30 local time, based on the city's 2026 schedule at https://www.nice.fr/agenda/ironman/. The T+ clock runs for an estimated 11 hours.

## Brighton and Nice films

The owner supplied both source MP4s on 13 November 2026. They have been renamed to brighton-marathon-source.mp4 and ironman-france-source.mp4 and retained under the ignored .preview-refresh/source-films/ directory. The site now serves local, silent 20-second excerpts (00:08-00:28), plus posters, instead of hosted players:

- brighton-marathon-loop.mp4 (1280 x 720), brighton-marathon-loop-1080.mp4 (1920 x 1080), and brighton-marathon-poster.webp.
- ironman-france-loop.mp4 (1280 x 582), ironman-france-loop-1080.mp4 (1920 x 872), and ironman-france-poster.webp. The original cinematic aspect ratio is preserved; the larger filename denotes the desktop rendition.

Both sets use H.264 at 25 fps, no audio, and fast-start metadata. The desktop rendition is selected above 1100px. Original source references: **2026 Brighton Marathon Weekend**, https://www.youtube.com/watch?v=EAES_u-VKyA, and **2025 IRONMAN France, Nice & IRONMAN 70.3 Nice | Race Rewind**, https://www.youtube.com/watch?v=ULPyw2EkQns. Footage remains the property of its rights holders.

Only the featured event loads a film. Offscreen and hidden-tab playback pauses; reduced-motion and data-saving preferences retain a local poster without downloading video.

Effects are restricted to the nearest upcoming event. Glow / ripple / combined begin at 21 / 7 / 2 days for Bath, 42 / 14 / 3 for Brighton, and 84 / 28 / 7 for Nice. These visual thresholds cover the final part of the owner's stated training horizons, not training advice.

Video and shade share a clipped wrapper to prevent bright edge seams. Countdown border thickness is 4% of the square width at every viewport size. Brighton's letter reels play every 20 seconds until fewer than five minutes remain. A smaller logo sits above the clock between replays. Pausing the film or enabling reduced motion keeps the clock and smaller logo visible. The logo and film gradually lose colour together over the final 48 hours. The square advances from days to hours to minutes, leaving zeroes on the left.

With 24 hours left, the featured event moves above the stats and the heading changes from "Next events" to "Next event".

At one minute the page scrolls back to the top and locks. The film expands around a stationary clock, covering the other sections as it reaches them. Those sections retain their positions behind the film. The logo fades in where "Next event" was, then fades out just ahead of the film. The square reaches full size at 20 seconds. The outline, glow and ripple share one angle. Their rotation eases from one turn per second at 40 seconds to 2.4 at 12. The double heartbeat adds a third beat in the last minute and a fourth as the timer passes 25 seconds.

The last digit roll is from 11 to 10. At 10 seconds the film covers the page, the border has faded to solid red, the seconds label has disappeared and controls dim until hovered or focused. The switch to 9 is instant, as are the remaining ticks down to zero. Four seconds after zero, the label, subdued colour logo, controls and elapsed time fade back in. The logo gradually brightens on hover or keyboard focus. The timer holds zero until the event ends. Then the zero fades and the black panel retreats to the next event or, after the final event, the completed events section.

All events use the [race-start cue](https://mildlyuseless.com/res/game-countdown-beep), synthesised locally in `countdown-sounds.js`. A short beep marks each second from 10 to 1, then a higher tone sounds for 1.39 seconds at zero and cuts off without fading. If the browser blocks automatic playback, a click or keypress can enable the remaining beeps. Hiding the tab cancels any queued audio.

Run `node tools/verify-countdown-focus.cjs` and `node tools/verify-event-rollover.cjs` to check the transitions and event order.
