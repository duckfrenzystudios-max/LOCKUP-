# LOCKUP · Phase 11 report: characters, talking, and fun

This round covers the feedback after v1.0:
- Everybody looked generic, with black eyes.
- Talking should give every character their own dialogue tree.
- No locked stuff.
- Add a contraband dealer.
- Beat people up.
- Join a gang that fights for you.
- Start riots and break out.
- In Sandbox, Lugs, Spud and Tank never stopped fighting you.
- The colour rule: **inmates strictly orange, guards strictly blue**.

## What changed

### 1. Every character has a real face, and their own one
- All 66 crowd characters now have a face built at the same detail as the fighters. That's 36 inmates, guards, dealers and the cast.
- Each face has:
  - eyes with whites, a coloured iris and lids that blink
  - eyebrows
  - a nose
  - a mouth (neutral, smile, grin, frown, "O" or smirk)
- Hair comes in 12 cuts. There are also 7 kinds of facial hair and 6 hats.
- Extras include glasses, shades, scars, plasters, earrings, freckles and sleepy lids.
- Outfits have detail too:
  - inmates: patch, number and pocket
  - guards: badge, name tag, tie, radio and epaulettes
  - staff: lapels and tie
  - everyone: rolled or long sleeves, gang armbands, tattoos, coloured shoes with laces
- Faces react:
  - eyes follow you when you're close
  - heads turn to you
  - they grimace in a fight
  - they look dazed when knocked down
  - they grin while cheering
  - their mouth moves while they talk to you
- Each named character has a hand-picked look:
  - King Dez: cornrows, goatee, grin
  - Mama Kettle: chef's hat
  - Pratt: shades and smirk
  - Smuggs: beanie, shades, earring
- Everything is drawn with **one instanced mesh per body part**. That is fewer draw calls than before (yard 141 → 137).
- `p11 faces + the colour rule` checks the faces: 66 characters, **66 different faces**.

### 2. The colour rule (hard-coded, no exceptions)
- **Inmates wear orange. Guards wear blue, caps included.** It is enforced in three places:
  1. **The data:**
     - The dealers are now orange: Mama Kettle was white, King Dez yellow and the Accountant teal.
     - Pops, Quill and Sparrow are now orange.
     - Mama Kettle's boss fighter is now orange.
     - The night guards were khaki with yellow caps. They are now blue.
     - The riot squad was grey. It is now blue.
     - Hale's red cap, Reyes's red cap and Pratt's black cap are now blue.
  2. **The crowd renderer:** any guard who isn't blue, and any inmate who isn't orange, is recoloured before drawing.
  3. **The fighter builder:** Lugs, Spud, Tank, the tournament fighters and the bosses always come out orange.
- Your own jumpsuits are all orange shades now:
  - Golden orange (the ending reward)
  - Burnt orange
  - Royal tangerine
  - Postal orange
  - Pumpkin
  - Peach
  - Neon orange
  - Rust
  - Red-orange
- The Mission 1 "arrival greys" and the kitchen-whites disguise also keep the orange suit. The kitchen whites keep the chef hat.
- Staff in their own clothes (Warden Voss, Nurse Okafor, Mercer, the Chaplain) are neither inmates nor guards, so they keep their own clothes.

### 3. Everybody talks: a dialogue tree for every character
Walk up to anyone and press your use key. The talk screen shows the character's portrait and stays open between answers. Number keys 1–9 pick an option.

