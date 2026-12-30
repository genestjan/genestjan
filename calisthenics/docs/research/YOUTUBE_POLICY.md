## YouTube policy vs the spec
developers.google.com could not be opened (WebFetch ENOTFOUND). Wording below comes from WebSearch results on those pages, not from reading the pages. Re-read before building.

Sources: [RMF] https://developers.google.com/youtube/terms/required-minimum-functionality ; [DP] https://developers.google.com/youtube/terms/developer-policies ; [Guide] https://developers.google.com/youtube/terms/developer-policies-guide ; [Params] https://developers.google.com/youtube/player_parameters ; [IFrame] https://developers.google.com/youtube/iframe_api_reference ; [Brand] https://developers.google.com/youtube/terms/branding-guidelines

| Topic | What it says (as surfaced by search) |
|--|--|
| Overlays | "must not display overlays, frames, or other visual elements in front of any part of a YouTube embedded player" [RMF]. Provenance: this wording was my search query text, attributed to the "Overlays and frames" section only by the search tool's summary; page not opened. An earlier search paraphrased the same rule independently. The search summary says the Guide tolerates consent / playback-control overlays that do not conflict with the player UI (paraphrase). Take the stricter rule. |
| Altering the player | Must not "modify, build upon, or block any portion or functionality of a YouTube player" [DP]; no changes "not explicitly described by the API documentation" [RMF] |
| Branding / links | Must not "remove, obscure, alter, or disable any links that appear in YouTube players" [DP]; YouTube marks may not be altered or obstructed [Brand, paraphrase]. `modestbranding` is deprecated with no effect [Params] |
| Offline / caching | Must not "download, import, backup, cache, or store copies of YouTube audiovisual content without YouTube's prior written approval" or "make content available for offline playback" [DP] |
| Minimum size | At least 200x200 px; 16:9 recommended at least 480x270 [RMF, paraphrase] |
| Autoplay | Only once the player is visible and more than half on screen; not more than one autoplaying player per page [RMF, paraphrase] |
| Loop / seek | `seekTo()`, `start`, `end` documented; `loop=1` for one video needs `playlist=<same id>` [Params, IFrame] |

### Verdicts (my interpretation, not legal advice)
- Mirror (CSS flip of the iframe): treat as NOT allowed. No text surfaced that names mirroring, but it alters the player and would reverse its controls, links and logo. Offer mirror only on self-hosted or own-recorded video.
- A-B loop: probably allowed if done with `seekTo()` plus `getCurrentTime()` (the latter is general knowledge, not seen in these results; confirm on [IFrame]) and with A/B buttons outside the player. Do not assume `loop=1` returns to `start`. No text surfaced that blesses A-B looping explicitly.
- Caption overlay on the player: NOT allowed. Put captions/cues in a panel below or beside the player.
- Offline PWA: YouTube video must not be precached by a service worker; show a fallback offline.
- RMF also has a client-identification (Referer) requirement, added July 2025 per the search summary: do not set `referrerpolicy="no-referrer"` (inference).

Revision dates conflict: one search summary says RMF was last revised July 2025, another dates the page about 107 days before 2026-12-30. It may have changed; re-read before building.
