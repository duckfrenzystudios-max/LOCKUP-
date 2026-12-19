# LOCKUP — Phase 9 report: reasons to keep playing

**Goal (GDD):** reasons to keep playing. That means sandbox chaos toggles, 8 escape challenges, top dog, about 40 side activities, collectibles, a daily job, stats, cell upgrades, cosmetics, and the extras: Nibbles, the radio, cart racing, nicknames, headlines, photo mode, KO replays and tattoos.
**Done when:** there are 3+ hours of content beyond the story. The estimate is **about 6 hours** (see the test report).

![The journal: every job, escape, ladder fight and collectible in one place](phase9-journal.png)
![Laundry cart racing in the Yard (drift to charge a boost)](phase9-race.png)
![Chaos: riot anytime, pillows for everyone, big heads](phase9-chaos.png)
![Your cell, decorated, with Nibbles the rat](phase9-cell.png)
![Photo mode: Noir filter and a sticker](phase9-photo.png)

## The Journal (new: **O** key, the 📓 button top right, or the pause menu)
The journal pauses the game. It has 9 tabs: **Me** (stats, nickname, achievements, daily job) · **Jobs** · **Escapes** · **Ladder** · **Finds** · **Style** · **Cell** · **Chaos** · **Extras**.

- **Starting a job:** pick one and you're taken to its start point. A marker and a hint line guide you, and there's a timer where it matters. Quit any time from the journal.
- **Pay:** jobs pay caps and stat XP. The first clear pays the most; repeats pay a little and can beat your best medal time.
- **Doors and Heat:** while a job runs, the doors on its route are open (not the Warden Tower or Evidence) and the schedule doesn't give you Heat. Stealth jobs are the exception: they have their own 👁 meter.
- **Your profile** (stats, medals, collectibles, wardrobe, cell, achievements) is saved apart from the story save, in `lockup.p9`. It carries across every new game and Sandbox.

### Stats (Strength, Speed, Stamina, Smarts: levels 1–10)
| Stat | Earned by | Does |
|---|---|---|
| 💪 Strength | fights, the ladder, bosses, push-ups, bench, heavy bag | +5% punch damage per level |
| 👟 Speed | runs, laps, races, escapes | +2.5% run speed per level |
| ❤️ Stamina | pull-ups, laps, food fights, sleeping by your fish tank | −5% sprint drain and faster refill per level |
| 🧠 Smarts | stealth, cards, picking locks, favours | easier mini-games (+6% per level); at level 4 you can **craft anywhere**, not just at your bunk |

**Nickname:** the yard names you after what you do most: Knuckles, Ghost, Chef, Ace, Wheels, Postman, Professor, Houdini, Iron Lungs, or 👑 Top Dog. You start as "New Fish". It shows in the journal title, inmates shout it at you, and the Greystone FM DJ uses it.

