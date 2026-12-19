# LOCKUP — Phase 6 report: The opening hour (Missions 1–6)

**Goal (GDD):** the mission engine, the cutscene system (in-engine camera shots and text dialogue), Missions 1–6, all the characters introduced so far, the Intake area and the ferry.
**Done when:** a new player finishes Missions 1–6 without help, and learns every mechanic along the way.

![A cutscene on the ferry](phase6-cut.png)
![Mission 1: the first objective on the ferry deck](phase6-ferry.png)
![Mission 4: the objective box, the marker and the hint](phase6-objective.png)
![Meeting Pops in the library](phase6-pops.png)

## The six missions
| # | Mission | What you do | What it teaches |
|---|---|---|---|
| 1 | **The Ferry** | The ride to Greystone Island in a storm: you meet Milo, stand up to the bullies Lugs, Spud and Tank, walk down the gangway, up the road and through the Sally Port, then the Intake cutscene (Sgt. Reyes, the photo with Officer Pratt, the orange jumpsuit, Warden Voss). | Move, look, punch, combos, haymaker, dodge, sprint, doors, the yellow marker and the minimap |
| 2 | **Lights Out** | Your first night. Milo passes you a note ("Ask for Pops. Library. Burn this."). Hide it in your stash before the 60-second flashlight check, then sleep in your bunk. | The pockets screen, the stash, sleeping, timers |
| 3 | **Roll Call** | 06:00. Pratt counts the far row with his back to you. Lift the supply key from his desk and get back on your spot before he turns. | Vision cones, timing, stealth, interacting |
| 4 | **Wrong Table** | Lunch. The only free seat is at the Yard Kings' table. Beat three Kings, then survive the food fight until the guards break it up. | Block, grab and throw, picking up and swinging trays and chairs, the food fight. **Unlocks gang reputation, gang trading and Sandbox mode** |
| 5 | **Spoon to Sap** | Mama Kettle wants proof you're useful. Search containers for parts, craft a digging spoon and a sock sap in your cell, survive Pratt's surprise cell check by stashing them or using your sock, then deliver them. | Searching, crafting, the stash and the sock, frisks. **Opens the Laundry, the Workshop and the Library** |
| 6 | **The Old Man** | Find Pops in the library. He wants a fake pass. Chain trades: commissary chocolate → King Dez's comic → the Accountant's fake pass → Pops. | Money (bottle caps), the commissary, gang trades, talking to people |

New game starts Mission 1. Missions 2 → 3 → 4 run straight on into each other, like one long first day. Missions 5 and 6 start from a ▶ marker (Mama Kettle, then Pops) whenever you're ready, and you're free to roam in between.

