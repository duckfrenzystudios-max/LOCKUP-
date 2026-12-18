# LOCKUP — Phase 2 report: Greystone Island

**Playable file:** `index.html` (one file, 299 KB, three.js r128 from cdnjs, all art and audio made in code).
**Status:** Phase 2 complete, waiting for written approval before Phase 3.

## Phase 2 checklist (from the GDD)
- [x] The full 500 m × 500 m island, walkable: terrain with cliffs, beaches and coves, sea all round, the mainland (Port Halden) on the horizon
- [x] All zones in greybox-plus (blocky but coloured), 22 places in all:
  - **Prison buildings:** Yard, A Block, Mess Hall & Kitchen, Library, Intake, Laundry, Workshop, B Block, Infirmary, Guard Barracks, C Block "The Pit", Chapel, Water Tower
  - **Outside the walls:** Supply Docks, Warden Tower, Lighthouse, Old Quarry, Shipwreck, Sea Caves, Cove Beach, Pine Grove, North Cliffs
- [x] The prison wall: four sides, corner towers and razor wire. Gates:
  - **South Gate** and **Service Gate:** open in free roam.
  - **Warden's Gate:** locked, keycard (Mission 11).
- [x] Doors and gates:
  - Doors open as you walk up and never close on anyone. E holds a door open.
  - Locked doors rattle and say what opens them ("Opens in Mission N").
- [x] Walk-in interiors (roofs lift off while you are inside):
  - **A Block:** two tiers of cells, with your cell D-7 open, plus galleries, bridge, stairs and showers.
  - **Mess hall:** kitchen, counter, 12 tables and the Kettle Boys' table.
  - **Yard:** fight ring, basketball, gym, bleachers, guard booth and flagpole.
  - **Library:** shelves and Pops' desk.
- [x] Zone chunk loading:
  - Boot builds only the yard area. The rest of the island streams in, nearest first, in 3 ms slices while you play (about 1 s).
  - Interiors build the first time you come near. Far zones are distance-culled.