## Side activities: 51 (GDD: about 40)
| Kind | # | Jobs |
|---|---|---|
| 🤝 **Favours** | 10 | Special Delivery (Lugs' love letter) · Four Eyes (Pops' glasses) · Long Overdue (library book) · Hot Soup (75 s to the infirmary) · Chess by Mail · The Lost Photo · Surprise Party (Tank's cupcake) · Whites Day · Green Fingers · Mural Touch-Up |
| ⏱️ **Contraband runs** (timed) | 6 | Sugar Rush 80 s · Comic Relief 110 s · Hot Sauce Express 70 s · Dockside Pickup 120 s · Battery Run 100 s · The Grand Tour 190 s |
| 👁 **Stealth jobs** | 6 | Lunch Thief · Salty Brew · Seven Down (the crossword) · Pffffft (whoopee cushion) · Roster Rewrite · Borrowed Wrench. A guard who sees you within 12 m fills the 👁 meter; full means "Spotted!" and a retry |
| 🏋️ **Yard games** | 6 | Push-Up Contest · Pull-Up Race · Bench Press · Heavy Bag · Yard Laps (medals 48/58/75 s) · Basketball 1v1 |
| 🃏 **Card games** | 3 | Prison Poker · Lockdown (tricks) · Higher or Lower. Played at a table screen for caps; you can lose |
| 🥊 **Fight ladder** | 20 | 20 ranked fighters in the yard ring, beaten in order. Every 4 rungs gives a title and a prize: Rookie (star patch), Contender (red high-tops), Bruiser (bandana), Headliner (black suit), Legend (Showboat fighting style) |

**📰 The daily job:** every real-world day Pops picks one job from a pool of 22 (the same all day, for everyone). It pays **+25 caps and double XP**. You get a toast when you start playing, and it's flagged in the journal.

## 🏃 Escape challenges: 8, with 🥉🥈🥇 times
Each one starts outside the story and ends with you "free". Afterwards you're put back on the island and the medal is kept. They unlock in Sandbox, or once the story is done.

| Escape | What you do | 🥇 / 🥈 / 🥉 |
|---|---|---|
| 🚚 The Laundry Truck | hide in a hamper; **hold still** while a guard pokes the laundry at the gate | 55 / 75 / 105 s |
| 🌀 The Vent Maze | crawl the chapel vents, ◀ ▶ at each junction; dead ends cost 4 s | 28 / 40 / 60 s |
| 🧵 The Bedsheet Rope | knot your sheets, sneak through the staff wing, out the window, throw the rope (aim mini-game), climb the east wall | 40 / 55 / 80 s |
| ⛏️ The Mine Tunnel | down the Pit lift, through the old iron mine, up the quarry lift | 80 / 105 / 145 s |
| 🗼 The Lighthouse Zipline | climb the lighthouse and zip out to a fishing boat, swinging round 6 seagulls | 22 / 30 / 45 s |
| 🚤 The Supply Boat | stow away, then take the wheel: green buoys good, rocks bad | 32 / 42 / 60 s |
| 🕴️ The Disguise Walk-Out | a guard uniform from the barracks; walk (don't run) past guards to the ferry | 36 / 50 / 70 s |
| 🪨 The Yard Catapult | collect a plank, rope and the ball net, build a catapult, aim it, fly over the north wall | 50 / 68 / 95 s |

## 🛒 Laundry cart racing (DRIFTSTAR-style): 4 tracks
Steer with the stick. Hold **block** while turning to **drift**: sparks go white, then orange. Let go to **BOOST**. Bumping a wall bounces you back.
Tracks: **Yard Oval**, **Figure Eight**, **Docks Dash** and **Quarry Rally**, 2 laps each, with medals.
DRIFTSTAR tie-ins: a DRIFTSTAR poster for your cell, the DRIFTSTAR magazine in the library, the "Drift King" achievement, and a DRIFTSTAR headline.

## 👑 Top Dog (after the finale)
Once you've beaten the story, the three gang bosses will fight you one at a time in the yard ring: **Mama Kettle**, **King Dez** and **The Accountant**. They're tougher than anyone on the ladder. Beat all three and you're **TOP DOG**: you get the crown, the royal jumpsuit, the nickname and a tattoo.

## 🌀 Sandbox chaos toggles (Sandbox, or after the story)
- **Riot anytime:** Kettle Boys vs Yard Kings in the yard, now. Press again to stop it.
- **Food fight now:** everyone goes to the Mess Hall.
- **Guards asleep:** they can't see you (and float "z z Z").
- **Low gravity:** 0.3×; KOs fly for days.
- **Big heads.**
- **Pillows for everyone:** a pillow in every hand, and they re-arm.
- **Infinite money:** 9,999 caps. Your real caps come back when you switch it off.

## Collectibles
- **📮 50 Greystone Postcards** are spread over every zone (yard, docks, lighthouse, chapel, mine camp and so on). Each one has a little caption. All 50 unlock the postal-blue jumpsuit.
- **⛏️ 12 miner's tags** are hidden down the old iron mine. All 12 put **the golden rubber chicken** on your cell floor.
- The Finds tab shows what you've got and which zone the missing ones are in.

## Cell upgrades: 9 (A Block, your cell)
DRIFTSTAR poster · lighthouse poster · The Screws band poster · 📻 radio (unlocks the R key) · rug · **better stash** (a loose brick: your stash works anywhere in A Block) · **pet cage** (Nibbles sniffs twice as far) · string lights · **fish tank** (a goldfish called Warden; sleeping by it gives +Stamina). They're all built into your cell and cost about 2 draw calls in total.

## Cosmetics: 54 wardrobe items (Style tab)
Jumpsuits, patches, shoes, hats, **tattoos** (earned only, from the 12 achievements), **fighting styles** and **taunts**.
- Some items are bought with caps. Others are earned: ladder tiers, Top Dog, all 50 postcards, the gold jumpsuit from Phase 8.
- Fighting styles: Brawler (all-round, default), Boxer (faster hands, lighter hits), Wrestler (slower, heavier, hard to shove) and Showboat (a bit better at everything; top of the ladder).
- Taunts (T): Flex, Chicken dance, Big yawn, Take a bow, Hype yourself.

## Extras
- **🐀 Nibbles the rat:** find him in your cell and feed him 3 cheese to make friends. Then he follows you around and **squeaks when a guard is within 9 m**.
  - Every so often he **sniffs out** the nearest postcard or tag ("a postcard about 19 m north-west").
  - Once a day, "Send" him (Extras tab) and he **comes back through the vents** about 45 s later with a small item: gum, wire, batteries, candy and so on.
- **📻 Radio** (R, once you own it): **KRATE FM** (drum & bass), **SOFT CELL** (lo-fi), and **GREYSTONE FM** with DJ Big Al, who talks about your day (your KOs, your nickname, the weather). All of it is generated in code.
- **📰 Morning headlines:** every new day, a newspaper on the mess hall table has 3 headlines. They react to what you've done: brawls, food fights, cart races ("LAUNDRY CART SPOTTED DOING 40 IN THE YARD"), escapes, Nibbles, Top Dog, the finale. The gaps are filled with island gossip and the DRIFTSTAR season.
- **📷 Photo mode** (F, or the pause menu): the game freezes.
  - Orbit and zoom the camera.
  - Pick one of 6 filters: Normal, Noir, Sepia, Vivid, Retro, Night vision.
  - Add stickers.
  - **Save** writes a PNG with the filter and stickers baked in.
- **🎬 KO replays:** a big knockout replays the last 2 seconds in slow motion, 0.4× with a letterbox and a "REPLAY" tag.
  - Any key or tap skips it.
  - There's at most one every 20 s, and never during autopilot or bot play.
  - You can switch them off in the Extras tab.
- **🏅 12 achievements = 12 tattoos.**

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **84/84 PASS**

All 76 Phase 1–8 tests still pass. The story tests now also clear the Phase 9 profile. There are 8 new Phase 9 tests:

| Test | Result |
|---|---|
| Journal (O key) | 66 activities: favour 10, run 6, stealth 6, yard 6, cards 3, ladder 20, boss 3, escape 8, race 4. Every tab renders. O opens and closes it. Stats, nickname and the daily job survive a reload |
| **Every side job, played by the autopilot** | all 31 finish: favours 8–48 s · runs 16–72 s, all inside their limits (The Grand Tour 72 of 190 s) · stealth 12–33 s · yard games 8–51 s · cards won. Stealth and cards get up to 3 tries (in this run Salty Brew, Poker and Lockdown each took a second) |
| **8 escapes + 4 races, played by the autopilot** | Laundry Truck 47 s · Vent Maze 17 s · Bedsheet Rope 23 s · Mine Tunnel 64 s · Zipline 15 s · Supply Boat 23 s · Disguise 25 s · Catapult 31 s · Yard Oval 25 s · Figure Eight 21 s · Docks Dash 25 s · Quarry Rally 35 s. Escapes and chaos are locked in a fresh Story game |
| Ladder + Top Dog | ladder rungs 1–2 in order; the top rung refuses to start early; after the story, Mama Kettle, King Dez and The Accountant → **TOP DOG** |
| Chaos toggles | all 7 work (riot on and off, food fight, 9,999 caps, then your real caps come back) |
| Extras | 30 of 54 wardrobe items can be bought at once (the rest are earned) · 9/9 cell upgrades · Nibbles befriended and sent · 3 radio stations · 3 headlines + the paper · photo filter, sticker and PNG save · a KO replay plays on real frames and ends · 50 postcards + 12 tags → the golden chicken · achievements → tattoos |
| **3+ hours of content** | **about 6.0 hours**: favours 40 min, runs 24, stealth 24, yard 24, cards 12, ladder 60, bosses 9, escapes 30, races 12, collectibles 93, wardrobe/cell 20, photo/radio 10. This counts a first clear plus one medal retry for timed jobs, and doesn't count daily jobs or repeats |
| **Draw calls on LOW (real three.js)** | decorated cell 83 · cart race 89 · riot + pillows + big heads 98 · zipline escape 39 · photo mode 59 · journal 57 (budget 150; worst on high: 120, in a riot with pillows and big heads) |

- **File size:** 973 KB of the 1.5 MB budget.

## Bugs fixed along the way
- **Thin props stopped the race carts.** A weight rack 0.55 m deep was too thin for the course planner to see. The race gates now sit on open lanes, and the cart autopilot steers with feeler rays and backs out when it's stuck.
- **Narrow doorways didn't exist for pathfinding.** The staff wing service door (1.6 m) fell between two 1 m nav cells, so nothing could path through it, even with the door unlocked. The nav grid now treats any unlocked doorway as a gap. This fixed the Bedsheet Rope escape and the Salty Brew stealth job.
- **The catapult landed you "below the world":** the landing height was looked up from the wrong level. You now land on the hillside and run on to the cliffs.
- **Pressing O opened and instantly closed the journal**, because the menu's own O handler saw the same key press.
- **Your profile could be lost** if you closed the tab within half a second of earning XP, or while the journal was open. It now writes at once while paused, and again when the page is hidden.
- **The 📓 button covered the score** (KOs, caps) in the top-right corner. The score moved left.
- **Salty Brew** sent you back past the guard who stands at the Broadway checkpoint. It now ends at your own cell.
- **Medal times** for the escapes and races were too easy: the autopilot beat gold by 2–3×. Gold is now about 1.4× the autopilot's time.

## Small decisions (made without asking, per the GDD)
- **The profile is separate from the story save** (`lockup.p9`), so progress, cosmetics and collectibles carry across new games and Sandbox, like a career. "New game" doesn't wipe it.
- **Jobs open the doors on their route and turn Heat off** (stealth jobs excepted), so a side job never turns into a lockdown chase. The Warden Tower and the Evidence cage stay shut.
- **Escapes and chaos are for Sandbox or after the story**, so they don't spoil the story's escape. Jobs, the ladder, races, collectibles and cosmetics work in Story mode too (between missions).
- **Top Dog = the three gang bosses** (Mama Kettle, King Dez, The Accountant) in the ring, after the finale.
- **"20-fighter ladder" = 20 ranked duels** in the Phase 4 tournament ring, with a prize every 4 rungs.
- **The daily job is picked from the date**, so it's the same for everyone that day. It needs no server.
- **Stat effects are small** (at most +45% damage or +22% speed at level 10), so the story stays balanced. Smarts 4 = craft anywhere.
- **Nibbles squeaks at guards** within 9 m. "Carries small things through vents" became a once-a-day vent run: he brings back a small, harmless item.
- **Greystone FM's DJ speaks through on-screen captions** (the game has no voice audio), over procedural music.
- **Photos are saved as PNG downloads.** On iPad, Safari asks where to save them.
- **KO replays are on by default**, at most one every 20 s, and skippable. The autopilot and bot never trigger them.
- **Cart racing reuses the boat's drift/boost feel** from Phase 8 (DRIFTSTAR-like), in a laundry cart on foot-level tracks.
- **Teen-safe:** cartoon fights only, no blood, no guns. The "escapes" end with you free and the medal saved.

## Known issues
- **By-hand playthrough:** the autopilot plays every job, escape and race with the player's controls. A real person still needs to check how they feel, especially drifting on touch and the card games.
- **Stealth with the autopilot** is sometimes spotted on the first try (patrols move), so the test gives stealth and card jobs up to 3 tries, as a player would get.
- **Frame rate:** headless SwiftShader is software rendering. Draw calls are 39–98 on low; the real 30 fps check still needs a Chromebook.
- **Card-game AI** is simple: it plays the odds and doesn't bluff.
