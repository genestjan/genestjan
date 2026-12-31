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
V <id11> <artist> <song> <year>                               artist and year may be empty; year is a song year ("1990") or decade ("1980s"), never the upload year; index = order of appearance from 0
C <key> <sectionKey> <name> <icon> <blurb> <ranges>           channel, in display order inside its section
Y <year> <ranges>                                             time machine
D <MM-DD> <ranges>                                            this day in music history
R <key> <title> <curator> <ranges>                            fan curator playlists
```

`ranges` = space-separated video indexes, runs of consecutive indexes written `a-b` (inclusive), in play order.
`icon` is one emoji or empty (never markup). `blurb` is at most 160 characters.
Record order in the file: header, S, V, C, Y, D, R.
`D sound <ranges>` is not a day: it lists still-picture uploads. They play only in the channel that holds them, never in search, shuffle or a year.
`D ads <ranges>` lists commercials: they stay out of the shuffle.
`tools/playlists/extra.json.gz` holds our own sections, playlists (`C` records), videos and years. They replace the source's channels and fan playlists, whose videos stay in the catalogue. Home shows sections and playlists in file order, and its first playlist is the big banner.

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
| `time <ms> <durationMs> <clockMs>` | every 200 ms while playing; `clockMs` is the host's `performance.now()` |
| `resync` | the page is visible again: draw the words from the next `time` |
| `yterror <code>` | YouTube error code |
| `blocked` | the browser refused autoplay |
| `fetched <reqId> <httpStatus> <body>` | answer to `fetch`; status 0 = network failure. `reqId` is a number for LRCLIB, `s<number>` for SponsorBlock |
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
| `fetch <reqId> <url>` | GET; answer comes back as `fetched`. The host only goes to `https://lrclib.net` and `https://sponsor.ajay.app` (also the page's `connect-src`); SponsorBlock gets no cookies, referrer or client name |
| `save <key> <value>` | localStorage `mymtv.<key>` |
| `captions 0` | our lyrics are showing: switch YouTube's own captions off for this video |
| `media <title> <artist> <playing 0\|1>` | tell Android's media session; 1 also while loading or buffering (the intent to play) |
| `progress <permille> <m:ss> <m:ss>` | place in the song and its length, once a second and after a seek |
| `watch <0\|1>` | ask the Android shell to report movement (only for "sound only") |
| `open <url>` | open an outside link (web only) |

## Page regions (`web/index.html`)

`body` classes set by the core: `is-tv` (Live: the picture is the main thing), `is-guide` (a page is
open, the picture is small), `is-audio` (cassette screen), `is-sheet` (lyrics panel open over the
picture), `is-paused`, `is-buffering` (freeze the words, nothing else), `is-controls` (controls visible in Live), `is-driving`, `is-pip` (floating
window: picture and lyrics only), `is-offline`, `is-seeking` (words held until the player reaches the place sought), `is-resync` (the line
was drawn again: no entrance animation), `lyrics-over`, `lyrics-under`, `lyrics-off`,
`no-lyrics`, and for the lyric style `lf-<font>`, `le-<edge>`, `lx-<effect>`.

| id | Content |
|---|---|
| `stage` | holds `#player` (YouTube replaces it) and `#shield` (transparent, `data-act="stage"`) |
| `lyrics` | current and next lyric lines |
| `osd` | Live on a wide screen: clock, logo and channel chip, title card, seek bar, buttons |
| `nav` | sidebar on wide screens, bottom bar on phones |
| `guide` | the open page, scrolls |
| `side` | the live panel: under the picture on phones and in split screen; small "now playing" column beside a page on wide screens |
| `cover` | cassette screen (`is-audio`, `is-driving`) |
| `sheet` | "Add to playlist" panel, or the lyrics panel: mode, timing, font, size, colours, outline, effect |
| `toast` | short messages |
| `boot` | start screen, also holds load errors |

The host fills these wherever they appear, after every `html`:
- `.clock`: local time, `HH:MM`.
- `input.seek` (`type="range" min="0" max="1000"`): from `progress`; also `--p` (0 to 1) on the root.
  On `change` the host sends `act seekto <0..1000>`. While a finger is on it, the host neither moves it
  nor replaces the region around it (the newest `html` waits until the finger lifts).