| Who | What you can do |
|---|---|
| **Every inmate (36)** | Each has a generated name, nickname, home town, silly crime, dream and quirk. Each also gets one of 12 personalities (joker, tough, schemer, gentle, paranoid, thinker, gossip, gym rat, artist, foodie, grump, dreamer), with its own greetings and special topic. Options: who are you · what are you in for · their special topic · **rumours** (real tips with "📍 mark it on my map") · **gossip** about other named characters · **gang & crew** · **trouble** (fight me, shake down for caps, start a riot) |
| **Guards** | 6 personalities (stickler, lazy, kind, grumpy, rookie, nervous). Options: chat · news · **bribe** (lowers your Heat; whether they take it depends on the guard and the day) · insult (adds Heat) · fight. Pratt, Hale, Brick and Reyes have their own lines. |
| **Gang bosses** | **Trade** (the shop) · about the gang · **join** · **lend me muscle** (members) · **start a riot** · rumours |
| **The cast** | What's new (their old lines) · who are you · their own topic · rumours. Milo, Pops, Tobias, Quill and Sparrow will **join your crew**. Tobias will start a riot. |
| **Smuggs** (new) | The **contraband dealer**. Six items a day from 15 (lockpicks, smoke bombs, a guard key, master picks, fake passes, a disguise, keycards…), no gang required |
| **Lugs, Spud, Tank** | Who are you · **fight me** · **truce** (they leave you alone) |

### 4. Fun
- **Sandbox has nothing locked.** Every door is open except cells and the armory:
  - B Block, the Infirmary, the Laundry, the Workshop, the Barracks and C Block
  - the Chapel, the Warden Tower, the Lighthouse and the Old Mine
  - the Service door, the Evidence cage, the Warden's Gate and others
- All cosmetics are unlocked in Sandbox. The ones with a price still cost bottle caps.
- **Sandbox bug fixed:** Lugs, Spud and Tank used to queue up to fight you forever. In Sandbox they now only fight if you start it (hit them, taunt them, or ask). Gangs that hate you (Enemy) still come for you. Story mode is unchanged.
- **Join a gang:**
  - If they already like you (Friendly), the boss lets you in.
  - Otherwise you do an initiation: knock out 3 rivals.
  - Members are Family (rep 60+), so 2 gang members jump into every fight.
  - Rival gangs like you less when you join.
- **A crew that fights for you** (up to 3):
  - "Roll with me" works free for your own gang or a Friendly gang. Anyone else costs 8 🧢.
  - Bosses lend you muscle.
  - The crew follows you around, jumps on anyone fighting you, and catches up if you get far ahead.
  - They go home when a mission starts.
- **Beat people up:**
  - "Fight me" works on anyone.
  - Knocked-out inmates often drop 1–4 🧢.
  - Shakedowns hand you caps if they're scared (your crew and your record help). If not, they fight.
- **Start a riot anywhere** (with a gang friend, your crew, a boss or Tobias):
  - Everyone nearby starts swinging, guards wade in, and the riot squad arrives.
  - It burns out after 2 minutes. Sandbox chaos riots also work.
- **Break out:**
  - Get over the wall any way you like (Sandbox or Story free roam).
  - Go to the docks and choose **⛵ steal a boat and ESCAPE**. The alarm goes off and a manhunt starts (4★).
  - Hold out for 15 s while the engine catches. Guards can still catch you, and walking away cancels it.
  - Make it and you **escape**: +15 🧢, the counter goes up, and you're back in your cell.
  - Just walking around the island outside the walls doesn't set anything off.

## Bug fix and polish pass
Found by probing Sandbox, saves and a phone-sized screen:

| Bug | Fix |
|---|---|
| Playing Sandbox then **New Game** left the Old Mine and Warden's Gate already open | Sandbox unlocks are undone when a new or loaded game starts |
| Your gang, crew and escape count were lost on **Continue** | They are saved with the game |
| Shakedowns could be repeated endlessly for bottle caps | Once per person per day |
| A stray punch could turn your own crew member on you, and a rival gang could recruit them against you | Crew ignore your stray hits and can't be recruited |
| "Talk to" hid the **food fight** prompt at busy mess tables | Food fight wins unless you're right next to someone |
| A truce with Lugs/Spud/Tank carried into the next game | Reset on a new game |
| Phone: Smuggs's "Bye" button was off the bottom of the screen | Three button columns on short screens |
| Phone: the enemy health bar drew over yours | Narrower enemy bar |
| Talk prompts popped up mid-riot | Hidden during riots |

Also: your crew now heads back to their cells at lock-in, instead of following you into the night.

## Test report
`cd tests && npm test` runs **95 tests**: the 91 earlier ones plus 4 new (all pass).

