# LOCKUP — Phase 8 report: Greystone Falls (the finale)

**Goal (GDD):** Greystone Falls. Build the generator blackout, the uprising, the Shaft Seven collapse, the sinking tower, the zipline, the boat chase, the 3 endings and the credits.
**Done when:** the finale plays start to finish at 30 fps on low.

![The uprising: the mob behind you, the riot line in smoke](phase8-uprising.png)
![Shaft Seven coming down behind the ore cart](phase8-cart.png)
![The Voss fight on the sliding office floor](phase8-voss.png)
![Leap of faith: the zipline to the lighthouse](phase8-zip.png)
![Off the Stone: the boat chase and the chopper](phase8-chopper.png)
![Dawn: Voss on the dock](phase8-dawn.png)

## Mission 12: Greystone Falls
It starts from your cell the night after Mission 11 ("Tomorrow night the Stone falls: get some sleep"). It's one mission with 26 steps and a checkpoint before every set piece. Each set piece below matches a GDD beat.

| # | Set piece | What you do | Fails if… |
|---|---|---|---|
| 1 | **Lights out** | Storm. Tobias and Quill pull every cable on the generator: *CLUNK.* Every light on the Stone dies and every cell door opens at once. Run out to the Yard. ★ Take Milo, and wake Pops in his cell | — |
| 2 | **The uprising** | Around 150 inmates pour into the Yard behind you, in two wings either side of you so you can still see. A riot line of 4 shield guards blocks the gate, and one of them pins Tobias against the weights. Throw 💨 **smoke bombs** (3; the guards cough and their shields drop) and knock down 3. ★ Free Tobias by taking down his guard | you get knocked out |
| 3 | **Shaft Seven blows** | Down the Pit lift with Sparrow. Grab the 🧨 dynamite at the work camp, then plant 3 charges in Shaft Seven (a "fuse" timing mini-game each). Sparrow lights the fuses. Ride the ore cart out while **a wall of rock chases you down the tunnel**. ★ Brake at the camp so Sparrow can jump in | the rockfall catches the cart |
| 4 | **The falling tower** | BOOM. You come up in the quarry and the ground under the Warden Tower gives way. **80 seconds** to reach the tower door. Climb the vent shaft as the tower lurches twice (press use to hold on or slide 5 m), kick in the grate, and crack Voss's safe (a mini-game) for the 📒 **ledger**. ★ Take Quill's pardon papers from the desk. **Voss** attacks: a short fight on an office floor that tilts and slides you west | the tower sinks first / Voss knocks you out |
| 5 | **Leap of faith** | Smash the north window and ride the zipline from the tower roof to the lighthouse. **Two searchlights** hunt along the cable: steer left/right to swing out of them, pull back to slow down | a light holds you for about a second |
| 6 | **Off the Stone** | Reyes has the supply boat. Race down the east coast through 15 buoy gates to Port Halden, past seeded rocks and 3 **patrol boats** that chase and ram. A **helicopter** joins at the 4th gate and its spotlight trails you. **Drift** (block) to charge **nitro** (sprint/dodge), a DRIFTSTAR nod. Behind you, the Warden Tower slides into the sea | engine wrecked (hull 0), boxed in by patrol boats, or held in the chopper's light for 4 s |
| 7 | **Dawn** | The tower lies on its side in a flooded crater. The ledger is on the news. On the dock, Reyes leads Voss away ("You have the right to remain quiet. I'd use it."). Then your ending, and the **credits** | — |

### The 3 endings (from the crew you kept with you)
There are five optional ★ moments in the finale. Each one is shown in the hint line and none of them is required:
- **Milo:** "Stick with me" during lights out.
- **Pops:** wake him in his cell.
- **Tobias:** knock down the guard pinning him.
- **Sparrow:** brake for her on the cart.
- **Quill:** take his pardon papers from Voss's desk.