- `.t-now`, `.t-dur`: from `progress`.
- `img[data-src]`: loaded when near the screen; class `is-missing` on the image when YouTube has none.

In wide windows (landscape, 560 px or more) Live is the full picture; while the controls are hidden
`#stage::after` is a 4 px progress line from `--p`, and a touch anywhere on the picture (`#shield`) brings up
the controls with the seek bar. The line is absent in `is-pip`, `is-driving` and `is-sheet`.

## Actions (`data-act`, `data-arg`)

Playback: `power`, `stage`, `next`, `prev`, `toggle`, `seekto <0..1000>`, `seekby <ms>` (-15000),
`shuffleall`, `chstep <-1|1>` (channel down or up), `channel <key>` (tune in), `year <yyyy>`, `today`,
`curator <key>`, `play <videoIndex>` (plays from the open list), `fav` (current video),
`favof <videoIndex>`.
Moving around: `tv` (Live), `guide`, `tab <channels|crate|search|settings|years|today|curators>`,
`audio <0|1>`, `openlist <kind:key>`, `section <key>` ("" = all), `crate <all|liked|recent|70|80|90|00|10|20|lists>`,
`pick <videoIndex>` (select in the crate), `more`, `yearstep <-1|1>`, `back`, `wake`.
Playlists: `plist <videoIndex or empty = current>` (open "Add to playlist" for a video), `pltoggle <n>` (put that
video in playlist n, or take it out), `plnew <name>` (make one; with the add panel open the video goes in too),
`openlist list:<n>`, `list <n>` (play in order), `mix <n>` (play shuffled), `pldrop <videoIndex>` (out of the open
playlist), `plliked <n>` (add every liked video), `plrename <n> TAB <name>`, `pldel <n>` (first tap asks, second deletes).
A `<form data-act data-arg>` with one text input sends its action on submit: `act <data-act> [<data-arg> TAB] <text>`.
Settings: `lyrics <over|under|off>`, `sync <-500|500|0>`, `sheet <0|1>`, `lfont <key>`, `lsize <percent>`,
`lfrom <colour>`, `lto <colour>`, `ledge <key>`, `lfx <key>`, `lpreview` (play the sample line again),
`lreset`, `skipmissing <0|1>`, `driving <video|sound>`, `autosync <0|1>`, `syncnow`, `syncline <-1|1>`, `syncundo`.

## Screens (`mmviews`), frozen

All functions borrow, return `str` and escape every outside text. `thumb`/`id` are YouTube ids; pictures
are `https://i.ytimg.com/vi/<id>/mqdefault.jpg` through `img[data-src]`.

```
Row        { index: u64, id, title, artist, year: str, now, fav, broken: bool }
Now        { id, title, artist, year: str, channel: str, position: u64, total: u64, playing, fav: bool,
             lyrics_mode, lyrics_state: str, sync_ms: i64, driving, audio: bool }
LyricPanel { style, mode, state: str, sync_ms: i64, auto_on: bool, in_use: "Automatic"|"Yours"|"None",
             sync_line: str (empty = no timed lyrics), undo: bool, sample }
Card       { key: str, number: u64, name, thumb: str, count: u64, on: bool }
CardGroup  { key, title: str, cards: Vec<Card> }
Banner     { kicker, title, sub, thumb: str, act, arg, button: str, act2, arg2, button2: str }
Tile, TileSection  unchanged (curators)
KWord, KLine       unchanged
LyricStyle { font: str, size: u64, from, to, edge, fx: str }
LyricPanel { style: LyricStyle, mode, state: str, sync_ms: i64, sample: KLine }
SettingsView       + lyric: LyricPanel   (lyrics_mode stays)

boot(headline, detail, button_text)      drive_question()       nav(tab)        toast(text)   empty(title, hint)
channels_page(banner: Banner, sections: Vec<(str, str)>, section: str, groups: Vec<CardGroup>)
    sections = (key, name) for the chips, `section` = the chosen one ("" = all), groups are already filtered
list(banner: Banner, heading, sub, rows: Vec<Row>, more, back)           banner.title empty = no banner
crate_page(filter: str, rows: Vec<Row>, total: u64, sel: Row, sel_channel: str, more: bool)
    sel.id empty = nothing chosen
List       { key: u64, name: str, thumb: str, count: u64, has: bool }     has = holds the video of the add panel
playlists_page(lists: Vec<List>, ideas: Vec<str>)                        crate filter `lists`: same head and chips as crate_page
playlist_page(banner: Banner, key: u64, name: str, rows: Vec<Row>, total: u64, more: bool, liked: u64, asking: bool)
    liked = liked videos not in it yet (0 = no button), asking = the next tap on delete deletes
playlist_panel(title: str, lists: Vec<List>, ideas: Vec<str>)            in `sheet`, also over an open page
years(min, max, sel, count)    tiles(Vec<TileSection>)    search_page()    settings(SettingsView)
osd(Now)    side(Now, chips: Vec<Card>, aired: Vec<Row>, next: Vec<Row>)    cover(Now)    lyric_panel(LyricPanel)
lyrics(..)  lyrics_after(..)  lyrics_plain(..)                           unchanged
```

