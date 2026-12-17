# LOCKUP — Phase 1 report: Feel and foundation

**Playable file:** `index.html` (one file, 160 KB, three.js r128 from cdnjs, all art and audio made in code).
**Status:** Phase 1 complete, waiting for written approval before Phase 2.

## Phase 1 checklist (from the GDD)
- [x] Engine: renderer, quality tiers (Low / Medium / High / Auto), fixed 60 Hz simulation separate from rendering
- [x] Input: keyboard (WASD + mouse, or arrows + J/K/L), touch, gamepad
- [x] Chase camera: auto-follows, keeps the current opponent in frame, stays inside the walls; mouse look is optional
- [x] Player with a jointed body and code animations: idle, walk, run, sprint, punch combo, heavy, block, dodge, grab, throw, knockout ragdoll, get up (plus slam, taunt, carry)
- [x] 60 m × 60 m test yard with walls, a table and a chair
- [x] 3 dummy inmates who fight back with basic AI
- [x] Hit-stop, screen shake, POW effects, sound effects for hits
- [x] Debug panel, test harness, title screen, loading bar
- [x] Owner notes: dedicated Dodge touch button (swipe still works); Safari pull-to-refresh, pinch-zoom, double-tap zoom and long-press blocked; debug panel opens by triple-tapping the FPS counter or the top-left corner
- Not built (later phases, per the GDD): island map, missions, items, guards, story

## Test report (headless Chromium, `node tests/run-tests.cjs`): 13/13 passed
| Test | Result |
|---|---|
| Boot (fake three.js) | Title in about 0.2 s, no errors |
| Boot (real three.js r128) | Title in about 0.25 s (local file); draw calls including the shadow pass: Low 61, Medium 102, High 102 (budget 150) |
| three.js fails to load | Clear message and a Retry button |
| Every menu | Title, Settings (every option), Controls, Pause (Resume, Restart, Settings, Controls, Quit) by keyboard and mouse; settings survive a reload; window blur pauses |
| Debug panel | Opens with the ` key, triple-click on the FPS counter, triple-click on the corner; all 14 buttons work |
| Every move | 3-hit combo (25 damage, 3rd hit knocks back), haymaker charge and launch, block, parry, guard break, grab then throw, grab then slam, throw into another inmate, throw into a wall, dodge invincibility, walk/run/sprint at 4/7/9 m/s, stamina runs out, taunt, chair pick-up/throw/hit, KO for 8 s then get up, yard cleared, player KO and recovery, mashing to escape a grab |
| 5-minute fight (bot against the real AI) | 27 inmate KOs, 5 yards cleared, inmates landed 96 hits on the bot |
| 10-minute chaos soak (simulated, 36,000 steps) | No errors, no NaN, nobody out of bounds, heap flat at 10 MB, particle pool bounded |
| 10-minute real-time soak (real three.js, Low) | Passed, no errors (run separately: `npm run test:soak-realtime`) |
| iPad touch | Stick moves the player, Dodge button, swipe dodge, two-finger move + punch, hold to charge, block, grab, triple-tap debug, pause by tap; touchmove and gesture events blocked |
| iPhone landscape | All touch buttons on screen with no overlaps |
| Real-time fight on Low | Simulation holds 60 steps/s; sim step about 0.05 ms, CPU frame about 0.5 ms |
| File budget | 160 KB, no asset files, three r128 from cdnjs |

**Performance caveat:** the headless browser renders with software GL, so its fps is not a real Chromebook or iPad figure. CPU cost per frame is tiny, draw calls are within budget, and Auto quality drops a tier if a device can't keep up. A check on a real Chromebook and iPad is still worth doing.

## Small decisions I made
1. **Player knockout lasts 4 s** (inmates use the GDD's 8 s) so the player is never sitting out for long.
2. **Only the player can parry.** Inmates block sometimes, but never parry, and deal 70% damage. Inmates have 80 HP and the player 100. The player's health refills out of combat after 4 s.
3. **The punch fires on press.** Keep holding past 0.26 s and it turns into a haymaker charge (up to 1 s, auto-release at 1.1 s).
4. **Block lasts at least 0.2 s,** so a quick tap still gives the full parry window.
5. **Grab:** then punch = slam, grab = throw. After 2.4 s the victim breaks free (a shove). When the player is grabbed, mashing any button breaks free. Fast grab→throw presses are buffered.
6. **Input buffer of 0.3 s:** a button pressed during an attack's recovery fires as soon as the fighter is free.
7. **Thrown bodies** bounce off walls and the table and bowl over other inmates. The extra environment damage stays in Phase 4.
8. **The chair** is a pick-up-and-throw prop. Swinging it as a weapon stays in Phase 4.
9. **Taunt** plays an animation and makes the nearest inmate come at you. Reputation stays in Phase 3.
10. **The ragdoll** is a spring-driven "flop" on the jointed body, not a physics engine (the GDD says no physics engine).
11. **Mouse look is off by default** (the GDD calls it optional). The camera auto-follows and frames your opponent. Turn mouse look on in Settings.
12. **Keyboard walk = hold C.** On touch and gamepad, push the stick gently to walk.
13. **Auto quality** starts on Low on 4 GB / 2-core devices and on Medium elsewhere. It drops one tier after 3 s below target and never raises itself. Low uses blob shadows. The NPC-count part of the tiers waits for Phase 3, since Phase 1 has only 3 NPCs.
14. **Swipe dodge** = a swipe on the stick side released within about 0.23 s. Holding the stick is always movement, so the two never conflict.
15. **Debug panel** holds only Phase 1 tools: god mode, one-hit KOs, passive AI, bot plays, chaos bot, free camera, hitboxes, slow-mo, KO all, revive, heal, reset, quality, touch UI. Mission skip, items, time, nav grid and vision cones come with their phases.
16. **Settings are saved in the browser** with a version number and a migration step. Game saves stay in Phase 5.
17. **The game file is `index.html`,** so it can also be hosted on GitHub Pages.

## Known issues
- **Safari edge swipe:** iPhone Safari's back-navigation swipe from the screen edge can't be blocked by a web page. Adding the game to the Home Screen avoids it. Pull-to-refresh, pinch and double-tap zoom are blocked.
- **Camera clipping:** the camera can clip into an inmate standing right behind the player.
- **No real-device fps yet:** frame rates on real Chromebooks and iPads still need checking. The headless numbers above are software rendering.
- **DRIFTSTAR reference:** it arrived after Phase 1 was built. It is saved in `docs/reference/` and will guide look and feel from Phase 2 on.