| Ending | How | What you see |
|---|---|---|
| 1 · **Alone on the water** | fewer than 2 of Tobias, Sparrow and Quill | Your name is cleared, but the crew is still on the Stone. The card tells you that keeping your crew gives a better ending |
| 2 · **The Crew** | at least 2 of Tobias, Sparrow and Quill | You walk off the Stone together, and Tobias gets a line on the dock |
| 3 · **The Full Takedown** | all three, plus Milo and Pops | Pops and Milo get out too ("I want a sandwich. And a window.") and the Stone closes for good. 🏆 **Unlocks the gold jumpsuit** |

### After the credits
- You're in **free roam at the Supply Docks at 07:00**, with no Heat ("FREE ROAM · The Stone has fallen"). The tower stays in its crater, a fence keeps you off it, and its door says "The Warden Tower is in the sea now".
- **Sandbox opens fully:** every door is unlocked, including Intake, the Laundry and the Workshop, which were locked in the sandbox build until now. This survives a reload.
- **The gold jumpsuit** appears in the pause menu once you've earned it. It's a toggle that persists. Endings you've seen are remembered too, in the `lockup.progress8` key, separate from the save.

### Debug panel
New buttons: **Story: M12 Greystone Falls**, plus a jump to each set piece: **uprising, cart ride, tower, Voss fight, zipline, boat chase, credits**.

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **76/76 PASS**

All 70 Phase 1–7 tests still pass. Two were extended: the story playthrough now runs 1–12, and the story soak plays all 12 missions. There are 6 new tests:

| Test | Result |
|---|---|
| **STORY PLAYTHROUGH 1–12** | New game → the autopilot plays all twelve in order: **M1 53 s · M2 7 s · M3 63 s · M4 47 s · M5 50 s · M6 59 s · M7 110 s · M8 84 s · M9 96 s · M10 88 s · M11 69 s · M12 250 s**, 0 retries. It ends with the credits, then the tower in the sea |
| **Mission 12 start to finish** | 246 s of game time. Fired: 3 smoke bombs, 3 fuses, the Pit lift, the cart collapse, the ladder, the safe, the zipline, the tower falling, the chopper, 3 nitro boosts, the boat finish, the credits. Ending: full takedown, with all 5 crew moments |
| **The 3 endings** | Skip every crew moment → **Alone** (no gold). Skip Milo + Pops → **The Crew** (no gold). Take them all → **The Full Takedown** (gold unlocked). All 3 endings are remembered |
| Every set piece from a debug jump | uprising ✓ 217 s · mine ✓ 177 s · cart ✓ 145 s · tower ✓ 117 s · office ✓ 83 s · Voss ✓ 73 s · zipline ✓ 59 s · boat ✓ 44 s · credits ✓ 5 s |
| Fail + retry | "The rockfall caught the cart" · "The tower slid into the crater without you" · "You got knocked out" (Voss) · "The searchlight caught you on the line" · "The patrol boats boxed you in" · "The chopper's light held you for the patrol boats" · "The engine gave out: too many hits". Each one goes back to its checkpoint, and the autopilot finishes from there |
| After the story | The tower is down, and its door says "The Warden Tower is in the sea now". The HUD shows FREE ROAM, and Heat stays at 0 even after a debug +★. The gold button is hidden before you earn it, shows after, and toggles on. After a reload: gold is still on, story progress is kept, and Sandbox has 0 locked doors |
| **Draw calls on LOW (real three.js)** | blackout 91 · uprising mob 75 · cart collapse 32 · tower run 56 · Voss fight 58 · zipline 42 · boat chase 44 · boat + chopper 53 · dawn 39 · credits 25 · free roam after 69 (budget 150) |
| Story soak | The autopilot plays all 12 missions (974 s of game time), then the bot roams for 10 simulated minutes. No NaNs, no errors |

- **Frame cost:** in a synced SwiftShader frame, the uprising costs the same as Phase 7's riot (about 85 ms for both, because it's software GL). The 150-inmate mob adds about 3 ms. Game logic during the uprising is about 0.2 ms per frame.
- **File size:** 825 KB of the 1.5 MB budget.

