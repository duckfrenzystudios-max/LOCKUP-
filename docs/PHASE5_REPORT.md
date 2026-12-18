# LOCKUP — Phase 5 report: Items, crafting and money (the planning toolkit)

**Goal (GDD):** give the player a planning toolkit.
**Done when:** a player can plan and pull off a small heist inside the prison using their own ideas.

![Picking the service door lock](phase5-lockpick.png)
![The pockets screen](phase5-pockets.png)
![The pipe chase behind A Block](phase5-chase.png)

## The heist the test plays (one of many ways in)
1. Collect parts over a few days: spoon + tape (canteen, janitor's crate), wire + gum (bins, King Dez), a file (the old toolbox in the pipe chase, or King Dez), pillow + jumpsuit + mop head (the linen shelf, the janitor's crate).
2. In your cell, craft a **digging spoon**, a **lockpick**, then a **master pick**, and a **bed dummy**.
3. At lights out, tuck the dummy into your bunk. Dig through the soft wall behind your poster (a timing mini-game, 6 strokes a go).
4. Crawl down the **pipe chase** behind A Block to the **maintenance hatch** and pick it (3 pins).
5. **Officer Brick** dozes at his desk during lock periods: he can't see you unless you're right on top of him, and noise wakes him.
6. Master-pick the **evidence cage** (5 pins), take the **cash box** off the evidence shelf, crack it: **+60 caps**.
7. Go home the same way. The 23:00 and 03:00 **head counts** see the dummy. Heat stays at 0.

Other routes the toolkit supports:
- Steal Brick's **guard key** from his desk drawer, or put a **guard disguise** together from 3 staff lockers.
- Tie a **bedsheet rope** to the staff room window and climb down into the alley.
- Pay **Officer Pratt** to look the other way.
- Blind guards with a **smoke bomb** or **sneeze powder**.

## Checklist
- [x] **Inventory**:
  - 6 pockets.
  - A **sock** with 1 hidden slot (2 with a sock pouch) that frisks never find.
  - A 12-slot **stash** under your bunk.
  - Bulky items (rope, dummy, disguise, cash box) won't fit in the sock, and guards can see bulky contraband.
  - Full pockets spill into the sock, then the stash (in your cell), then the floor.
- [x] **The pockets screen** (I / Tab / 🎒 / D-pad down):
  - Pauses the game. Select an item to use, wear, drop, stash, sell or move it.
  - Keys **1–6** use a pocket item without opening the screen.
  - A **pocket bar** under the health bars shows what you're carrying.
