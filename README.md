# LOCKUP

Third-person prison brawler and escape game set on Greystone Island, for Chromebooks and iPads.
One HTML file, three.js r128 from cdnjs, all art and audio generated in code.

**Current build: Phase 1 — Feel and foundation** (a 60 m × 60 m test yard with three inmates who fight back).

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
| Pick up / throw chair | E | Use | B / ○ |
| Taunt | T | 😜 | D-pad up |
| Pause | Esc / P | II button | Start |
| Debug panel | ` (backquote) | Triple-tap the FPS counter or the top-left corner | — |

## Docs
- `docs/LOCKUP_game_design_doc.pdf` — the GDD (source of truth); `docs/LOCKUP_GDD.txt` — text copy.
- `docs/reference/DRIFTSTAR_index.html` — DRIFTSTAR source, kept as the tech/feel reference.
- `docs/PHASE1_REPORT.md` — Phase 1 checklist, test report, decisions and known issues.

## Tests
```
cd tests && npm install && npm test        # full headless suite (~1 min)
npm run test:soak-realtime                 # optional 10-minute real-time soak with real three.js
```
The harness runs the game in headless Chromium with a fake three.js (fast logic tests, simulated 10-minute
chaos soak) and with the real three.js r128 (rendering, draw calls, screenshots in `tests/out/`).
