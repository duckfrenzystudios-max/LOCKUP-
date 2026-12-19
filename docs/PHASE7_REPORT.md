# LOCKUP — Phase 7 report: Story part 2 (Missions 7–11)

**Goal (GDD):** story part 2, Missions 7–11: the tournament, the chapel basement, the riot, C Block, the mine, rail carts and the Warden Tower.
**Done when:** Missions 1–11 play through in the harness and by hand.

![The mine: the hub under C Block](phase7-mine-hub.png)
![The work camp and the drill](phase7-mine-camp.png)
![Shaft Seven](phase7-shaft-seven.png)
![The chapel service, Mission 8](phase7-chapel.png)
![The ore cart](phase7-cart.png)
![The Warden Tower vent shaft](phase7-ladder.png)

## The five missions
| # | Mission | What you do | What's new |
|---|---|---|---|
| 7 | **King of the Yard** | Night fight tournament at the Yard ring (the guards are paid to look at the moon): 3 rounds, then King Dez. Win and **Big Tobias** walks with you. Next morning: Nurse Okafor and **Sparrow** in the Infirmary, then **Quill** in the Library. | The tournament as a story fight. **Opens the Chapel.** Your crew: Tobias (muscle), Sparrow (locks and vents), Quill (forgery) |
| 8 | **Blueprints** | Sunday service. Officer Brick naps in the back pew. Pick the vestry lock while he sleeps (Sparrow's lockpick), crawl down the floor vent, through the duct to the records room, copy the old mine maps (a mini-game), and get back to your pew before the 4-minute sermon ends. | Stealth against a sleeping/waking guard, crawling in vents, a timed mission. **Opens B Block and C Block.** Quill spots **Shaft Seven**: "sealed 1961", with "ACTIVE" in fresh pencil |
| 9 | **Riot** | Tobias "nudges" a table into a Kettle Boy. In the riot, take down 2 riot guards (shields block from the front: grab them from behind), grab the 🪪 keycard from the empty Guard Barracks, hit the release panel to free the gang bosses, then run back to Tobias in 75 seconds. Captain Reyes knows somebody planned it, and Voss sends you to C Block, "the Pit". | Riot squads with shields, a timed escape. **Opens the Guard Barracks** (for good: in the mission it's open because the riot empties it) |
| 10 | **The Night Shift** | 3 a.m. Two Night Shift guards march you down the Pit's cage lift into **the mine**. Work the drill (a silver seam), then sneak down the dark south tunnel to Shaft Seven while a guard walks his beat (stay out of the lamplight, hide in the side niche). At Shaft Seven: a wall of names, every one "released" on paper, and fresh chalk: *NIGHT SHIFT. WE ARE STILL HERE.* Ride the ore cart out and the cage lift back up before the count. | **The mine** (a level 24 m underground), darkness, the ore cart, cage lifts |
| 11 | **The Fixer** | Sparrow picks your cell and lends you a guard uniform. Down the Pit lift, across the empty mine, up the old Shaft Seven ladder into the **Warden Tower** lobby. Stroll past Officer Pratt in uniform, climb the vent shaft to the duct above Voss's office, and record Voss and **Cole Mercer** (the fixer who framed you) doing a deal over the silver. Climb back down, and Captain Reyes is waiting… and she listens to the tape. | **The Warden Tower**, ladders, a recording mini-game. **Opens the Warden Tower. Captain Reyes is on your side.** Ends with "Mission 12 is coming in the next update" |

Missions 7, 8 and 9 start from a ▶ marker (King Dez at the ring, Quill in the library, Tobias in the yard). Missions 10 and 11 run straight on (you're in C Block now, and the Night Shift comes for you). After Mission 11 you're back in your A Block cell at 23:00, free to roam. The mine stays open under C Block.

## Checklist
- [x] **Missions 7–11**, with cutscenes, objectives, markers, hints, checkpoints and retries, using the Phase 6 mission engine.
- [x] **New cast:** Big Tobias, Quill, Sparrow, Nurse Okafor, Cole Mercer, Chaplain Abbott, and two Night Shift guards. Each has a place and a routine, like the Phase 6 cast.
- [x] **The chapel** is now a real building: a porch tower, the nave with pews, an altar and organ pipes, the locked vestry, and a **basement** (y −3.6) reached through a floor vent and a crawl duct, with the old records cabinet.
- [x] **C Block "The Pit"** interior: two rows of cells (yours is C-2), solitary, a guard desk and the Pit hatch with its cage lift.
- [x] **Guard Barracks** interior: the armory cage and keycard hook, holding cells with a release panel, a CCTV desk and bunks.
- [x] **Warden Tower** interior: the lobby (Officer Pratt's desk), the old mine shaft hatch, a 26 m vent-shaft ladder, the duct above the office, and Voss's office (desk, safe) at the top.
- [x] **The mine**: a separate level 24 m under the island, in the space the GDD shows: the hub under C Block, the drift tunnel, the work camp with the drill, the flooded stub, the south tunnel with a side niche, the link tunnel, **Shaft Seven** under the Warden Tower, an adit to the quarry, and the quarry's own old cage lift. Timber props, lamps, rails, a "sealed 1961" sign and the wall of names.
  - **Darkness:** guards see you 16 m away under a lamp, and only 3.5 m in the dark (+3 m if you sprint).
  - **Rail carts:** an ore cart runs from Shaft Seven back to the hub. Hold forward to go faster, block to brake.
  - **Cage lifts** (the Pit, the quarry), **ladders** (Shaft Seven, the tower vent shaft: hold forward to climb, back to go down) and **vents** (crawl, with a low, close camera).
  - Underground, the sky, sea and surface are hidden. Only the mine draws (30–33 draw calls).
- [x] **Story locks:** the Infirmary opens after M6, the Chapel after M7, B Block and C Block after M8, the Guard Barracks after M9, the Warden Tower after M11. The "Mission complete" card lists each one.
- [x] **Debug panel:** buttons for Missions 7–11 and "Teleport: the mine".
- [x] **Saves:** saves work mid-mission in M7–M11 (and in the mine). As in Phase 6, a mid-mission save restarts that mission.

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **70/70 PASS**

All 64 Phase 1–6 tests still pass (3 checks updated for the bigger cast, see below), plus 6 new ones:

| Test | Result |
|---|---|
| **STORY PLAYTHROUGH 1–11** | New game → the autopilot plays all eleven in order with real walking, fighting, sneaking and mini-games: **M1 53 s · M2 7 s · M3 63 s · M4 47 s · M5 50 s · M6 59 s · M7 116 s · M8 84 s · M9 100 s · M10 87 s · M11 68 s**, 0 retries. Every mechanic fired (the tournament, copying the maps, the drill, the cart, the keycard, the recording). Every Phase 7 door is open afterwards and you end above ground |
| Every mission 7–11 from a debug skip | M7 ✓ 113 s · M8 ✓ 64 s · M9 ✓ 137 s · M10 ✓ 86 s · M11 ✓ 69 s |
| Fail + retry | Brick wakes and sees you → "Brick woke up and saw you sneaking". The M9 escape timer runs out → "The riot squad cornered you". KO'd in the riot → "The riot squad flattened you". In a guard's lamplight in the mine → "A Night Shift guard saw you in the lamplight". Past Pratt with no uniform → "Pratt recognised you". Too many misses on the mic → "Voss heard you in the vent". Each one goes back to its checkpoint |
| World mechanics | Story locks on the 5 new doors. Crawling in the chapel vent (camera capped). The tower ladder climbs 26 m. The Pit lift goes down to −24. Dark range 16 m by a lamp / 3.5 m in the dark. Nav paths through the mine. The cart rides Shaft Seven → hub. The mine floor and the surface above it are separate floors. Picking the vestry lock re-bakes the nav grid |
| Saves mid-mission | Save in M8 (in the basement duct), M9 (in the barracks), M10 (in the mine) and M11 (in the tower duct) → load → the same mission restarts at its start point, and the autopilot finishes it |
| Story soak | The autopilot plays all 11 missions (734 s of game time), then the bot roams for 10 simulated minutes with the clock running, to day 12. No NaNs, no errors |
| Draw calls (real three.js) | Mine hub 30, camp 32, tunnel 33, Shaft Seven 32, ore cart 26, chapel 66, basement 61, C Block 87, barracks 72, tower lobby 43, tower duct 58, the ladder 63 (budget 150) |

- **File size:** 753 KB of the 1.5 MB budget.

## Bugs fixed along the way (you OK'd fixing these without asking)
- **Locked doors were baked into the nav grid at load.** A door the story opened later (the barracks, C Block) stayed a wall for pathfinding, so NPCs and the autopilot couldn't get through. The grid around a door is now re-baked when its lock changes. A Block's cell doors are skipped, because they flip every night.
- **Mission 7 couldn't start at the ring:** the tournament sign-up beat the "▶ start Mission 7" prompt, so you'd get a normal tournament instead of the story. The mission prompt now wins.
- **Mid-mission saves underground:** loading put you back where you saved (a vent, the mine, a tower floor) but restarted the mission from step 1, which could leave you stuck. A mission restarted from a save now puts you at its start point.
- **The Pit lift refused you in free roam** after the story. It now works once Mission 10 is done.
- **Debug skip trapped you in buildings:** skipping back to an earlier mission re-locked the building you were standing in. You're now moved to the yard.
- **Floors under floors:** colliders, the ground check, water, stuck recovery and safe spots all assumed nothing was underground. They now know about the basement and the mine (a solid in the mine has its own base, so it doesn't reach up through the yard).
- **"Mission complete" cards** now list the doors each mission really opens (the Infirmary opens after Mission 6; the card used to say Mission 7).
- **Test fixes (no game change):** the cast check now allows 17 cast members (it expected exactly 10). The full-day check counts crowd inmates in cells, because story-cast inmates have no cell. The gang-rep check allows Kettle rep to drop, because beating Kettle fighters in the M7 tournament costs rep.

## Small decisions (made without asking, per the GDD)
- **The mine route to the tower:** you get into the Warden Tower in M11 through Shaft Seven's old ladder, which comes up through a hatch in the tower lobby. It ties the mine to the tower and explains why Shaft Seven is "active".
- **Reyes's motive:** she signed the release forms for the "released" men herself, so the tape makes it personal. She's now Captain Reyes.
- **Mercer and the frame:** on the tape Mercer says he framed you once. That's the hook for Mission 12, so it isn't explained yet.
- **Autopilot assists (harness only):** in the riot the bot gets a finisher assist on a shielded guard after 10 s of trying, and it heals at 30% HP in the tournament. Real players don't get these.
- **Brick's nap cycle:** 5 s awake, 10 s asleep, so a careful player always has a window. The chapel pews and the vestry count as hiding spots.
- **Mine guards walk set beats** instead of using the normal patrol AI, so sneaking past them is fair and learnable.
- **Darkness numbers:** 16 m near a lamp, 3.5 m in the dark, +3 m when you sprint.
- **C Block doors don't use the A Block cell system**, so the night lock-in doesn't fight the story.
- **Teen-safe:** the "disappeared" prisoners are alive, working in the mine ("WE ARE STILL HERE"). No deaths, no blood, no guns.

## Known issues
- **By-hand playthrough:** the harness autopilot plays all 11 missions using the same objectives, markers and controls a player has. A real person still needs to play 7–11 on a Chromebook and an iPad, especially the ladder (hold forward) and the cart controls on touch.
- **Free roam outside the walls:** after the story, in the mine during yard time, the schedule HUD says "out of bounds". Guards can't follow you down there, but the heat still counts.
- **Frame rate:** headless SwiftShader reports 10–34 fps (software GL), so the real-device 30 fps check still needs a human.
- **Dialogue:** first draft, like Phase 6.