## Checklist
- [x] **Mission engine:**
  - Every mission is a list of steps: cutscene, go to a place, fight, talk to someone, a condition (have an item, be somewhere, a timer), or a mini-game.
  - Objective box (top left), a bouncing yellow marker in the world, the marker on the minimap and the full map, and a control hint that matches your device (keyboard, touch or gamepad).
  - **Checkpoints and retries:** failing a step (KO'd in a story fight, covered in food, caught by a guard, a timer runs out, found with contraband) shows why and takes you back to that step's checkpoint. Your pockets, caps, rep and the time of day go back to how they were. No solitary during missions.
  - A mission banner when it starts, and a "Mission complete" card that lists what it unlocks.
- [x] **Cutscene system:**
  - In-engine camera shots (fixed, moving, two-shot over the shoulder, close-ups), letterbox bars, text dialogue with a speaker name (and their role the first time you meet them), and title cards.
  - Next line: E, Space, a click or a tap on the text box (B or A on a gamepad). Skip everything: the ⏭ button or "Skip cutscene" in the pause menu.
  - The HUD, minimap and pocket bar hide during cutscenes.
- [x] **The cast:**
  - **Milo**, the nervous kid from the ferry, now your cellmate.
  - **Pops**, forty years on the Stone, in the library.
  - **Warden Voss**, in the warden's office.
  - **Sgt. Reyes**, the Broadway checkpoint.
  - **Officer Pratt** (now with glasses).
  - **Mama Kettle**, **King Dez** and **the Accountant** (gold glasses).
  - **Lugs, Spud and Tank**, the ferry bullies (the 3 brawlers in story clothes).
  - Each cast member has a place and a daily routine, and the story moves them for cutscenes. Hair, glasses and beards are new instanced parts.
- [x] **The ferry:**
  - Docked at the Supply Docks: hull, deck, cabin, rails and a gangway, with solid colliders.
  - The opening cutscene sails it in through the storm.
- [x] **Intake:**
  - A real interior: Reyes' desk, the photo wall and the camera, lockers and the jumpsuit counter.
  - **Laundry** (a row of washers, folding tables, linen carts, a drying line) and **Workshop** (work benches with vices, a press, a tool shelf) interiors too.
- [x] **Story locks:**
  - Doors open as the story goes. Intake and A Block open from the start, the Mess Hall after Mission 2, the main cellhouse and the yard after Mission 3, and the Laundry, Workshop and Library after Mission 5.
  - A locked door says when it opens ("🔒 Laundry opens after Mission 5: Spoon to Sap").
  - Gang bosses won't trade before Mission 4.
- [x] **Sandbox:** the Phase 1–5 free-play game, with everything open and no story. It's on the title screen and unlocks after Mission 4 (🔒 until then).
- [x] **Saves:**
  - Story progress saves automatically after every mission.
  - The save is now v2 and includes the story. Continue says "Continue (Mission N)". A save made mid-mission restarts that mission.
  - v1 (Phase 5) saves still load, as Sandbox games.
- [x] **Debug panel:** a button for each of Missions 1–6 (jump straight in) and "Story autoplay".

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **64/64 PASS**

All 57 Phase 1–5 tests still pass (the ones that started free play now go through Sandbox), plus 7 new ones:

| Test | Result |
|---|---|
| Menus | Sandbox shows 🔒 and won't start before Mission 4. New game opens on the Port Halden card. E, Space and a tap each advance one line (1→2→3). Pause → "Skip cutscene" → first objective. The HUD shows "MISSION 1 · THE FERRY · Find your sea legs: walk up to the bow" with the keyboard hint. ⏭ skips the next cutscene |
| **STORY PLAYTHROUGH** | New game → the autopilot plays all six in order, with the chained starts and real walking and fighting: **M1 53 s · M2 7 s · M3 63 s · M4 46 s · M5 50 s · M6 59 s**, 0 retries. Every mechanic step fired (7 story KOs, the roll-call key, crafting a digging spoon and a sap, talking to Kettle, King Dez, the Accountant and Pops) and gang rep came from the story |
| Every mission from a debug skip | Each mission also finishes on its own with no earlier progress: M1 ✓ · M2 ✓ · M3 ✓ · M4 ✓ · M5 ✓ · M6 ✓ |
| Fail + retry | The Mission 2 timer runs out → "failed", back to the step with the note still in your pockets. Getting caught in Mission 5 → a retry (no solitary), pockets restored. A KO in a story fight → back to the fight with the foes at full health |
| Locks, cast, saves | After M2 the Mess Hall is open and the cellhouse and library are 🔒. After M4 they're open and the library is still 🔒. Dealers refuse before Mission 4. "Continue (Mission 3)" restarts Mission 3. A v1 save loads as a Sandbox game (day 7). Sandbox ignores the story locks |
| Phase 6 soak | 10 simulated minutes: the autopilot plays all 6 missions (278 s of game time), then the bot roams with the clock running to day 3. No NaNs, no errors |
| Draw calls (real three.js) | Intro cutscene 62, ferry deck 59, bully cutscene 72, Intake hall 75, cell with Milo 65, Pops 60, Mess Hall objective 74, Laundry 68 (budget 150). The worst title-screen view at night dropped from 152 to 128 |

- **File size:** 666 KB of the 1.5 MB budget.

## Bugs fixed along the way (you OK'd fixing these without asking)
- **Brawlers lagging the game (Phase 3/4 bug):** when a brawler couldn't find a path home, it re-planned the path every frame (about 67 ms a step on bad frames). It now waits before retrying, and warps home if it's far from you.
- **Night draw calls:** at night the moon's shadow pass still drew every fighter and NPC (about 25 draw calls) for shadows you can barely see. Shadows now switch off at deep night and back on at dawn, without rebuilding shaders.
- **Story foes stuck behind tables:** the fight AI walks straight at you, which was fine in the open yard. In the Mess Hall a foe could get stuck on the other side of a table forever. Story foes now follow a nav path when they're blocked.
- **The food fight was nearly unwinnable in the story:** you had to be the very last of up to 28 people still clean. Mission 4 now passes when only 4 are still clean and you're one of them; then the guards break it up.
- **Emotes and minimap dots** crashed on NPCs with no gang (the cast). They now skip the emote and show a yellow dot.
- **A debug action during a cutscene** (e.g. starting a food fight) crashed the cutscene every frame. The cutscene now ends cleanly if something else takes over.
- **Layout:**
  - The objective box covered the pocket bar; it now sits below it.
  - The mission banner was too wide for laptop screens and ran under the minimap; it's smaller now.
  - The minimap covered the ⏭ Skip button during cutscenes; the HUD now hides in cutscenes.
- **Ferry camera:** you started inside the cabin's collider, so the camera was jammed against your back. You now start on the open deck, with the camera looking across it.

## Small decisions (made without asking, per the GDD)
- **Teen-safe trades:** Mission 6 uses a **chocolate bar** where a prison story would use cigarettes.
- **Clock jumps:** starting Missions 4–6 from their marker jumps the clock to the right time of day (lunch, afternoon). The clock doesn't move on its own during a mission's key moments.
- **Pops' side jobs:** Mission 6 unlocks "Pops' side jobs (coming soon)". That's a placeholder until a later phase adds them.
- **Food fight:** in the story you fail only if you're fully covered, and you pass once 4 or fewer are still clean. The Phase 4 food fight in Sandbox is unchanged (last one clean wins).
- **Locks open after missions**, not by key or time, so a new player can't wander into a later mission's area and get lost.
- **Old saves:** v1 saves load as Sandbox games rather than guessing where you are in the story.
- **The bullies:** the 3 Phase 4 brawlers stand in as Lugs, Spud and Tank on the ferry (and as the three Yard Kings in Mission 4), so story fights use the full fighting AI and cost no extra draw calls.
- **Accessories:** hair, glasses and beards only draw within 40 m of the camera. They're too small to see further out, and each one is a draw call.
- **Interiors through doors:** you see into a building through an open outer door from up to 45 m away (was 70 m), which saves draw calls with the 3 new interiors.

## Known issues
- **Playtest:** "a new player finishes without help" was checked with the autopilot bot (which follows the same objective and marker a player sees) and by reading the hints. It still wants a real first-time player.
- **Dialogue:** the writing is first-draft. Lines are short on purpose for younger players, but they'd benefit from a read-through.
- **Frame rate:** headless SwiftShader reports 10–27 fps (software GL), so the real-device 30 fps check on a Chromebook still needs a human.