`nav(tab)` tabs: `channels` (shown as Home), `live`, `crate`, `audio`, `search`, `settings` (years, today and curators light `channels`).
`Now.channel` is the chip text: the name of the list that is on.

## Lyric style

| Setting | Values |
|---|---|
| font | `clean` (Rubik), `easy` (Atkinson Hyperlegible), `tall` (Big Shoulders), `marker` (Permanent Marker), `comic` (Bangers), `vhs` (VT323), `retro` (Righteous), `script` (Pacifico) |
| size | 70, 85, 100, 125, 150 (percent), as `--ly-size` 0.7 to 1.5; always capped so a line fits the window |
| from, to | colour before and after it is sung, as `--ly-from`, `--ly-to`: `white #ffffff`, `silver #b9bccb`, `yellow #ffe600`, `orange #ff9a1f`, `red #ff4040`, `pink #ff2e88`, `purple #b06bff`, `blue #4d9bff`, `cyan #00e5ff`, `green #3dff8b`; `to` also `neon` (cyan to pink gradient, class `lt-neon`) |
| edge | `outline`, `shadow`, `box` |
| fx | `wipe` (fills left to right), `fade`, `pop`, `glow`, `line` (whole line changes at its first word) |

Saved as one key, `lyric` = `font,size,from,to,edge,fx`. Every value is checked against these lists.
Each effect is another set of keyframes over the same word markup, delay and duration, so timing never changes.

## Playlists

Kept on the device, key `lists`: `<n>~<name>~<id>,<id>` joined with `|`. At most 50 lists, 1000 videos in each,
names up to 60 characters without `~ | \` or control characters. `n` never changes, also after a rename.
`ideas` are ready-made names (`plnew <name>` buttons), so nothing has to be typed in the car.

## Videoke lyrics

The core re-renders `#lyrics` at each line change, after a seek and after a sync change, never on every
`time` event. Words carry their own delay and duration (CSS animations); `is-paused` freezes them.
Word times come from LRCLIB's word-synced data when it exists and are estimated otherwise.

## Seeking and drift

`seek` is in whole seconds and the words are drawn for that very second, held by `is-seeking`. Reports from
the old place, and a player standing still while it buffers, are ignored until it really plays at the new
place (at most 25 reports, about 5 s). From then on each `time` is compared with the video time and clock of
the last drawing; more than 250 ms twice running (or 600 ms once) draws the words again.
Plain lyrics have no times: they move in proportion to the song and are labelled as a guess.

## Automatic timing (SponsorBlock)

Data from https://sponsor.ajay.app, CC BY-NC-SA 4.0 (credited in Settings and `licences.txt`; the app is free
and non-commercial). `GET /api/skipSegments/<first 4 hex of sha256(videoId)>?categories=["music_offtopic"]`:
the full id is never sent. Asked once per video, after the LRCLIB query, only with auto sync on; the words
never wait for it, and a failure changes nothing. Nothing from it is stored.

