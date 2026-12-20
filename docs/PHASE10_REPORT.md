# LOCKUP — Phase 10 report: ship it (v1.0.0)

**Goal (GDD):** ship it. That means music (an aggressive LOCKUP theme plus zone tracks), a full sound pass, UI polish, accessibility (subtitles, colour-blind safe markers, remappable keys), a performance pass, a bug bash, a tutorial review, and version 1.0.
**Done when:** the full test harness passes, no known crash bugs remain, and the owner approves the release.

![Settings: music and SFX volume, captions, colour-blind markers, text size, reduce flashing, remap keys](phase10-settings.png)
![Remap keys: click a row, press a key; a key that's taken swaps over](phase10-remap.png)
![Sound captions (with text size Large)](phase10-captions.png)
![Minimap, normal vs colour-blind (red–green safe): guards become blue squares, objectives become stars](phase10-colourblind.png)

## Owner feedback round (after the first v1.0 build)
![A waypoint: the yellow route on the minimap and a light beam in the world](phase10-waypoint.png)
![The full map: tap to drop a 📍 waypoint](phase10-map-waypoint.png)

| You asked | Done |
|---|---|
| The thumbstick can get stuck if you open another app while moving | **Fixed.** The stick ignored new touches while it still thought an old finger was down, and that finger's "lift" never arrives when the app goes to the background or a menu covers the stick. Now going to the background, a pause, or any menu releases the stick, camera and buttons, and a new finger always takes the stick. A test drags, backgrounds the app, comes back and drags again (it reproduced the bug on the old build) |
| A yellow line to where you're supposed to go on the minimap | **Added.** A yellow route follows the walkable path to your story, job or schedule objective. It re-plans only when you leave it, so it's cheap on Chromebooks. It's on the full map too. If there's no walkable way (a locked door), it shows a dashed straight line instead |
| Be able to set waypoints | **Added.** On the full map (M, or tap the minimap), tap or click anywhere to drop a 📍 waypoint. It snaps to the nearest walkable ground and gets a pink light beam in the world. The yellow line leads there first. Tap the pin again, press "Remove waypoint", or walk up to it to clear it |
| Theme music: catchier, more aggressive, less off-key | **Rewritten** in plain E minor, 152 bpm: Em–C–D–Em, then Em–C–G–D. It has a galloping bass, power-chord stabs on the off-beats, a crash every 4 bars and a snare roll into the loop. The hook is one shout-along motif (E E G E D B) moved through the chords, so every note sits in the chord under it; the old phrygian riff was moved onto other roots, and that's what clashed. The second half doubles the hook an octave higher. A pitch analysis of a recording shows only E-minor notes in the melody and chords. The snare's pitched body is now tuned to B→G, in key for every track |
| The Skip button doesn't work in cutscenes | **Fixed.** On a phone or tablet the invisible touch-control layer sat on top of the cutscene and swallowed taps on **Skip ⏭** and on the subtitle box. The touch controls now hide during cutscenes, so tapping the box advances a line and Skip ends the scene. The hint says "▶ tap" on touch screens. The test taps through a cutscene on an iPad |
| Sandbox unlocked from the first boot | **Done.** Sandbox is on the title screen from the very first launch. You don't need to finish Act 4 any more |
| The UI is cluttered and the camera clips, which makes it almost impossible to play | **Cleaned up.** Changes: the FPS counter is off by default (Settings turns it back on); empty pocket slots are hidden; the score and schedule panels fade out when idle and come back when something changes or you're in a fight; the zone card lost its dark band; an empty dark "hint" bar that sat across the top of the screen on phones is gone; health bars are smaller on phones; on short screens, toasts sit between the bars and the clock and the USE prompt moves to the bottom middle, between the stick and the buttons. **Camera:** indoors it sits closer (4.9 m), and in tight spots it rises and looks down. In a cell it swings round to the open side. It no longer climbs onto bunks or the upper walkway (that caused the full-screen grey or white "clip"), and it hides you if it would end up inside your head. A new test checks all of this on an iPhone-sized screen |

![Phone HUD after the clean-up](phase10-clean-hud-phone.png)
![In a cell: the camera swings to the open side and stays under the walkway](phase10-cell-camera.png)

## Music: 8 tracks, all generated in code
The music has its own volume (Settings → Music volume, default 60%).
- Tracks crossfade over 2 seconds.
- Music ducks under pause menus, cutscenes and the KO replay, and goes quiet when your cell radio is playing.
- Each track is a sequenced loop of synth bass, chords, lead and drums, scheduled ahead on the Web Audio clock so it never drifts.

| Track | When it plays | Feel |
|---|---|---|
| 🔒 **LOCKUP** (the theme) | Title screen, the credits | 152 bpm, E minor, galloping bass, power chords, a shout-along hook |
| 🥊 **Fight** | You hit or get hit (7 s), tournament fights, ladder duels, food fights, the riot, Mission 12 | The theme with double-time hats and claps |
| 🚨 **Chase** | Heat ★★★ or more, cart rides, kart races | 162 bpm, driving |
| 🏀 **Yard** | Outdoors in the prison by day | 94 bpm boom-bap, Am–F–C–G |
| 🏢 **Cellhouse** | Indoors (blocks, halls, mess, library…) | 84 bpm, tense and sparse |
| 🌙 **Night** | Outdoors after dark, and indoors late | 66 bpm, quiet |
| ⛏️ **Mine** | The old mine under the island | 60 bpm, eerie drones and drips |
| ⚓ **Coast** | The docks, cove, lighthouse, wreck and the south shore | 104 bpm, a sea shanty |

## Sound pass
- **New sounds** (all generated):
  - footsteps (indoors, outdoors, sprinting)
  - doors opening and closing near you
  - coins for buying, selling and bribes
  - a win jingle and a lose jingle (missions, jobs, matches)
  - a level-up chime (stats, new recipes)
  - the lockdown alarm (also when Heat hits ★★★)
  - a deep rumble (the tower falling, lurches)
  - splashes (boat)
  - menu move and back clicks
- **Ambience:** drips in the mine, gulls on the coast, crowd murmur in the mess and yard.
- **Mix:** sound effects have their own bus and volume (Settings → Sound effects volume). The master volume still controls everything. The cell radio now goes through the music bus.

## Accessibility
- **Remap keys** (Settings → ⌨️ Remap keys):
  - **18 actions** can be remapped: move ×4, punch, block, grab, dodge, use, taunt, sprint, walk, pause, map, pockets, journal, photo and radio.
  - Click a row (or press Enter on it) and press the new key. Esc cancels.
  - A key that's already taken **swaps** with the action that had it, so no action is ever left without a key.
  - Esc, Tab, Enter, the arrows, 1–6, ` and F5/F11/F12 are reserved.
  - **Everything follows your keys:** hints, story tips, context prompts (chair, weapons, food fight, grab), mini-game help, the tournament bet screen, cart-race and job toasts, loading tips, and the Controls screen, which lists your changes.
  - Arrow keys always move too. "Reset to defaults" undoes everything.
- **Sound captions** (off by default):
  - About 20 important sounds are written on screen: sirens, alarms, guard whistles, bells, "Hey!", gates, doors, thunder, dogs, crowds, rumbles, splashes, gulls, drips and more. Music changes are captioned too ("♪ Sea shanty").
  - At most 3 lines show at once. Repeats stack as ×2, ×3.
- **Colour-blind markers:** Off / Red–green safe / Blue–yellow safe.
  - The minimap, the full map and gates switch to Okabe–Ito or Tol palettes.
  - The minimap also uses **shapes**: guards are squares, the objective is a star, and a "!" or "?" over a guard shows when they've spotted you or are suspicious.
  - The mini-game "green zone" becomes a striped band, so it doesn't rely on colour.
- **Text size:** Normal / Large / Extra large. This scales the objective, prompts, toasts, banners, hints, sign reader, cutscene text and captions.
- **Reduce flashing & motion:** turns off the lightning strobe and the cutscene white flash, turns screen shake off, and stops menu animations.

## UI polish
- **Settings:** two columns on wide screens, so all 15 rows plus Remap fit without scrolling (one column on phones). The volume row is now called "Master volume".
- **Menus:** panels fade in, and menu moves and Back make a soft click.
- **Labels:** "Close (I)" and "Close (O)" are now just "Close", because those keys can be remapped.
- **Version:** v1.0.0. The footer no longer says "test build".

## Performance pass
| Check | Before | After |
|---|---|---|
| Riot in the mess hall, sim step (median / worst) | 20–27 ms every step after ~6 s | **0.2 ms / 2.9 ms** |
| Same, at 6× CPU throttle (a low-end Chromebook) | about 1 fps (each frame ran 6 steps) | **0.3 ms median, 8 ms p99** per step |
| Draw calls on LOW (yard, riot, mine) | 108 / 110 / 31 | 105–110 / 98 / 29 (unchanged, under 150) |

**The bug:** during a riot, guards chased a "last seen" point they couldn't reach. Every failed path was asked for again the next tick, and each A\* search gave up only after 40,000 nodes. A Chromebook would drop to single-digit fps in the riot.

**The fix** has two parts:
1. A failed path waits 0.6–4 s before trying again, and the third try onwards searches less.
2. The nav grid now knows its 163 separate "islands" (connected areas). A target on another island fails at once, with no search. The islands are counted in small slices (1.5 ms per frame) whenever doors change, so there's no hitch.

**Other checks:**
- WebGL context loss (an iPad under memory pressure, or a GPU reset) now pauses the game with a message. On restore, everything redraws.
- The existing auto-quality governor (it drops a level after 3 slow seconds) is unchanged.

I couldn't test on physical Chromebooks or iPads from here. I used CPU-throttled Chromium (4× and 6×) and the iPad (gen 7) device profile. See known issues.

## Bug bash (fixed)
| # | Bug | Fix |
|---|---|---|
| 1 | Riot pathfinding storm: about 25 ms per step after 6 s of riot, so low-end machines crawled | Path backoff plus nav islands (above) |
| 2 | Lockdown (tricks) was won only about 25% of the time, even with good play: you had to beat both opponents outright | **Ties for most tricks go to you** (house rules for the new fish). Measured win rate is now about 42%. The test allows 8 tries for card games, which are luck |
| 3 | The autopilot played Lockdown badly (it led with its highest trump) | Plays the cheapest winning card, otherwise its lowest card |
| 4 | Hard-coded key names in prompts, toasts, tips, the journal and photo help showed the wrong key after remapping | All of them now use your bindings |
| 5 | The Settings list ran past the bottom of the panel on 720p (16 rows) | Two-column layout |
| 6 | A lost WebGL context left a frozen frame | The game pauses with a toast and recovers on restore |
| 7 | "Remap keys" showed ◀ ▶ arrows like a cycling setting | Shows "Open ▸" instead |

**Fuzz and edge checks, all passing with 0 errors:**
- 2,000 random inputs: keys, clicks anywhere, and 104 different buttons.
- localStorage blocked (Safari private mode).
- Phone, tablet and desktop sizes, and rotations.
- WebGL context loss and restore.

## Tutorial review
- Every story hint uses the `{punch}` / `{use}` style placeholders through the controls table, which now follows your bindings. Each device still gets its own words (keyboard, touch, pad).
- Checked:
  - The Mission 1 fight tutorial (punch, haymaker, block/parry, grab, dodge).
  - The pockets and stash hints in Mission 2.
  - Lockpicking and digging help.
  - The chair, weapon and food-fight prompts.
  - The daily-job toast.
  - Loading tips.
- The tips that said "press E", "press M" and "(I / 🎒)" now show your keys.

## Test report
`cd tests && npm test` runs the full suite: **91 tests**. That's the 84 earlier tests plus 7 new Phase 10 tests (route + waypoints, touch and clean HUD + camera are listed in the feedback section above):
| Test | Result |
|---|---|
| p10 music: theme on the title, 8 tracks, the right one for yard / fight / chase / cellhouse / mine / night / coast, real Web Audio playing without clipping, 13 new sounds | ✅ 112 notes in ~4 s, peak 0.22; crossfade to coast confirmed |
| p10 accessibility: remap (swap, reserved keys, the Remap screen by mouse and keyboard, Controls note, a remapped pause key works, persists across reload, reset), captions (×2 stacking), colour-blind palettes and shapes, text size (zoom 1.4), reduce flashing | ✅ |
| p10 performance: riot step cost and nav islands | ✅ median 0.20 ms, p99 1.4 ms |
| p10 bug bash: fuzz, storage blocked, 6 resizes, context loss | ✅ 0 errors |

- **File:** about 1,018 KB, still one HTML file (limit 1.5 MB).
- **Changed tests:**
  - The settings test now only cycles `data-set` rows, so it skips the Remap button.
  - The side-job test gives card games 8 tries.

## Small decisions (yours to overrule)
- Music defaults to **60%**, under the effects, so fights stay readable.
- The fight track keeps playing for 7 s after the last punch, so it doesn't flicker.
- Captions are **off** by default. They show in a strip above the prompt, not over the player.
- Lockdown: **ties for most tricks go to you**.
- Turning on "Reduce flashing & motion" also turns screen shake off (you can turn shake back on).
- Remapping is keyboard only. Touch and gamepad keep their layouts.

## Known issues
- **Not tested on physical Chromebooks or iPads**: this environment has no real devices. The numbers above come from throttled Chromium and the iPad device profile. I'd suggest one session on a real low-end Chromebook and an iPad before release.
- Text size uses CSS `zoom`, which needs Safari 16.4+ and Chrome 4+ (the oldest iPads on iOS 15 would ignore it).
- Photo-mode keys (Q/E/C/V/Space) can't be remapped. They only work inside photo mode.
- There's no Phase 11 in the GDD, so this is the release candidate.
