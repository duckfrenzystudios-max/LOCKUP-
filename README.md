# LOCKUP

Third-person prison brawler and escape game set on Greystone Island, for Chromebooks and iPads.
One HTML file, three.js r128 from cdnjs, all art and audio generated in code.

**Current build: Phase 5 — Items, crafting and money** (6 pockets + a frisk-proof sock + a stash under your bunk, 71 items, 30 recipes, searchable containers, lockpick and digging mini-games, guard disguise and kitchen whites, the commissary, gang shops and daily gang jobs, bribing Officer Pratt, kitchen/library work shifts, head counts and a bed dummy, the pipe chase and staff room, save/load with Continue), on top of Phase 4's full fighting and Phase 3's living prison on the 500 m × 500 m island.

## Play
Open `index.html` in Chrome, Edge or Safari (needs internet the first time for three.js from cdnjs).

| Action | Keyboard | Touch (iPad/iPhone) | Gamepad |
|---|---|---|---|
| Move | WASD / arrows | Drag anywhere on the left side | Left stick |
| Sprint / walk | Shift / C (hold) | » Sprint button / push stick gently | LB or L3 |
| Punch (3-hit combo) | J / left click | 👊 tap | X / □ |
| Haymaker | Hold J | Hold 👊 | Hold X / □ |
| Block (tap just before a hit = parry) | K / right click | 🛡️ | RB / R1 |
| Grab → slam / throw | L → J / L | ✋ → 👊 / ✋ | Y / △ |
| Dodge roll | Space | 💨 Dodge button, or quick swipe-and-release on the stick side | A / ✕ |
| Pick up / throw chair, open doors, read signs, sleep in your bunk | E | Use | B / ○ |
| Map | M | Tap the minimap | Back / Select |
| Taunt / finisher (meter full) | T | 😜 / ⭐ | D-pad up |
| Weapons: pick up · swing · throw · drop | E · J · E · L | Use · 👊 · Use · ✋ | B · X · B · Y |
| Food fight: throw · jello bomb | J · L | 👊 · ✋ | X · Y |
| Pockets (pauses; use, wear, stash, craft) | I / Tab | 🎒 | D-pad down |
| Quick-use pocket 1–6 | 1–6 | Tap the pocket bar → pockets | — |
| Mini-games (lockpick, dig) | E / J / Space in the green · K stops | Use / 👊 | B / X |
| Pause (Save game) | Esc / P | II button | Start |
| Debug panel | ` (backquote) | Triple-tap the FPS counter or the top-left corner | — |

## Docs
- `docs/LOCKUP_game_design_doc.pdf` — the GDD (source of truth); `docs/LOCKUP_GDD.txt` — text copy.
- `docs/reference/DRIFTSTAR_index.html` — DRIFTSTAR source, kept as the tech/feel reference.
- `docs/PHASE1_REPORT.md` — Phase 1 checklist, test report, decisions and known issues.
- `docs/PHASE2_REPORT.md` — Phase 2 (Greystone Island) checklist, test report, decisions and known issues.
- `docs/PHASE3_REPORT.md` — Phase 3 (the living prison) checklist, test report, decisions and known issues.
- `docs/PHASE4_REPORT.md` — Phase 4 (full fighting) checklist, test report, bugs fixed, decisions and known issues.
- `docs/PHASE5_REPORT.md` — Phase 5 (items, crafting and money) checklist, the heist walkthrough, test report, bugs fixed, decisions and known issues.

## Tests
```
cd tests && npm install && npm test        # full headless suite (~4 min)
node shots.cjs docks,lighthouse:2 12.5 clear  # screenshots of zones (tests/out/shot-*.png)
npm run test:soak-realtime                 # optional 10-minute real-time soak with real three.js
```
The harness runs the game in headless Chromium with a fake three.js (fast logic tests, simulated 10-minute
chaos soak) and with the real three.js r128 (rendering, draw calls, screenshots in `tests/out/`).