- Only the exact `videoID`, `actionType` skip (or none), and `videoDuration` 0 or within 2 s of the player's.
  Parts are clamped to the video and merged.
- Music length = video length minus those parts. The LRCLIB version picked for the music length is used,
  with every line and word moved past the parts before it, only if its duration is within 4 s of the music
  and closer to it than the normal choice is to the whole video. Otherwise timing is as without SponsorBlock.

The viewer's own timing is separate and adds on top. "Sync now" saves `now - start of the shown line`;
the line stays until another is chosen. Reset (`sync 0`) returns to automatic.

## Saved keys

`favs`, `recent`, `hidden`, `lists`, `lyric`, `mode`, `skip`, `drive`, `last`, plus:

| Key | Value |
|---|---|
| `offsets` | `id:ms` or `id:ms:a`, joined with `,`; up to 180000 ms either way. `a` = made on top of the automatic timing. A value without it was measured from the plain lyrics, so automatic timing is not applied to that video until Reset |
| `autosync` | `0` off, anything else on (default) |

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
Lyrics are fetched when needed and never bundled. SponsorBlock data is not put in the catalogue.

## Shuffle, full screen, Home (1.3)

- `shuffle` (action, no arg) flips the order of what is playing; `playshuf <kind>` and `playorder <kind>` start a
  list one way. Saved as `shuffle` = `1|0`. Ordered lists go on where they were left.
- `full` (action) asks for full screen; the core sends `full <1|0>`, the host goes full screen (page or app) and
  answers with the event `full <1|0>`, also when the person leaves it another way. `body.is-full` is the state.
  A tap on the picture shows the seek bar and buttons.
- Home is the section list: a big card, `MADE FOR YOU` (`mine:likes`, recent, own playlists, years), then each
  catalogue section as a row that slides sideways.
- Catalogue day keys that are not dates: `ads`, `sound` (only for the playlist they were picked for) and `dead`
  (does not play any more, or not in the Philippines: no year list, never the answer to an import).

## Playlists from outside (1.3)

No Spotify API, sign-in or artwork: Spotify's rules do not let its data choose what YouTube plays. A shared Spotify
link gets a friendly page about saving the list as a file. Songs come in as text, a CSV/TXT file, or a YouTube link.
Nothing is ever downloaded.

Events: `share <text>` (from another app, the paste box or a file), `keys <youtube 1|0>`, `later`,
`ytfound <req> <ok|nokey|badkey|quota|offline> <searches left>` + lines `id \t channel \t title \t seconds`,
`ytinfo <req> <ok|gone|offline> <title> <channel>`.
Commands: `later <ms>`, `ytfind <req> <words>`, `ytinfo <req> <id>`, `goto <url>` (allow-list in the host).
Actions: `import`, `importtext <text>`, `importstop`, `importopen`, `goto-tune`, `goto-guide`, `findmore <n>`,
`findone <n>:<i>`, `dropmissing <n>:<i>`, `swap`; `setkey` and `delkey` are the host's own and never reach the core.

- `mmimport` reads the text and finds songs in the catalogue; what is missing waits in `wants`
  (`<list>~<artist>~<title>~<ms>~<after id>~<new|wait|lost>` joined with `|`, at most 2000).
- With a YouTube key the core asks for one song at a time (`search.list`, 100 a day, then `videos.list`). `quota`
  stops at once; the songs wait for the next start on a later Pacific day.
- Videos found this way are kept in `added` (`<id>~<artist>~<title>~<day>~<other ids>~<own|>`, `own` = the words are the owner's), put into the catalogue at
  boot with `add_video`, and looked at again after 25 days (YouTube's rule is 30). A lost one is missing again.
  After 30 days without an answer YouTube's words and the other ids are forgotten; the id stays.
- In a browser the video pauses while the page is hidden. Nothing starts before the first tap, `media play` neither.
- Keys live in localStorage under `mymtv-key.*`. They are never in the core, the page's markup, a log or the bridge.