- [x] Navigation grid: two layers (the ground, plus A Block's upper tier) with A* paths. A tour bot uses it to walk the whole island on its own.
- [x] Minimap (north-up, view cone, clock and weather) and a full-island map (M, tap the minimap, Pause → Map, or gamepad Back)
- [x] Landmarks you can steer by from anywhere: Warden Tower, Lighthouse (beam at night), the flagpole and the water tower
- [x] Weather (clear, overcast, fog, rain, storm with lightning and thunder) and day–night lighting (12-minute days, stars and moon, lamps and windows glow at night)
- [x] "Nothing boring for more than 30 m": signs to read, doors, and crates, barrels and bins to smash. Every reachable spot is within 21 m of one, and breakables respawn.
- [x] Frame rate holds across the island: under 150 draw calls everywhere at every quality, day and night, and CPU frame about 1 ms
- Not built (later phases, per the GDD): guards and schedules, missions, items, crafting, story

## Test report (headless Chromium, `node tests/run-tests.cjs`): 23/23 passed
| Test | Result |
|---|---|
| Phase 1 tests (13) | All still pass: boot, menus, debug panel, every move, 5-minute AI fight, 10-minute chaos soak, iPad/iPhone touch, real-time fight, file budget |
| A* between every pair of zones | 22 zones, 231 pairs, all connected; longest walk 851 m; about 10 ms per path |
| Tour bot | Walked to all 22 zones on its own in 11.3 simulated minutes, with no failures |
| Points of interest | 530 points of interest (signs, doors, breakables); worst gap from any reachable spot is 20.6 m |
| Doors and gates | 25 in all. Walked through all 8 open ones; all 17 locked ones stay shut, block you and show their lock message |
| Interiors | A Block, mess hall and library each build, show while inside, lift the roof and set "indoors"; going back outside restores everything |
| Weather and time | All 5 weathers. Rain draws outdoors and never indoors. Storm: 10 lightning strikes in 90 s. 30 s of play = 1 game hour. Night at midnight, day at 13:00 |
| Map | M, minimap tap, big-map tap, Pause → Map, Esc; the minimap shows only in play |
| Draw calls, whole island | Every zone × 4 view directions × Low / Medium / High, day and night. Worst draw calls (budget 150): Low 98, Medium 98, High 104, High at night 112. Most triangles: about 182 k (A Block, High) |
| Island free-roam soak (10 simulated min) | Tour bot, teleports and weather changes. No errors, nobody off the island or inside a wall, inmates stay in the prison, heap flat at 14.3 MB |
| Real time: streaming + 40 s tour (real three.js, Low) | Island streamed in 0.8 s of play; CPU frame 0.4–1.1 ms everywhere |

**Performance caveat:** headless rendering is software GL, so its fps is not a real Chromebook or iPad figure. Draw calls, triangles and CPU cost are measured and within budget. A check on a real device is still worth doing.

## Small decisions I made
1. **Map coordinates follow the GDD:** x is east and z is north (in the engine, north is −z). The yard is at (250, 240), as in the GDD's map table.
2. **Inmates stay in the yard** for now. The yard is the fight space until Phase 3's living prison gives them schedules. The player can roam anywhere.
3. **The game starts at 12:30 in clear weather.** A day lasts 12 real minutes. Weather rolls every 2.5–5.5 game hours, and storms are more likely at night (the GDD's "night storms").
4. **C Block is shifted a little east (x 152)** so it fits inside the wall with room for a path.
5. **The yard fence gates, the South Gate and the Service Gate are open** so the whole island can be explored. The Warden's Gate needs a keycard (Mission 11).
6. **Only the four GDD interiors are walk-in.** Other buildings have locked doors that say which mission opens them, so later phases can fill them in.
7. **The quarry floor sits just above sea level** (−3.2 m) so it stays dry, with a rock face on the north side.
8. **Deep water is off limits for now** ("Brrr! Too cold to swim"). You can paddle on beaches, but there is no swimming yet.
9. **Breakables** (crates, barrels, bins) are scattered to fill empty stretches. Punching or throwing someone into one smashes it, and it comes back after 60 s once you've walked away.
10. **Signs** can be read with E. They carry island lore (the Iron Co. quarry, the S.S. Halden wreck, Port Halden).
11. **Roofs lift off while you are inside** (a cutaway view). The camera stays under the ceiling and won't clip through walls.
12. **Draw-call budget:**
    - Trees are 4 instanced batches with no shadows.
    - Only fighters' bodies, heads and legs cast shadows, and only within 14 m.
    - Inmates more than 60 m away are hidden, and lamp light pools only draw within 70 m at night.
13. **Landmark silhouettes** (Warden Tower, lighthouse, flagpole, water tower) stay visible through fog, so you can always find your way.
14. **Debug panel additions:**
    - Tour bot, nav-grid overlay, +3 hours, freeze time, cycle weather, build the whole island now.
    - Teleport buttons for every zone.
    - The info readout shows position, zone, time and stream progress.
15. **New test hooks:** `LOCKUP.world.*` exposes paths, coverage, doors, environment, teleports, tour and the draw-call breakdown.

## Known issues
- **Locked interiors:** buildings other than A Block, the mess hall and the library can't be entered yet (by design, see decision 6).
- **Cutaway look:** you can see the sky above the walls while indoors.
- **Inmates only fight in the yard.** Elsewhere on the island it's quiet until Phase 3 adds guards and schedules.
- **Real-device fps is still unverified** (Chromebook, iPad). Auto quality drops a tier if a device struggles.
- **Safari edge swipe:** iPhone Safari's back-navigation edge swipe still can't be blocked by a web page (unchanged from Phase 1).

## Map redesign (Phase 2 rework, on request)

The user asked for a tighter, Alcatraz-style prison and a tall, rugged island instead of square grids.

**Island:** a tall rugged rectangle (about 256 m wide × 456 m long, x 122–378, z 26–482). The coastline is jagged and noisy, with cliffs nearly all the way round and three small beaches (Cove Beach, the Shipwreck and the Sea Caves). The land rises into highlands at the north end (Warden Tower, Quarry, Lighthouse, North Cliffs). The Supply Docks sit at the south tip, and a single road climbs from them to the prison.

**Prison:** one packed, walled block (176 × 212 m), with walls 9 m high. There are gun towers on every corner and in the middle of each long side.
- **Sally Port:** the only way in. A fenced cage runs between two gates, with a gatehouse and a catwalk overhead.
- **South service strip:** Laundry, Intake, Guard Barracks and Workshop sit shoulder to shoulder along a narrow service lane.
- **Main Cellhouse:** one huge building (160 × 94 m, 10 m ceiling, skylights) holding indoor halls:
  - **Broadway:** the central corridor, with a barred checkpoint gate and a gun-gallery catwalk.
  - **Library:** open.
  - **Infirmary:** locked until Mission 7.
  - **B Block:** cells visible behind the bars; locked until Mission 8.
  - **A Block:** open, with two tiers of cells.
  - **Mess Hall & Kitchen:** open; its north door leads out to the courtyard.
- **North courtyard (the only open-air space inside):** the Yard sits in the north-west corner, with the Chapel and the Water Tower beside it. **C Block "The Pit"** has its own razor-wire compound and its own gun tower. The Warden's Gate (locked) is in the north wall.
- **Alleys:** narrow alleys (about 6 m) run between the cellhouse and the outer wall.

**Small decisions:**
- Rooms inside the cellhouse are sub-zones of one interior. Its roof lifts as soon as you step inside.
- The mess door sits 3 m east of Broadway's centre line so it doesn't open straight onto a dining table.
- The old South and Service gates are replaced by the single Sally Port.
- Unused space inside the cellhouse is sealed off as staff areas (you can't reach it).

**Tests:** 23/23 pass.
- Longest A* walk: 699 m.
- POI coverage: worst gap 21.2 m.
- Draw calls: worst 137 (boot, High at night); island sweep worst 94.
- Real-time tour: worst CPU frame 1.24 ms.
- File size: 304 KB.
