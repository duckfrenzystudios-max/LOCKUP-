# LOCKUP — Phase 4 report: Full fighting

**Goal (GDD):** fighting is deep and fun.
**Done when:** a yard tournament and a food fight are both a blast.

![Yard tournament](phase4-tournament.png)
![Food fight in the mess hall](phase4-foodfight.png)

## Checklist
- [x] **All weapons** (hits to KO match the GDD table, on Pro):

  | Weapon | Hits to KO | Where | Special |
  |---|---|---|---|
  | Lunch tray | 4 | mess tables | starts a food fight at mealtimes; blocks food completely |
  | Mop | 5 | kitchen, A Block, yard | long reach, sweeps legs (knockdown), hits several people |
  | Chair | 3 | yard | E pick up, J smash, E throw; breaks after 3 hits, back 40 s later |
  | Pillow | 10 | the bunk next to yours, A Block | feathers everywhere |
  | Sock sap | 2 | library, yard | best weapon; **guards confiscate it on a frisk** (+Heat) |
  | Rubber chicken (secret) | 6 | somewhere out by the lighthouse | squeaks every hit, never breaks |
  | Basketball (thrown) | 4 | yard court | bounces, goes through 2 people |

  - Every weapon can be thrown (E). Weapons wear out and break. Broken weapons respawn at home later.
  - Brawlers sometimes grab a weapon off the floor. Brawlers with a basketball throw it.
- [x] **Combo meter and finishers.**
  - Landing hits fills the blue bar under your stamina; getting hit empties it.
  - When it glows: Taunt (T / ⭐) does a **Tray Slam** if you hold a tray, otherwise a **Belly Flop** onto the nearest enemy. Grab and press grab again for a **Spin Throw**.
- [x] **Environment hits.**
  - Bodies thrown into walls (8), tables (12) and laundry carts (14) take extra damage and make noise that guards hear.
  - New **laundry carts** (yard ×2, mess ×1) roll when you shove them or throw someone into them, and a fast cart knocks people over.
  - Thrown bodies also bowl over crowd NPCs.
- [x] **Crowd circles.** Inmates nearby run over, ring the fight and cheer: up to 14 normally, 24 round the tournament ring.
- [x] **Gang backup.**
  - Fight a member of a gang that dislikes you (Unfriendly: 1 joins, Enemy: up to 3).
  - A Friendly gang sends 1 inmate to help (Family: 2).
  - Crowd NPCs now have health, punch, block and get KO'd. Your Friendly gangs won't fight back.
- [x] **Guard types.**
  - Baton guards block about half your hits on Pro.
  - Riot guards block everything from the front with their shield: grab them from behind.
  - Sgt Hale walks **Biscuit the dog**. If Hale is after you, or you're at 3★+ and he knows you, Biscuit chases you and leaps. The tackle does 5 damage, then he licks you. Dodge the leap and he misses; food on the floor distracts him.
  - Beating a guard is +2 Heat, so it's a choice. If you hit a guard, the guards fight back instead of just cuffing you. Getting KO'd by them still means solitary.
- [x] **Enemy types.** Brawler, fast jabber, big tank and boss (King Dez, who has a charging shoulder rush).
- [x] **Yard tournament.**
  - E at the ring steps during yard or free time, once a day. You get an 8-person bracket and can bet 0/5/10/20 caps on yourself.
  - Three rounds: quarterfinal, semifinal, then a final against King Dez. There's a 3-2-1 countdown, a 2-minute points decision, a ring-out reset after 3 s, and the clock stops while you fight.
  - Prizes: champion gets bet ×4 + 30 caps and +8 rep with every gang; finalist gets 10 caps.
- [x] **Food fight.**
  - At a meal in the mess: hit someone with a tray, or press E at a table.
  - Everyone in the mess joins (up to 28). J throws food, L lobs a jello bomb (it splashes), K blocks (a tray blocks everything) and Space dodges.
  - Cover meters fill as you're hit; covered = out (they sit down, dripping). The last clean inmate wins: you get +15 caps and +6 Kettle Boys rep. Everyone stays gooey for a while afterwards.
- [x] **5 difficulty levels** (Settings → Difficulty: Rookie, Amateur, Pro, Elite, Driftstar).
  - They scale enemy damage, how often enemies block, how fast they attack, their health, guard block rate and NPC aggression.
  - Pro is the old Phase 1–3 feel. The setting is saved.
- [x] **Caps (🧢) currency** shown under the score (you start with 20). It's used for bets and prizes now; the shop comes in Phase 5.

## Test report (headless Chromium; `cd tests && node run-tests.cjs`): **44/44 PASS**