## Bugs fixed along the way (you OK'd fixing these without asking)
- **Pops couldn't be woken:** at his cell door, the "hold it open" prompt beat "Wake Pops", so pressing use just held the door. Crew moments now win over doors and bunks.
- **The cart collapse never started:** it was triggered from the step's per-frame check, which doesn't run during rides. It now starts when the cart step begins.
- **Braking for Sparrow did nothing:** the cart code overrode the brake. It now listens to a brake request.
- **Boat steering and the zipline anchor:** the boat steered away from its target (wrong angle order), and the cable's start point had its height and depth swapped. Both are fixed.
- **Searchlights trailed behind you on the zipline,** so they never caught anyone. They now lead you slightly, so an idle rider gets caught in about 11 s and a steering one gets through.
- **An idle boat could never lose,** so a "boxed in by the patrol boats" fail was added.
- **The uprising mob spawned behind the camera** and later swamped it. It now spawns around you, forms two wings with a lane down the middle, and hides inmates right in front of the lens.
- **After the story, the HUD still said "out of bounds"** and Heat still counted (this was a Phase 7 known issue). Post-story free roam now has no Heat and shows its own HUD.
- **The finale "FULL LOCKDOWN — hide" banner** contradicted the uprising. It now says "THE UPRISING · Break the riot line!".
- **The tower's far-away silhouette stayed upright** when the real tower tilted (you saw a ghost tower at dawn). It's now a separate mesh that hides once the tower moves.
- **The post-story fence blocked pathfinding** even while it was off. The A* and tour-bot tests caught it, because nothing could path to the Warden Tower. The nav grid now ignores the fence while it's off.
- **Test fixes (no game change):** the 1–11 playthrough is now 1–12. The Phase 7 check that "the Warden Tower is open after the story" now expects it to be in the sea.

## Small decisions (made without asking, per the GDD)
- **Loyalty is earned in the finale itself**, through the five optional ★ moments, rather than tracked across earlier missions. It's visible, fair and replayable, and each ending is one run away.
- **Ending rules:** 2 of the 3 core crew (Tobias, Sparrow, Quill) gives "The Crew". All five, including Milo and Pops, gives "The Full Takedown".
- **The tower falls west into a flooded crater**, not into the open sea. It stands 70 m inland, so the collapse floods the old mine workings under it. It starts tilting during the escape and goes over while you're on the boat.
- **The tilting office** is a camera roll plus a floor slide that pushes everyone west. The walkable floor stays level, so nobody falls through a tilted collider.
- **The zipline was "pre-rigged"** by Reyes from the lighthouse gallery to the tower roof. It's visible from the island before the finale as a hint.
- **The boat chase runs down the east coast to Port Halden**, then across to the mainland pier (15 gates, about 40–60 s).
- **"Hundreds of inmates"** are 150 instanced figures in one draw call, so the mob costs about 4 draw calls.
- **Thrown chairs:** the Yard's plastic chair (Phase 1) can still be grabbed and thrown in the uprising. Smoke bombs are the new tool, because the GDD's riot shields block thrown chairs from the front.
- **Credits** are skippable (use, dodge or tap) and run about 34 s.
- **Teen-safe:** Voss is arrested, nobody dies, the "released" men walk out alive, and there are no guns. The patrol boats ram and the chopper only shines a light.

## Known issues
- **By-hand playthrough:** the autopilot plays the finale with the same controls a player has. A real person should still play it on a Chromebook and an iPad, especially the zipline steering and the boat (drift + nitro) on touch.
- **Frame rate:** headless SwiftShader is a software renderer. The uprising costs the same as the Phase 7 riot there (about 85 ms per synced frame for both), and the mob adds about 3 ms. Draw calls are 25–90 on low. The real 30 fps check still needs a device.
- **Boats and the island:** patrol boats steer around rocks but can clip a shoreline corner for a moment.
- **Dialogue:** first draft, like Phases 6–7.
