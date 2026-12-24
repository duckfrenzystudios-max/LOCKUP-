# LOCKUP

Third-person prison brawler and escape game set on Greystone Island, for Chromebooks and iPads.
One HTML file, three.js r128 from cdnjs, all art and audio generated in code.

**LOCKUP v1.0.0 is released (24 December 2026).** Open `index.html` in a browser to play.

**Phones are always landscape.** Held upright, the game turns itself (Android also goes full screen). Phones show only the fight buttons; bag, gang, journal, taunt and schedule sit behind ⋯. Push the stick past its ring to sprint.

**Voices, boss phases, My character.** Everyone mumbles in their own voice. Lugs, King Dez and Warden Voss have a special move and a comeback. Title screen → My character picks skin, hair, eyes, face, build and headband (the suit stays orange).

**Movie missions.** The story is now 12 chapters of scenes, chases and fights (see below).

**Phase 11: characters, talking, fun.** Every crowd character has their own detailed face (blinking eyes, brows, hair, beards, hats, glasses, tattoos), **inmates always wear orange, guards always wear blue**, and **everyone talks**: a dialogue tree for every inmate, guard, gang boss and cast member, with rumours that mark your map. New: **Smuggs** the contraband dealer, **join a gang**, a **crew of up to 3** that fights for you, **riots anywhere**, **break out**: over the wall, steal a boat at the docks and hold out 15 s, beatdowns and shakedowns that pay. In Sandbox nothing is locked (except cells), and Lugs, Spud and Tank only fight if you start it.