- [x] **30 recipes**, discovered when you first hold all the parts. You craft in your cell, or next to a gang boss at their hideout.
  - Escape tools: digging spoon, trowel, lockpick, master pick, soap key (soap + guard key), bedsheet rope, rope, wire, bed dummy.
  - Disguises and papers: guard disguise (cap + shirt + trousers from the staff lockers), kitchen whites, hall pass (needs Brick's stamp).
  - Fighting: sock sap, taped fists, padded suit.
  - Gadgets: smoke bomb, grease bomb, sneeze powder, glue trap, noise maker, pea shooter, radio, sock pouch.
  - Food and trade: sandwich, espresso, snack pack, first-aid kit, care package, marked cards, soap carving.
- [x] **Containers**: 20 places to search plus every footlocker (E, short timed search):
  - Kitchen fridge, pantry and counter; library drawer and card catalogue; bins.
  - Janitor's crate, linen shelf, yard crate, the old toolbox.
  - Brick's desk drawer, 6 staff lockers (3 basic locks, 3 hard padlocks), the evidence shelf.
  - Every other inmate's footlocker.
  - Searching a restricted one while a guard (or the cell's owner) watches: +Heat (and −rep with the owner's gang).
  - Containers restock every morning.
- [x] **Lockpicking mini-game**: a needle sweeps a bar; press E / J / Space in the green.
  - Basic locks have 3 pins, hard locks 5. 2 slips are allowed.
  - Failing makes noise and can snap your pick (lockpick 40%, master pick 25%), and +Heat if a guard sees.
  - The guard key opens anything instantly (the soap key opens basic locks).
  - Picked doors relock at 06:00.
- [x] **Digging mini-game**: the same needle, 6 strokes a go.
  - Each good stroke digs 8% with the digging spoon or 14% with a trowel. Missed strokes scrape loudly.
  - At 100% the wall is open for good.
- [x] **Disguises**:
  - **Guard disguise**: the "staff only" and out-of-place rules stop applying while Heat is under 2★. A guard who watches you up close for 3 s raises your Heat to 2★ and the disguise is blown.
  - **Kitchen whites**: the Mess Hall counts as your place at any hour.
  - Changing clothes where nobody can see you: −1★ (once a minute).
  - Frisks take the disguise.
- [x] **Frisks and the evidence cage**: a frisk (or getting caught) takes every contraband item from your pockets into the evidence cage. You can steal them back. The sock is never checked.
- [x] **Commissary** on Broadway, 12:00–20:00:
  - 16 items: snacks, coffee, soap, socks, gum, tape, stationery, string.
  - Bandanas in 5 colours, 3 caps each (cosmetic).
- [x] **Gang shops**: each boss stands at their hideout during opening hours.
  - **Mama Kettle**: kitchen, 06:30–20:00.
  - **King Dez**: yard weights, 13:00–18:00.
  - **The Accountant** (The Ledger): library, 08:00–18:00.
  - Unfriendly gangs won't trade. Better items need Friendly rep. Family rep gets 25% off.
  - Bosses buy anything, and pay 1.5× for contraband. The commissary pays half.
  - Each gang posts a **daily job** (bring item X: double pay + 5 rep). Care packages are +10 rep gifts.
- [x] **Bribes**: Officer Pratt (sunglasses, A Block) clears your Heat for 8 caps per star, or looks the other way for 2 minutes for 5 caps.
- [x] **Work shifts**, 08:00–12:00. Pick a job at the job board on Broadway.
  - **Kitchen**: dirty trays → wash at the sink → stack on the rack.
  - **Library**: returned books → the marked shelf.
  - 2 caps a loop. The 4th loop pays +6 caps and +2 rep with that gang. 6 paid loops a day.
- [x] **Night**:
  - Head counts at 23:00 and 03:00. Missing = +3★, unless the bed dummy is in your bunk.
  - Officer Brick dozes through lock periods.
  - A bedsheet rope left tied to the window is found and confiscated in the morning.
- [x] **Save / load**:
  - "Save game" in the pause menu, plus an autosave every morning.
  - **Continue (day N)** on the title screen.
  - The save is one versioned object (`lockup.save`, v1), with a migration path from the older v0 shape.
  - Saves from newer builds, broken saves and nonsense values are ignored or clamped.
- [x] **World additions**: the pipe chase behind A Block; the staff room (desk, lockers, couch, TV, a window); the evidence cage; the maintenance hatch; the commissary counter and job board; a kitchen sink.

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **57/57 PASS**

All 44 Phase 1–4 tests still pass, plus 12 new ones:

| Test | Result |
|---|---|
| Items | 71 items, 30 recipes. 6 pockets → the sock → the floor. A bulky item is refused by the sock. The pouch gives 2 sock slots. The stash only works in your cell. A recipe is discovered when you hold its parts. **All 30 recipes craft from exactly their parts** |
| Containers | Timed search, take all, the game pauses while you look. Theft seen by a guard: Heat 0.0 → 1.4. Restock at 06:00. Locked lockers show 🔒 |
| Locks | No tool → "needs a lockpick" message. Lockpick: 3 pins opens the service door; it won't start on the hard cage. Slips snapped the pick after 5 tries. Master pick: 5 pins opens the cage. The guard key opens instantly. Everything relocks at 06:00 |
| Digging | No tool → hint. Spoon 48% a go, trowel 84% a go. Misses made 6 noises. Through at 100%, then walked into the chase |
| Disguises + frisks | Disguised in the staff room → no offence. Next to a guard → blown at 2.4★. Whites make the mess "in place". Clothes change 1.5★ → 0.5★. A frisk took 2 items to the evidence cage and the sock kept the lockpick; a real frisk scene does the same |
| Money | Commissary closed in the morning, open at 13:00. Rep gates: wire refused at 0 rep, sold at 25. Family price 8 (list 10). Sold wire for 5. Gang job paid. Pratt: cleared 3★ for 24 caps, looked away for 5. Kitchen loops paid 2,2,2,8,2,2,0. Job board → library shift paid 2 |
| Night | Away at 23:00 → +3★. The dummy covers 03:00. Brick dozing doesn't see you 3 m in front; a noise wakes him and then he does. Rope: tie, climb out to the alley, climb back in; found and confiscated next morning |
| Gadgets | Smoke hides you, then the guard sees you again. Sneeze blinds. Grease slips an inmate. Glue traps a guard. Noise maker and pea shooter make noises. Radio, sandwich, espresso and sap from the cage all work |
| Save / load | Saved, reloaded the page, clicked **Continue (day 1)**. Restored pockets, sock, stash, caps, dig %, rope, picked doors, container contents, rep and recipes. Autosave after the morning. v0 save migrates and loads. Newer and corrupt saves are ignored; junk values are clamped |
| UI | I and Tab open (and pause), Esc closes. Key 1 eats a sandwich. Pause → Save game. D-pad down opens pockets. The iPad 🎒 button opens pockets |
| **HEIST** | Full playthrough with real walking: crafted 4 tools at 22:24 → dug through 22:44 → hatch picked 23:03 → cage picked (Brick dozing) 23:15 → cash box +60 23:18 → home 23:40 → morning at **0★**. Head counts: 23:00 dummy ✓, 03:00 in your bunk ✓ |
| Phase 5 soak | 10 simulated minutes (3 game days) with the clock running and the bot roaming. Every 10 s it gets an item and uses, crafts, searches, picks, frisks or saves: 15 crafts, 11 searches, 4 picked locks. No NaNs, inventory shape intact, no gadget leaks, no errors |
| Draw calls (real three.js) | Pipe chase 92 / 79 (high / low), staff room 79 / 68, evidence cage 64 / 54, window/alley 88 / 71, commissary with smoke 74 |

- **File size:** 582 KB of the 1.5 MB budget.

## Bugs fixed along the way (you OK'd fixing these without asking)
- **Day counter:** staying up past midnight never advanced the day, so "Day 1" lasted forever unless you slept. It now ticks over at 00:00.
- **Menus:** the first button on a screen got keyboard focus even when it was hidden. It now focuses the first visible one; this showed up with the new Continue button.
- **Tournament:** a simulated bracket match could knock King Dez out before the final. He always makes the final now, as the GDD says.
- **iPhone layout:** on short landscape phones the minimap, clock and schedule card sat on top of the Grab and Dodge buttons. On screens under 480 px tall the minimap now shrinks to 76 px and the clock and schedule sit beside it. The overlap test now checks the minimap and the pocket bar too.
- **Test flakiness:** the Phase 4 guard-KO test depended on how many baton hits got blocked. It now measures the +2 Heat from a known start.

## Small decisions (made without asking, per the GDD)
- **Where things are:**
  - The soft wall is behind the poster at the back of your cell. The pipe chase runs from there to the staff room.
  - The infirmary lost 1.5 m off its north end to make room for the chase.
- **Vents:** no crawl vents yet. The pipe chase and the window cover "secret routes" for this phase; vents can come with escape routes in Phase 6.
- **Jobs:** only kitchen and library for now. Laundry and workshop jobs wait for Mission 5.
- **Crafting spots:** your cell or a gang hideout (within 5 m of a boss), so you can't craft a smoke bomb mid-chase.
- **Pausing:** the pockets screen pauses the game (it's a menu). The mini-games and searches run in real time, so a guard can walk in on you.
- **Bribes:** only Officer Pratt takes them, so bribery is a place you go and a person you find, not a menu option. He won't take one at 4★+ ("not with the whole block watching").
- **The rope** is confiscated each morning if you leave it tied, so a rope escape needs a fresh rope each time.
- **Cash box:** the evidence shelf gets a new cash box on about half of all nights, so the heist can be repeated, but not every night.
- **Officer Brick** never leaves the staff room. He dozes only during lock periods (lights out, lockdown).
- **Hall pass:** good for the day it was made. It covers being "late", not "staff only".
- **Disguise rule:** fooled from a distance, never from up close. A guard who stares at you for 3 s from under 2.6 m sees through it.
- **Rendering:** all the new world objects (smoke clouds, grease puddles, the dummy, the rope, glue traps, the noise maker) share the existing instanced "things" mesh, so they cost about 0 extra draw calls.

## Known issues
- **Balance:** money is tuned by reading the numbers, not by playtest. A good day of work plus selling is about 25–40 caps; the heist pays 60. It's worth a playtest.
- **Bot:** it doesn't use items on its own. The soak feeds it items to exercise the systems.
- **Frame rate:** headless SwiftShader reports 10–27 fps (software GL), so the real-device 30 fps check on a Chromebook still needs a human.