| New test | Result |
|---|---|
| p11 faces + the colour rule | ✅ 66 faces, 66 different; 65/66 different names; 0 colour-rule breaks |
| p11 talk: every kind of character, trade, bribe, Smuggs, fighters, number keys | ✅ |
| p11 fun: sandbox locks, the trio leaves you alone, crew follows and fights, join a gang, riot burns out, breakout (steal a boat, hold out) | ✅ 20 s in the yard: 0 damage; crew 2.1 m behind you; riot with 20 fighting; escape works, and with the manhunt you either escape or get caught |

- **Draw calls:**
  - yard 137, mess 91, cellhouse 90, library 84 (all under 150)
  - before this round: 141 / 92 / 91 / 88
- **File:** about 1.13 MB (limit 1.5 MB).
- **Changed tests:**
  - The dealer test picks "Trade" from the boss's talk screen.
  - The Sandbox lock test now expects Intake to be open, since Sandbox has nothing locked.
  - Card games get 12 tries instead of 8. They are about 40% luck per hand, and 8 tries failed about 1 run in 60.

Screenshots:
- `docs/phase11-talk-desk.png` and `docs/phase11-talk-phone.png`: the talk screen
- `docs/phase11-smuggs.png`: Smuggs's shop
- `docs/phase11-crew.png`: a crew of three following you in the yard
- `docs/phase11-inmates.png`: five inmates, five different faces, all in orange
- `docs/phase11-guards.png`: guards in blue, caps included
- `docs/phase11-cast.png`: the cast and dealers, inmates in orange

## Small decisions (yours to overrule)
- Staff (Voss, Okafor, Mercer, the Chaplain) keep their own clothes, since they're neither inmates nor guards.
- Your own jumpsuits are now all orange shades, so the rule holds for you too. The ending reward is "Golden orange".
- Sandbox keeps the cells and the armory locked. Cells are where you sleep; the armory holds guns, which the player never gets.
- Talking uses the same use key as everything else. People rank just below objects, so a door or a container next to someone still wins.
- Crew limit is 3. Hiring a non-gang inmate costs 8 🧢 and lasts until a mission starts or you send them off.
- A free-roam escape sends you back to your cell rather than ending the game.
- The escape is something you choose at the docks. Exploring the island outside the walls never sends you home by surprise. It isn't offered after the story ends, because by then the island is free.
- Smuggs is inmate #34. He still follows the Yard Kings' daily schedule.

## Known issues
- Not tested on a physical Chromebook or iPad.
- Triangles went up because every face carries all its optional features, hidden by the shader:
  - about 2,200 per head
  - yard 367K → 537K
  - low quality about 493K
  - Draw calls went down, and the frame-time tests pass. A real Chromebook check is still worth doing.
- Generated names are drawn from lists, so the odd repeat can happen. 65 of 66 are different.

## Play update: jump, activities, your own gang

| Added | How it works |
|---|---|
| Jump / climb | Space / ⤴ / pad A. Hops tables and benches, climbs fences up to 7 m. Outer prison walls and cell bars stay unclimbable. |
| Flying kick | Punch while in the air. |
| Streetball | 1v1 to 11: aim meter, dunks, steals, blocks, five opponents. |
| Fight Night | Five boxers, 75 s bouts, belt at the top. |
| Iron Crew | Four-lane rhythm workout, strength and stamina XP. |
| Yard Gauntlet | Timed run with medals. |
| Your gang | Name and colour, 8 members, 3 follow, turf wars in 6 areas, daily pay. |

Decisions I made (easy to change):
- **Controls moved:** Space is now Jump, so Dodge is on **Q** (gamepad: Jump = A, Dodge = RT, which was a second punch button). Both can be remapped.
- Gang colours are on bandanas and armbands only. Inmate suits stay orange and guards stay blue.
- Activities are free-roam only: not during missions or riots.

## Keep-playing update