Phase 10 added (new: **music**, 8 tracks generated in code: the aggressive LOCKUP theme, fight, chase, yard, cellhouse, night, mine and a sea shanty, crossfading with what you're doing. Also a **full sound pass** (footsteps, doors, coins, jingles, alarms, ambience) and **accessibility**: ⌨️ **remap any key** (Settings → Remap keys; hints follow your keys), **a yellow route line** to your objective and **📍 waypoints** you drop on the full map, **sound captions**, **colour-blind markers** (red–green / blue–yellow palettes plus shapes on the map), **text size** and **reduce flashing & motion**. There are separate music and sound-effects volumes, a performance fix for riots on low-end Chromebooks, and a bug bash.) Phase 9 added the 📓 **Journal** (O) with 51 side activities, 8 escape challenges, cart racing, Top Dog, collectibles, cosmetics and photo mode. Phase 8 finished the story: **New game** plays Missions 1–12, ending in Greystone Falls and 3 endings. **Sandbox** (free play) is open from the start.

## Play
Open `index.html` in Chrome, Edge or Safari (needs internet the first time for three.js from cdnjs).
Keyboard keys below are the defaults; every one except Esc/Tab/arrows/1–6 can be changed in Settings → ⌨️ Remap keys.

| Action | Keyboard | Touch (iPad/iPhone) | Gamepad |
|---|---|---|---|
| Move | WASD / arrows | Drag anywhere on the left side | Left stick |
| Sprint / walk | Shift / C (hold) | » Sprint button / push stick gently | LB or L3 |
| Punch (3-hit combo) | J / left click | 👊 tap | X / □ |
| Haymaker | Hold J | Hold 👊 | Hold X / □ |
| Block (tap just before a hit = parry) | K / right click | 🛡️ | RB / R1 |
| Grab → slam / throw | L → J / L | ✋ → 👊 / ✋ | Y / △ |
| **Jump / climb fences** (jump + punch = flying kick) | Space | ⤴ Jump button | A / ✕ |
| Dodge roll | Q | 💨 Dodge button, or quick swipe-and-release on the stick side | RT |
| **Gang menu** (your gang, turf wars, things to do) | G | 🏴 button (top right) | — |
| Pick up / throw chair, open doors, read signs, sleep in your bunk | E | Use | B / ○ |
| Talk to anyone (pick an answer with 1–9) | E, then 1–9 / click | Use, then tap | B |
| Map | M | Tap the minimap | Back / Select |
| Route + waypoint: a yellow line on the minimap leads to your objective; on the full map tap/click to drop a 📍 waypoint (tap it again to remove) | M, then click | Tap the minimap, then tap the map | — |
| Taunt / finisher (meter full) | T | 😜 / ⭐ | D-pad up |
| Weapons: pick up · swing · throw · drop | E · J · E · L | Use · 👊 · Use · ✋ | B · X · B · Y |
| Food fight: throw · jello bomb | J · L | 👊 · ✋ | X · Y |
| Pockets (pauses; use, wear, stash, craft) | I / Tab | 🎒 | D-pad down |
| Quick-use pocket 1–6 | 1–6 | Tap the pocket bar → pockets | — |
| Mini-games (lockpick, dig) | E / J / Space in the green · K stops | Use / 👊 | B / X |
| Boat chase: throttle · steer · drift · nitro | W · A/D · K · Shift / Space | Stick · stick · 🛡️ · » / 💨 | Stick · stick · RB · LB / A |
| Zipline: swing · slow down | A/D · S | Stick | Left stick |
| Cutscenes: next line · skip | E / Space / click · ⏭ or pause menu | Tap the text box · ⏭ | B / A |
| Journal: jobs, escapes, ladder, finds, style, cell, chaos, extras (pauses) | O | 📓 button (top right) | Pause menu → 📓 Journal |
| Photo mode: orbit · zoom · filter · sticker · save · exit | F, then drag / arrows · Q/E · C · V · Space · F/Esc | Pause menu → 📷 Photo mode, then the bottom bar | Pause menu |
| Cart race: steer · drift (let go = BOOST) | Stick/WASD · K | Stick · 🛡️ | Left stick · RB |
| Radio station (once your cell has a radio) | R | Journal → Extras | — |
| Pause (Save game) | Esc / P | II button | Start |
| Remap keys · captions · colour-blind · text size · reduce flashing | Settings (title or pause menu) | Settings | Settings |
| Debug panel | ` (backquote) | Triple-tap the FPS counter or the top-left corner | — |

## The story: 12 chapters
Each chapter plays like an episode: a cold open, a title card, then fights, chases, stealth and a twist. Nothing asks you to fetch things.
- 🎬 **Button moments**: when the ring appears, press Use (or tap anywhere). Some need fast taps. Two misses are forgiven.
- 🏃 **Chases**: follow the yellow marker. You can't get tired.
- ⭐ **Stars**: 3 for no retries, 2 for one or two, 1 for more.
- 📖 **Chapters** (title screen): replay any chapter you've reached. Your save isn't touched.

## Things to do in the Yard
Look for the floating rings, or open the gang menu (G / 🏴) → 🎯 Things to do to mark one on your map.
- 🏀 **Streetball**: first to 11. Hold punch and release in the gold to shoot, jump near the rim and punch to dunk, ✋ to steal, jump to block.
- 🥊 **Fight Night**: five boxers and a championship belt.
- 🏋️ **Iron Crew**: a rhythm workout that builds strength.
- 🏃 **Yard Gauntlet**: a timed obstacle run with fence climbing.
- 🏴 **Your own gang**: pick a name and colour, recruit up to 8 inmates, take turf in six areas, get paid daily.

## Reasons to keep playing
- 👑 **Top Dog meter**: games, fights, turf, jobs and missions fill it. Ten ranks unlock moves (ground pound: grab in mid-air · double jump · sky dunk), gang perks and outfit pieces. See it in the gang menu (G / 🏴) → 👑 Rank & challenges. In Sandbox every move and perk is on from the start.
- 📋 **Three challenges a day**, with a bonus for doing all three.
- 🎓 **Practice** runs the first time you try each activity (Use skips it).
- 🔁 **GO AGAIN**: press Use right after a game to replay it or face the next opponent.
- 😤 **Rivals** train after you beat them and send for a rematch.
- 🎁 **Surprises** every few minutes: contraband drops, a cap-stealing seagull, bets, food fights, turf raids.

## Chaos
- 🛢️ **Soda kegs** (red, all over the island): punch one and it rockets off and blows. Kegs set off other kegs.
- 🛏️ **Blue mattresses**: keep bouncing to go higher.
- 💣 **Human cannons**: Yard → the Hog's Back → Gull Rock → back to the Yard.
- 🐐 **Gary the goat** roams the Yard and butts people. Press Use next to him to ride. Punch him at your own risk.
- 💥 **Chaos meter**: fights, kegs and goats fill it. At 100 you get 25 seconds of TOTAL CHAOS.
- New surprises: goat stampede, keg rain, low gravity, free-for-all. Surprises now come every 1 to 2 minutes.
- Sandbox journal → Chaos: start any of it on demand, plus Mega hits.

## Docs
- `docs/LOCKUP_game_design_doc.pdf` — the GDD (source of truth); `docs/LOCKUP_GDD.txt` — text copy.
- `docs/reference/DRIFTSTAR_index.html` — DRIFTSTAR source, kept as the tech/feel reference.
- `docs/PHASE1_REPORT.md` — Phase 1 checklist, test report, decisions and known issues.
- `docs/PHASE2_REPORT.md` — Phase 2 (Greystone Island) checklist, test report, decisions and known issues.
- `docs/PHASE3_REPORT.md` — Phase 3 (the living prison) checklist, test report, decisions and known issues.
- `docs/PHASE4_REPORT.md` — Phase 4 (full fighting) checklist, test report, bugs fixed, decisions and known issues.
- `docs/PHASE5_REPORT.md` — Phase 5 (items, crafting and money) checklist, the heist walkthrough, test report, bugs fixed, decisions and known issues.
- `docs/PHASE6_REPORT.md` — Phase 6 (the opening hour: missions 1–6) walkthrough, test report, bugs fixed, decisions and known issues.
- `docs/PHASE7_REPORT.md` — Phase 7 (story part 2: missions 7–11, the mine, the Warden Tower) walkthrough, test report, bugs fixed, decisions and known issues.
- `docs/PHASE8_REPORT.md` — Phase 8 (the finale: Mission 12 Greystone Falls, the 3 endings, the credits) walkthrough, test report, bugs fixed, decisions and known issues.
- `docs/PHASE9_REPORT.md` — Phase 9 (reasons to keep playing: side activities, escapes, racing, Top Dog, collectibles, cosmetics, extras) test report, bugs fixed, decisions and known issues.
- `docs/PHASE10_REPORT.md` — Phase 10 / v1.0 (music, sound pass, accessibility, UI polish, performance, bug bash, tutorial review) test report, decisions and known issues.
- `docs/PHASE11_REPORT.md` — Phase 11 (unique faces, the orange/blue colour rule, dialogue trees for everyone, Smuggs, gangs, crews, riots, breakouts, sandbox fixes) test report, decisions and known issues.

## Tests
```
cd tests && npm install && npm test        # full headless suite (~4 min)
node shots.cjs docks,lighthouse:2 12.5 clear  # screenshots of zones (tests/out/shot-*.png)
npm run test:soak-realtime                 # optional 10-minute real-time soak with real three.js
```
The harness runs the game in headless Chromium with a fake three.js (fast logic tests, simulated 10-minute
chaos soak) and with the real three.js r128 (rendering, draw calls, screenshots in `tests/out/`).
