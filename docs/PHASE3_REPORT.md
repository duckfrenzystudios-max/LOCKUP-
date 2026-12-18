# LOCKUP — Phase 3 report: The living prison

**Goal (GDD):** the prison runs itself.
**Done when:** you can watch a full day and everyone goes where they should, and sneaking feels tense.

![Spotted after lock-in](phase3-spotted.png)
![Lunch in the mess hall](phase3-mess-lunch.png)

## Checklist
- [x] **Daily schedule and clock.** One day lasts 12 real minutes.
  - Schedule: 06:00 roll call, 06:30 breakfast, 08:00 work, 12:00 lunch, 13:00 yard, 16:00 free time, 18:00 dinner, 20:00 roll call, 20:30 lock-in, 22:00 lights out.
  - Each change rings a bell and shows a banner.
  - The panel under the minimap shows the current period, where you should be (✓ / "… go" / ✗ late) and the next bell.
- [x] **Inmate routines.** 36 inmates (18 on Low, 28 on Medium, 36 on High), 12 per gang, each with their own A Block cell.
  - They walk real A* routes to roll call, their gang's mess table, their job, gang hangouts in the yard, free-time spots (common area, Broadway) and their bunks.
  - Animations: walking, eating, working, sitting, exercising, chatting, sleeping.
- [x] **Guard patrols with vision cones.**
  - 10 patrol routes with day and night shifts (some guards hold posts), 7 tower spotlights, and 4 riot guards with shields who only come out in a lockdown.
  - Cones are 25 m and 70°, drawn on the floor and on the minimap: faint normally, yellow when suspicious, red when they know.
  - Darkness, fog, rain, storms and crowds shorten sight; walls block it, but bars and fences don't.
  - Noise (sprinting, fighting, smashing things) brings guards over to look.
- [x] **Heat (5 stars).**
  - Raised by: being out of place after the grace period, being out after lock-in, being outside the walls, fighting in sight of a guard, hitting a guard (+2), and running from a frisk.
  - Effects: 1–2★ guards stare and follow; 3★ frisk on sight; 4★ chase; 5★ full lockdown (siren, riot guards).
  - Drops when nobody can see you; it drops fastest when you hide in your cell.
- [x] **Frisks.** The guard walks up, "Hands on the wall", and you're clean (no items until Phase 5). Heat drops to 1.5★.
- [x] **Getting caught → solitary.** "BUSTED!", fade out, a night in the Pit (a small room), then 06:00 roll call in your cell. Heat is reset to 0 and the day counter goes up.
- [x] **Sleep.** E at your own bunk from 20:00 skips to morning roll call. It refuses with 3★ or more.
- [x] **NPC level of detail.**
  - Under 30 m: full AI every step. 30–80 m: simple animation and faster walking. Over 80 m: hidden and moved on a timetable.
  - At most 40 fully active. Paths are queued (a few per step, with a time budget).
- [x] **The 3 gangs and reputation.**
  - The gangs:
    - **Kettle Boys:** white caps, mess hall turf, kitchen jobs.
    - **Yard Kings:** yellow caps, yard turf, laundry and workshop jobs.
    - **The Ledger:** teal caps, library turf, library jobs.
  - Reputation levels run Enemy → Unfriendly → Neutral → Friendly → Family.
  - What changes it: eating at a gang's table (+3), punching a member (−5/−8; their rivals like it), KO-ing a gang brawler (−10).
  - Friendly and Family gangs' brawlers stop picking fights; Enemy gangs come for you first.
  - Inmates greet or snub you by level. Turf outlines and gang colours show on the maps.
- [x] **Map and minimap.**
  - Minimap: inmate dots in gang colours, guards with their cones, and an arrow to where you should be.
  - Full map: guards, your objective, and a panel with day, period, Heat and gang reputation bars.

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **33/33 PASS**