| Added | How it works |
|---|---|
| Top Dog meter | 10 ranks, stored in your profile, so New Game keeps them |
| Daily challenges | 3 of 13, by date. +10 caps each, +25 for all three |
| Bigger wins | Dunk replays, a roaring crowd at the court and ring, your crew celebrates |
| Practice | First time only, per activity |
| Rivals | +15% health per loss (max 5) for boxers, sharper shooting for ballers, tougher turf gangs. Rematches pay double |
| GO AGAIN | One press after any activity, a lost turf war or a failed journal job |
| Surprises | Every 2.5 to 4 minutes of free roam. Never in missions, lock-in, fights or alarms |

Decisions I made (easy to change):
- The older "Top Dog" crown for beating the three gang bosses is still there. The meter's last rank is called King of Greystone so the two don't clash.
- Ignoring a turf raid costs nothing. Turning up and losing costs you that turf.

Bugs fixed on the way:
- Several thud sounds threw an error whenever sound was on, which could cut a game step short.
- Dodging with low stamina pushed it below zero.

Tests: 97 headless tests. `SHARD=1/3` (then `2/3`, `3/3`) runs them side by side. Not yet tried on a real phone or Chromebook.

## Chaos and coastline update

- **Island:** the rectangle is gone. New drawn coastline with bays, a hooked spit, a western hill (the Hog's Back), capes, sea stacks and a sandbar out to Gull Rock. The prison, missions and boat chase route did not move.
- **Toys:** 31 soda kegs, 14 mattresses, 3 cannons, Gary the goat.
- **Chaos meter**, TOTAL CHAOS and four new surprises.

Decisions I made (easy to change):
- Kegs, goats and cannons are switched off during missions and activities.
- The Yard cannon fires you over the wall, so guards treat it as a breakout.
- Kegs and goats do no direct damage to you, but slamming into a wall or fence can cost a little health. Your gang takes no damage from them.
- Being near a keg blast adds a little Heat (up to 2 stars). TOTAL CHAOS adds almost none.

Tests: 98 headless tests. Most draw calls measured: 130 of 150. Not yet tried on a real phone or Chromebook.

## Movie missions update

Missions 1 to 11 were rewritten as scenes and set pieces. Plot, cast and unlock order are the same.

| Chapter | What happens now |
|---|---|
| 1 The Ferry | Fight Lugs, then his cousins. A rogue wave throws Milo overboard and you pull him out |
| 2 Lights Out | Hide the warning note, survive three attackers at 2:14 a.m., see the Night Shift march past |
| 3 Roll Call | Steal Pratt's key, get found out, run across the gallery bridge |
| 4 Wrong Table | Fight in the Mess Hall, food fight, someone paid to jump you |
| 5 The Kettle Job | Heist: sneak past a sleeping guard, the kettle whistles, run |
| 6 The Old Man | Playable flashback: outrun a cave-in. Then chase down a snitch |
| 7 King of the Yard | Tournament, raid, escape to the Infirmary, meet the crew |
| 8 Blueprints | Church basement break-in, Voss overhead |
| 9 Riot | Start it, empty the barracks, get out |
| 10 The Night Shift | Meet the "released" men, find Shaft Seven, cart escape |
| 11 The Fixer | Bluff past Pratt in uniform, record Mercer, get heard, escape |
| 12 Greystone Falls | Same finale, better filmed |

Also new: title cards, camera work that avoids walls and heads, lit night scenes, end cards with stars, a Chapters screen, a simpler HUD during missions. Achievements earned in a chapter wait for its end card.

Decisions I made (easy to change):
- Mission 5 used to be the crafting tutorial. It is a heist now, and you get the digging spoon as the reward.
- The daily schedule, score and clock are hidden during missions.

Bugs fixed on the way:
- Finale cameras in the Yard and the Warden's office filmed empty space, and Voss was missing from his own speech.
- Characters disappeared in scenes set far from the player (the dock ending).
- Finale tips showed raw `{block}` text. The free-roam key hint was blank. It rained inside the mine.
- Finale: getting knocked out in the uprising left you with no guards to beat on retry, so the story could not be finished.

- Your character could stay invisible in a scene after the play camera got too close.

Tests: 102 headless tests, including one that fails every story step twice and checks the chapter can still be finished. Not yet tried on a real phone or Chromebook.
