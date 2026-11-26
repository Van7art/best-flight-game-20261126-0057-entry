# Canyon Run — entry notes

## Picked variant
**A — "Canyon Run: Golden Hour"** (Kestrel STOL bush plane, red-rock river canyon, 8 ring gates, Strip 36 → Strip 18). Built fresh in this entry dir from the variant's design; every file was written in this recorded session.

## Variants built and compared
- **A — Canyon Run: Golden Hour** (picked): golden-hour light, river canyon with mesa walls, strongest depth and contrast in screenshots. Autopilot playtest: **6/8 gates (4 perfect), landed, 48.6 s, score 800, fuel 92%**.
- **B — Island Hopper: Coral Run** (not picked): tropical seaplane, lagoon and island chains. Playtest 6/8 gates (3 perfect), landed 50.2 s, score 750, fuel 91%. Screenshots read flatter and paler than A (wide pale sand bands, flat horizon).
- **C — Alpine Rescue: Dawn Patrol** (not picked): red/white ski plane, dawn glacier valley. Playtest 5/8 gates (3 perfect), landed 51.7 s, score 650, fuel 91%. Terrain reads as green hills more than snowy alpine (snow line too high/sparse); weakest gate score.

## Playtest method
Headless Node simulation importing the game's own modules (`/tmp/flight-test/test3.mjs`): the autopilot flies the full mission — takeoff, gates, landing — against the real flight model and world. Bugs found and fixed in the sim: runway pad flattening (flat core), pitch zeroed on the ground (could not rotate), climb computed in ft/s against a metre altitude (3.28× error), unstable roll control (switched to target-bank/target-pitch), missed gates forcing a deadly 180° chase-back (now marked lost, mission is one-way), glide slope and overrun (0.11 slope, +80 m overrun past each strip end).

## Screenshots (all real renders of this game's code)
Rendered with the Playwright headless shell at 1280×720 from the entry's own server (`?shot=…&seed=1`, autopilot settles 1.2 s), converted to JPEG quality 88:
- `1-play.jpg` (86,007 B) — mid-flight chase view, ring ahead, river canyon, HUD lit (cover)
- `2-rings.jpg` (90,694 B) — a gate filling the windscreen
- `3-landing.jpg` (96,465 B) — short final over the numbers on Strip 18, flaps out
- `4-start.jpg` (94,905 B) — title screen, plane on Strip 36

## How to run
`node serve.ts` → http://localhost:8080 → Enter to take off. Arrows/WASD pitch+bank, Shift/Ctrl throttle, F flaps, B brake, C camera, M mute, P pause, R restart; mouse steers. No network, no build step, plain ES modules under `game/`.

## Kit check
Run from the kit: `node cli/makefun.mjs check --kit <kit> --repo <entry>`. Transcripts are bundled by the coordinator after this build; see the check output for the authored-line verdict.