| Test | Result |
|---|---|
| Schedule bells | 10 bells a day, in order, each once (no double "lights out" at midnight) |
| Watch a full day | 28/28 inmates in place at 07:36, 10:30, 14:30, 17:36, 19:24, 21:36, 23:30 and 03:30 (100%). Mess full at meals, yard full at yard time. 43 cells locked at night; yours is never locked. 10 guards on day shift, 6 at night |
| Routes | 432 A* checks (every inmate × every period, from the cell and from the yard): 0 failures, worst 1.6 ms |
| Guard vision | Sees in front and at 26°; not at 43°, not behind, not at 27 m; walls block sight; 20 m visible by day but not at night or in fog; 10 m visible in both |
| Heat chain | Spotted after lock-in → Heat → 3★ frisk (Heat after 1.5) → 4★ chase → caught → solitary → 06:00, in your cell, Heat 0, day 2 |
| Lockdown | 5★ → siren, 4 riot guards out; hiding in your cell takes Heat from 3.5 to 0 in 20 s, and the lockdown ends |
| Sleep | Refused at 15:00. At 21:00 the bunk prompt shows "E — sleep until morning" and you wake at 06:00 on day 2 |
| Gangs | Kettle table lunch +3. Punching a Yard King: Kings −5, rivals +2, he goes down. KO-ing the brawlers lowers their gangs |
| LOD | No NPC on the wrong level anywhere. Fully active NPCs: yard 6, mess 29, A Block 29, docks 1. Sim step during the lunch rush 0.04 ms (fake three) |
| Draw calls (real three) | Mess at lunch 82, yard 127, A Block at night 72, night yard 128 (all High). Boot view at night on High 146. Island sweep worst 123 |
| Prison soak | 10 simulated minutes with Heat on and the clock running, bot roaming and fighting: day 3; 4 frisks, 2 catches, 13 bells; max Heat 5; heap 13.4 → 13.4 MB; 0 errors |
| Phase 1–2 tests | All still pass: moves, fights, chaos soak, island, tour, doors, interiors, weather, map, touch and iPad, file budget |
| Real-time (SwiftShader, Low) | Bot fight 37 fps, CPU frame 1.9 ms, sim 60 steps/s; tour worst CPU frame 1.8 ms |
| File | 384 KB, one HTML file |

## Small decisions (made without asking)
- **Your job is the kitchen** (Mess Hall). During work hours you should be in the mess hall.
- **Your cell (D-7) has a jammed lock**: it never locks, so you can sneak out at night. Every other cell locks at 20:30 once its owner is inside.
- **Grace period:** 30 game minutes (15 real seconds) to get where you should be after a bell.
- **Being outside the walls counts as trespassing** (the fastest-rising Heat).
- **Out of place during the day tops out at about 3★** (a frisk). Only lock-in, trespass, fights and hitting guards can push you to a chase or a lockdown.
- **Yard fights during yard and free time only add a little Heat** (capped at 2★): the yard is where scraps happen.
- **Frisks always find nothing** until items arrive in Phase 5.
- **Any catch means solitary, then 06:00** the next day. Bribes come with the economy (Phase 5).
- **Crowd inmates fall over when punched** (with gang reputation consequences). Full fights with them come in Phase 4. Hitting a guard is +2 Heat.
- **Brawlers:** Lugs is a Yard King, Spud is in The Ledger, Tank is a Kettle Boy (cap colours on their heads). They keep the schedule too, and only fight in the yard during yard and free time.
- **The game now starts at 13:00 (yard time),** so the Phase 1 yard fight is right there.
- **NPCs walk briskly** (about 3 m/s; faster at mid range and when hidden). A day is only 12 real minutes, so everyone has to hustle between bells.
- **Tower spotlights only sweep and spot at night and in fog.** By day the towers just stand watch.
- **Crowd look:** gang-coloured caps (guards wear navy caps). Each body part is one instanced mesh for the whole crowd, which keeps draw calls low; the crowd casts no shadows.
- **Debug panel additions:** show guard cones, No Heat (ghost), Heat +1★, time +1 h, skip to 06:00, get caught. The debug info shows the period, Heat, LOD counts and reputation.

## Known issues
- **Real-device fps is still unverified** (Chromebook, iPad). Headless software GL gives 30–37 fps on Low with the crowd. Draw calls stay under 150 everywhere, but the boot view on High at night is close (146).
- **Crowd NPCs walk through each other** (only the player is pushed aside). Doorways look busy at bell changes, but nobody gets stuck.
- **Inmates hidden more than 80 m away jump to their goal after a timed walk.** You never see the jump, but if you sprint across the map you may find someone has "arrived" a little early.
- **Lunch is tight:** inmates working in the laundry and workshop (on the far side of the cellhouse) reach their seats late in the hour.
- **Frisks and caught scenes are short placeholders** (banner, fade, solitary room). Cutscene polish comes in Phase 8.
- **Guards don't climb to A Block's upper gallery to chase you,** and riot guards don't open locked doors (that waits for Phase 5 keys).
