# MyMTV: how the parts talk to each other

MyMTV is a standalone music-video app for a car screen (BYD eMAX 7, 12.8 inch, landscape and
portrait) and for any browser. It plays the public catalogue of MTV Rewind (wantmymtv.org, MIT)
through YouTube's own player and shows lyrics from LRCLIB.

```
wantmymtv.org JSON --(tools/build-catalog.mjs)--> catalog.gz
                                                     |
web/app.js (thin host: DOM, YouTube, fetch, storage) <--text protocol--> mymtv.wasm (all logic + HTML, Blood)
                                                     |
android/ (WebView shell: full screen, steering-wheel keys, driving cover)
```

Rule: logic and markup live in Blood. JavaScript and Java only do what the platform forces them to do.

## Folders and owners

| Folder | What | Namespace |
|---|---|---|
| `core/catalog/` | parse the catalogue, channel and video lookup, search | `mmcatalog` |
| `core/lyrics/` | title clean-up, LRCLIB query, pick the match, LRC timing | `mmlyrics` |
| `core/views/` | HTML for every screen, from plain view-model structs | `mmviews` |
| `core/app/` | state, events, commands, wasm exports | `mmapp` |
| `web/` | `index.html`, `app.js`, `style.css`, `sw.js`, icons, `mymtv.wasm` | |
| `tools/` | `build-catalog.mjs` (Node 22, no npm packages), `build.sh` | |
| `android/` | the Android shell (Java, no AndroidX) | `com.genestjanramirez.mymtv` |
| `site/` | the install page served at `/mymtv/` | |

Blood 0.0.28 is pinned. Packages use `caps: []` and no `unsafe`. The wasm has zero imports and is
built with SIMD off, because a car's WebView can be old.

## Catalogue file (`catalog.gz`)

Gzip of UTF-8 text. One record per line, fields separated by TAB. No field contains TAB, CR or LF.

```
MYMTV1 <builtISO> <videoCount> <channelCount>
S <sectionKey> <sectionName>                                  in display order
V <id11> <artist> <song> <year>                               artist and year may be empty; index = order of appearance from 0
C <key> <sectionKey> <name> <icon> <blurb> <ranges>           channel, in display order inside its section
Y <year> <ranges>                                             time machine
D <MM-DD> <ranges>                                            this day in music history
R <key> <title> <curator> <ranges>                            fan curator playlists
```

`ranges` = space-separated video indexes, runs of consecutive indexes written `a-b` (inclusive), in play order.
`icon` is one emoji or empty (never markup). `blurb` is at most 160 characters.
Record order in the file: header, S, V, C, Y, D, R.

## Wasm exports

```
mm_open(cfg_ptr, cfg_len) -> u64 handle       cfg: UTF-8 "<MM-DD>\t<year>\t<seed>\t<web|phone|car>"
mm_catalog(handle, gz_ptr, gz_len) -> u32     1 = loaded, 0 = bad file
mm_send(handle, ptr, len) -> u32              one event in; returns byte length of the waiting commands
mm_take(handle, ptr, len) -> u32              copies the commands out and clears them
```

Buffers: `blood_alloc(n, 16)` / `blood_free(p, n)`. `u64` is a BigInt in JS.

## Events (host to core): TAB-separated text

Only the LAST field may contain TAB or newlines.

| Event | When |
|---|---|
| `boot <key>=<value>` lines (after the first TAB, newline-separated, values escaped) | once, after `mm_catalog`; saved storage |
| `act <action> <arg>` | a tap on an element with `data-act` / `data-arg` |
| `search <text>` | search box input (debounced 150 ms) |
| `state <playing\|paused\|ended\|buffering\|cued>` | YouTube player state |
| `time <ms> <durationMs>` | every 200 ms while playing |
| `yterror <code>` | YouTube error code |
| `blocked` | the browser refused autoplay |
| `fetched <reqId> <httpStatus> <body>` | answer to `fetch`; status 0 = network failure |
| `media <next\|prev\|play\|pause>` | steering wheel or hardware keys |
| `motion <0\|1>` | the car started or stopped moving |
| `online <0\|1>` | network changed |
| `pip <0\|1>` | the app shrank into, or came back from, Android's floating window |