All 33 Phase 1–3 tests still pass, plus 11 new ones:

| Test | Result |
|---|---|
| Weapons | Hits to KO: tray 4, mop 5, pillow 10, sap 2, chicken 6; chair breaks on its last hit; thrown mop hits; basketball hits 2 in a row |
| Combo + finishers | 3 punches → 36% meter; getting hit → 0. Tray Slam, Belly Flop and Spin Throw all fire |
| Environment hits | Throw into a cart: hit registered, the cart rolled 3.1 m; walking into a cart pushes it |
| Crowd circle + backup | 14 inmates ring the fight (13 in place); Yard Kings (Enemy) jump you, the Ledger (Family) help |
| Guards | Baton guard blocked 10/12 front hits; riot shield 8/8 from the front, hit from behind; takedown from behind; guard KO +2 Heat; sap confiscated on frisk |
| Biscuit | Chase → leap in 0.6 s → tackle; with a dodge: miss, no tackle |
| Yard tournament | Sign-up prompt and panel; bet 10; beat Big Moe, Twitch and King Dez (the bot fights for real, then a debug KO finishes each round); caps 20 → 80; can't enter twice a day; ring-out reset; losing a 5-cap bet |
| Food fight | Tray hit at lunch → 28 join; 136 food hits, 27 knocked out, the player won after 27 s; cleaned up after |
| Difficulty | Enemy jab: 2.4 / 3.3 / 4.2 / 5.4 / 6.9 damage; inmate health 64 / 72 / 80 / 92 / 104 |
| Phase 4 soak | 10 simulated minutes with live AI: weapons, finishers, a food fight and a tournament in the middle; no NaNs, carts stay home, no errors |
| Draw calls (real three.js) | Yard 137 / 130 / 98 (high / medium / low); tournament 93; food fight 78; title at night 147 |

- **Balance check:** the test bot played a whole tournament on Rookie, Pro and Driftstar with no god mode.
  - It won every time.
  - Its health at the final bell: Rookie 72, Pro 78, Driftstar 19.
  - Rounds lasted 8–30 s.
  - The bot reacts perfectly, so real players will find it harder.
- **File size:** 480 KB of the 1.5 MB budget.

## Bugs fixed along the way (you OK'd fixing these without asking)
- **Guard vision:** the fight ring's ropes counted as solid walls, so guards couldn't see through them. They also pulled the camera in tight when you stood in the ring.
- **Fight Heat:** any NPC being hit raised "fight" Heat, even when it wasn't you. Now only your own hits do.
- **Guard chase:** guards chasing you used to cuff you mid-brawl. Now they fight back if you've hit a guard in the last 25 s.
- **Test bot:**
  - It could get stuck walking into a crate or cart forever. It now side-steps.
  - It aimed at the tournament spectators instead of its opponent.
- **Version label:** the build label still said "Phase 2 test build" / 0.2.0. It now says 0.4.0 · Phase 4.
- **Yard decorations:**
  - The painted basketball that did nothing is replaced by real ones.
  - The ring sign now explains the tournament.

## Small decisions (made without asking, per the GDD)
- **Controls:**
  - Finishers use the Taunt button (T / 😜, which turns into ⭐ when ready), so no new touch button is needed.
  - In a grab, a full meter turns "throw" into the Spin Throw.
- **Weapon sources:** the sock sap is a floor pickup for now. Crafting it comes with Phase 5 items.
- **Food fight rules:**
  - The Kettle Boys own the mess, so winning a food fight earns their respect.
  - NPCs share one "throw at the player" budget: about one throw every 1.6 s on Pro, faster on harder levels. Without it, 27 people buried you in 2 seconds.
- **Tournament:**
  - Fists only; weapons are dropped at the ropes.
  - Opponents are the yard brawler, reskinned per round: big, fast, tank, and King Dez in a crown.
- **Laundry carts:** they roll inside a 3.5 m box around their home, so they never leave their room or block a doorway for good.
- **Rendering:** all new objects (6 weapon kinds, the dog, 64 food blobs, carts) share one instanced mesh, which costs about 1 draw call.

## Known issues
- **Tournament balance** is tuned against the bot, not people yet. King Dez on Pro may be easy for good players and hard for new ones; it's worth a playtest.
- **Far-away food fighters:** in a food fight, NPCs far from the camera (simple LOD) "throw" without a visible projectile; their hits still count.
- **Weapon AI:** brawlers pick up weapons only now and then, and only throw basketballs. Smarter weapon AI is planned for later phases.
- **Frame rate:** headless SwiftShader reports 15–27 fps (software GL, no GPU), so the real-device 30 fps check on a Chromebook still needs a human.