## Commands (core to host): one per line, TAB-separated

In every field `\` is written `\\`, newline `\n`, TAB `\t`. The host unescapes after splitting.

| Command | Meaning |
|---|---|
| `html <elementId> <html>` | `innerHTML` of a region |
| `text <elementId> <text>` | `textContent` |
| `cls <elementId> <class> <0\|1>` | toggle a class (`body` is a valid id) |
| `var <--name> <value>` | CSS variable on the root element |
| `scroll <elementId> <top\|into:childId>` | scroll a region |
| `load <videoId> <startSeconds>` | load and play a video |
| `play` / `pause` | |
| `seek <seconds>` | |
| `fetch <reqId> <url>` | GET; answer comes back as `fetched` |
| `save <key> <value>` | localStorage `mymtv.<key>` |
| `captions 0` | our lyrics are showing: switch YouTube's own captions off for this video |
| `media <title> <artist> <playing 0\|1>` | tell Android's media session |
| `watch <0\|1>` | ask the Android shell to report movement (only for "sound only") |
| `open <url>` | open an outside link (web only) |

## Page regions (`web/index.html`)

`body` classes set by the core: `is-tv` (picture fills the screen), `is-guide` (picture in the corner,
guide open), `is-paused`, `is-controls` (controls visible in TV view), `is-driving`, `is-pip` (floating window: picture and lyrics only), `is-offline`,
`lyrics-over`, `lyrics-under`, `lyrics-off`, `no-lyrics`.

| id | Content |
|---|---|
| `stage` | holds `#player` (YouTube replaces it) and `#shield` (transparent, `data-act="stage"`) |
| `lyrics` | current and next lyric lines |
| `osd` | title card and big buttons over or under the picture |
| `nav` | guide tabs |
| `guide` | the open tab's content, scrolls |
| `side` | in the guide: now playing, up next, buttons |
| `cover` | driving cover: sound only, big Next / Previous / Pause |
| `toast` | short messages |
| `boot` | start screen ("Turn on the TV"), also holds load errors |

## Actions (`data-act`, `data-arg`)

`power`, `stage`, `next`, `prev`, `toggle`, `guide`, `tv`, `tab <channels|years|today|curators|favs|search|settings>`,
`channel <key>`, `year <yyyy>`, `yearstep <-1|1>`, `today`, `curator <key>`, `shuffleall`,
`play <videoIndex>` (plays from the open list), `more` (longer list), `fav`, `lyrics <over|under|off>`,
`lyricscycle`, `sync <-500|500|0>` (milliseconds), `skipmissing <0|1>`, `openlist <kind:key>`, `back`, `driving <video|sound>`, `wake` (a remote control moved: keep the buttons on screen).

## Videoke lyrics

The core re-renders `#lyrics` at each line change, after a seek and after a sync change, never on every
`time` event. Words carry their own delay and duration (CSS animations); `is-paused` freezes them.
Word times come from LRCLIB's word-synced data when it exists and are estimated otherwise.

## Driving

The owner's choice, asked once on the first start in the car (`driving video|sound`, saved as `drive`):
- `video`: the picture keeps playing while the car moves, for passengers. No location is used.
- `sound`: the core sends `watch 1`; on `motion 1` it sets `is-driving` and the cover hides picture and
  lyrics while the sound keeps playing. `motion 0` removes it.

The app never works around the car's own video restrictions.

## Background

Leaving the app while a video plays shrinks it into Android's picture-in-picture window: picture and
videoke lyrics keep running over other apps. There is no hidden or screen-off playback, because
YouTube's rules require a visible player.

## Manners

No calls to wantmymtv.org from the app: the catalogue is a snapshot taken when the website is built.
Never use their Firebase, counters, chat or live channel. Credit MTV Rewind and link its support page.
Lyrics are fetched when needed and never bundled.
