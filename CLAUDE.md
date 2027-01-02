# CLAUDE.md: rules for AI coding sessions on this repo

Creature Evolution, a 2D side-view underwater survival and growth game, inspired by the
mechanics of Feed and Grow: Fish. Browser game: **Phaser 4.2 + TypeScript + Vite**.
Owner tests mostly on an **iPad** (touch) and a laptop (keyboard/mouse).

## Commands
- `npm install` once, then `npm run dev` (local server, `--host` for LAN/iPad)
- `npm run build` = atlas + typecheck + production build into `dist/`
- `npm run atlas` = rebuild `public/assets/atlas.{png,json}` from `art/`
- `npm run typecheck`

## Architecture
- `src/data/*.json`: ALL tuning numbers (species, balance, difficulty). No magic
  numbers in logic; read them through `src/data/index.ts`.
- `src/systems/growth.ts`: pure growth formulas (size, HP, bite, XP, devour size).
- `src/entities/Fish.ts`: one class for every swimmer (player and AI). Movement =
  heading + limited turn rate + thrust + drag + soft speed cap + stamina sprint.
- Controllers produce a `SwimIntent` (`PlayerController` for input, `src/ai/Brain.ts` for AI).
- `Brain` = per-fish state machine; GameScene implements `AIWorld` (creature list,
  food, kelp hiding, difficulty) and resolves who eats whom (`updateAiEating`).
- Threat rule: X threatens Y if X can swallow Y, or X is an aggressive biter and
  >= 1.25x Y's size (`Brain.isThreat`). Combat lives in GameScene `bite/kill/updateRams`.
  Never move a fish directly; give it an intent.
- **No cannibalism (Jan 2, 2027, Rhopers)**: no fish hunts, swallows or flees its own species, even starving, unless the
  species is `cannibal` in species.json (only the giant octopus). Pure rule in `src/systems/diet.ts` (`mayEat`,
  `sparesOwnKind`), used by `Brain.dietAllows/isThreat`. Remains after a kill: `src/systems/remains.ts` (`deathRemainsOf`):
  a pixel look's `dead` pose, else its own body sinking greyed out; the 128 px atlas fish bone only for a fish still in atlas
  art (at a pixel look's scale it came out huge and smooth: the man o' war bug). E2E: `remains.mjs` (creatures 2 shard).
- `src/scenes/`: Boot (loads atlas), Game (world + entities), Light (time-of-day overlay), Hud (screen overlay).
- Performance and stability (see `docs/ARCHITECTURE.md`): brains find nearby creatures through a spatial grid
  rebuilt each frame (`src/systems/spatialGrid.ts`, `AIWorld.nearby`, `ai.gridCell`); never loop over all creatures
  inside a brain. AI fish more than half a screen outside the view are not drawn (`visible` = drawn, not "exists":
  brains only skip a hidden player) and skip their look updates; culled kelp pauses its sway tween. The game loop
  (`GameScene.update` -> `step`) and the light overlay catch errors, log each once (`ce:error`, `frameErrors`, and the
  device's problem log via `noteError`) and keep running. `main.ts` also wraps `Phaser.Game.prototype.step`: Phaser asks
  for the next frame only after the current one finishes, so any other uncaught error (HUD, rendering) used to freeze the
  game for good; now it is reported (`reportError` -> the "Something went wrong" panel, which shows the message) and the
  frames keep coming. Options > Problem log lists the device's logged errors (`ce.errors`) so iPad reports can be screenshotted.
  `GameScene.guardPlayer` puts a hero with a broken position, or stuck in the air over `land.maxAirSeconds`, back in the water. CI runs the browser suites in six parallel shards (`browser-shard`: saves, heroes, creatures and fights, controls, world, sea and map; 30 min each at most); a new e2e suite must be
  added to one shard's list in `.github/workflows/test.yml`.
- `src/entities/Food.ts`: plankton field kept around the camera (pooled images).
- Eating lives in `GameScene.updateEating()`: mouth = circle ahead of the head
  (`Fish.mouthPoint/mouthRadius`); swallow allowed if `target.size <= devourSize`.
- `src/systems/Stomach.ts`: pure stomach/digestion logic; GameScene applies releases (heal first, then XP).
  Capacity grows at least `capacityStepMin` (15%) per level up to `capacityStepMaxLevels` (`stomachCapacityAt`);
  digesting drops it to `digestTo` (15%). Meat torn off a fish that is still alive is a `scrap`: it gives
  `biteScrapXpFraction` of its XP and does not fill the stomach (it can be eaten even when full); carcass meat fills.
- `src/audio/Sfx.ts`: all sound effects synthesized with Web Audio (no files). Music: `public/assets/audio/`.
  Soundtrack (`src/audio/Music.ts`, `balance.json` "music"): moods = the recorded CC0 track (Sunny Reef) plus
  generated pieces (Golden Hour, Moonlit Reef, Mangrove Mist, Ice Shelf, Into the Deep, Crab Showdown: scale, key,
  bpm, melody/bass/pad/ticks). `GameScene.updateMood` picks one each second (crab nearby > Deep > region > time
  of day) and calls `HudScene.setMood`; moods cross-fade; each Tide shifts the key; being hunted adds a low pulse.
  SFX added: region chime, dawn/dusk chime, crab horn, new-enemy sting, splash.
- `src/ui/menu.ts` + overlays in `index.html`: home screen (game runs in attract mode behind it,
  `GameScene.menuMode`), how to play, options, credits, pause menu, best record (localStorage).
  Scene API: `startPlay(difficulty)`, `restartRun()`, `goHome()`; events `ce:pause`, `ce:home`, `ce:run`.
- Developer buttons (TUNE, GROW) appear with `?dev=1` or Options > Testing > Developer buttons.
- **Options > Testing** (Dec 1, `src/ui/testSettings.ts`, `ce.test`, device-wide): the next NEW run starts at a chosen level (crabs below
  it count as beaten), in a chosen region (a land hero on an island there), with every gate open, and/or can't die (`testNoDeath`:
  `playerDied` heals instead); `GameScene.applyTestStart`. Runs with any of it on (`testRun`) keep no records. Options is grouped:
  game settings, Testing and admin (Testing, Enemy settings, Performance meter, Problem log, Playtest log), Your data. E2E: `test_options.mjs`.
- `src/ui/tuning.ts`: live slider panel (` key or TUNE button) for feel tuning.

## Player character
The player is a **crocodile designed by the owner's son** (pixel art). Frames are drawn as
text grids in `scripts/croc-frames.py` (48x16, 3x upscale) -> `art/player/` -> atlas.
Keep his design (eye bumps, tooth row, back scutes, curled tail tip); only polish it.
Species can declare `art` in species.json (radius, mouth reach, animation frames).

**Mosa** is the second playable hero, also designed by the son (`tools/mosa/`: his drawings,
the sampled grids and `draw_mosa.py`, which writes `public/studio/seeds/mosa-*.json` on the
`mosa` framework). Keep his design: teal two-tone body, yellow eye, single tooth row, long tail.
Heroes live in `balance.json` "heroes": each is a species id that reuses the shared stage levels,
sizes and depths and swaps in its own stage designs and abilities (`heroStages`, `setHero` in
`src/data/index.ts`; `setHero` swaps the shared `STAGES` array in place). The hero is picked on
the home screen (`settings.hero`); a saved run keeps the hero it was played with (checkpoint `species`).
**Creature picker (Nov 30, `menu.ts` "the creature picker", `index.html` `#btnCreature` + `#creatures`)**: the home screen shows
one "Your creature" card (the picked hero's adult look or picked skin, name, Sea or Land & sea with its dry-out/breath note, its
saved run); Change opens a full-screen gallery (`#creatures` overlay, cards `.hero-btn[data-hero]` in `#heroPick`: look, name,
habitat tag, blurb, Speed/Bite/Toughness bars relative to the best hero (species maxSpeed, baseBite, baseHP x (1 + armor)),
the three abilities, where it lives, "Saved: level N"). Tapping a card picks it (`pickHero`) and closes; Close, Escape or the
controller's B close it (the D-pad moves between cards). e2e tests open it before clicking a card (`#btnCreature`).
**White Shark** is the third hero, drawn in the same style as Mike's two (`tools/heroes/draw_shark.py`:
polygon shapes, grey back, white belly, tooth row, yellow eye; framework `white_shark`). Shared hero drawing
helpers (eye-anchored placement, bite frames, blink, egg) live in `tools/heroes/heroart.py`.
**Every hero's hatchling is still inside its egg** (Rhopers' concept, Nov 25, `tools/heroes/hatchling_egg_concept.jpg`):
the egg lies on its side over the middle of the body; the head pokes out of the front through a jagged hole, the tail out
of the back, two little claws out of holes underneath (they paddle), and the shell has zigzag cracks. White shell for the
crocs' and Mosa's, beige for heroes with a white belly (sharks, Fang) and the Elder Croc. One script draws them all from each
hero's JUVENILE design (same poses and canvas): `python3 tools/heroes/egg_hatchling.py [hero]` writes
`<hero>-hatchling.json` (seedVersion 5; the egg's size and place are measured once on the first swim frame so it never
jumps; `bodyRadius` = the egg's half-height, so the egg is the hit circle). Run it after any script that redraws a juvenile
(the older per-hero scripts still write their old eggshell-cap hatchlings). **A new hero gets its hatchling this way too:**
add it to `HEROES` in `egg_hatchling.py`.
**Elder Shark** (id `fang`; called Fang until Nov 26, the id stays so saves keep working) is the fourth hero: a pixel-art great white from a sheet of four poses (idle, swim, attack, hurt) supplied by
Rhopers (`tools/fang/fang_sheet.jpg`). `tools/fang/convert_fang.py` samples each pose to art pixels, maps them to Endesga 32
plus three neutral body greys (its signature colors), turns them to face right and writes `fang-*.json` (framework `fang`, same art
for all three stages; the hatchling is made by `egg_hatchling.py`). The hurt pose is the `damage` frame. Nov 26: the swim is from
Rhopers' new sheet (`tools/fang/elder_shark_swim_sheet.jpg`: IDLE and SWIM with the tail curving down): `tools/fang/update_swim.py`
(runs `build_swim.mjs` with the skin engine, then `egg_hatchling.py fang`) grew the canvas to 100x60 (8 rows above and below; the
mouth moved to [84, 36]), matched the new poses to the old body length, palette, snout and head height, and made move = [idle, swim],
idle and rest = the new idle (seedVersion 4, hatchling 6; `VERSIONS` in `egg_hatchling.py`).
**Elder Croc** is the fifth hero: a pixel-art crocodile from a sheet of poses (idle, walk, bite, hurt) supplied by Rhopers
(`tools/elder/elder_sheet.jpg`). `tools/elder/convert_elder.py` finds each pose as a connected shape on the navy background
(labels and stray bits skipped), samples it to art pixels, maps it to Endesga 32 plus three signature colors (lime body, pale
belly, pink mouth), turns every pose to face right and writes `elder_croc-*.json` (framework `elder_croc`, 100x56 canvas, same
art for all stages; hatchling by `egg_hatchling.py`). Walk = swim (`move`; its first frame is `idle` and `rest`), bite =
`attack`, the standing poses = the level-up roar (`celebrate`), the first hurt pose = `damage`.
**Beta step 5 (Dec 4): saves survive updates.** `tests/fixtures/save_v0.88.0.json` is a real backup file from v0.88.0
(level 32 crocodile, 8 perks, every gate open, eel beaten, summit; made by `tools/fixtures/make_save_fixture.mjs`, with the
run's expected state in `expect`). `save_fixture.mjs` loads every fixture through Options > Backup > Load file and checks that
Continue brings back the same hero, level, perks, gates, bosses and crab level. Never edit an old fixture: when the save format
changes, write a migration (SaveManager `migrate`) so the old fixtures still pass, and add a new fixture from the new version.
**Beta step 6 (Dec 4): long-run stability.** `tools/soak/soak.mjs [secondsPerStint] [out.json] [hero,hero]` (preview on 4173)
has the bot (`?bot`; test settings are off in bot mode, so the script sets the level, opens the gates and moves the hero, a
land hero onto an island) play heroes in every region in ONE browser session; `SOAK_LEVEL=1 SOAK_REGIONS=volcano,trench` for
low-level stints. Result on v0.88.0: all 7 heroes x 7 regions (30-45 s each) with zero page errors, console errors or
problem-log entries, the JS heap flat at 140-210 MB across 49 restarts, about 5,000 scene objects of which ~250 visible and
~20 on screen (stars, kelp, pooled fish). 12 forced deaths (crocodile, raptor, Elder Croc, Spino) all restarted cleanly. The
bot never died or levelled much at those levels, and it gets stuck on land with the raptor (PlayerBot is a swimmer): it checks
stability, not balance. Frame rates in the headless software renderer (8-14) say nothing about real devices (step 2).
**One-hand controls, part 3 (Dec 5, v0.91)**: land heroes too. The D-pad floats to where the thumb lands (`Joystick.padX/padY`;
it rests at the bottom middle), so sliding sideways walks and up jumps; far from that point sprints; a quick tap pounces; EAT
and SPRINT are hidden. Biting land animals is automatic (`LandLifeSystem.inReach`, a quick bite when one is at the jaws).
Gates are gnawed automatically (`GateHost.biting` is true in one hand; a gate only acts when you are at it). Not the
fisher's hook (`eatHeld`): automatic would free you at once, so one-hand players sprint free. Options > One-hand thumb:
Right/Left (`ce.onehandside`) mirrors the ability button. E2E: `one_hand_land.mjs` (raptor, upright phone).
**One-hand controls, part 2 (Dec 5, v0.90)**: held upright, `GameScene.targetZoom` fits the WIDTH (`width / 780`, 0.45 to
1.2): about 780 px of water across (it was 650). The resting stick hint sits at the bottom middle; the ability button moves up
and right (`width - 62, height - 250`). The coach says "Put your thumb anywhere and slide to swim" and that eating and biting
happen by themselves (`CoachFacts.oneHand`). Auto bites are quick: `openPlayerJaw(null, false)` (no holding; held jaws slowed
the hero up to 2 s), and only a real EAT press holds (`manual` vs `auto` in updatePlayerEating).
**One-hand controls, part 1 (Dec 5, v0.89)**: `src/ui/oneHand.ts`; Options > One-hand controls: Auto (default: on while a touch
screen is held upright), On, Off (`ce.onehand`). On: the stick starts ANYWHERE (the Joystick zone covers the whole screen; HUD
buttons sit above it), sliding past `SPRINT_PAST` x the radius sprints (the ring turns gold; `stick.sprint`), a quick tap
(`isTap`: under 260 ms, under 14 px) uses the stage ability (`uiDash`), and eating is automatic (GameScene.updatePlayerEating
acts when last frame's `mouthState` was canSwallow or canBite); EAT and SPRINT are hidden (kept while the land D-pad shows,
until part 3). HudScene sets `controller.oneHand` every frame (a new run makes a new controller). E2E: `one_hand.mjs` (a
390x844 touch phone, CDP touches). Next: part 2 upright layout, part 3 land heroes and the left-hand option.
**Last fixes before sharing (Dec 12, v0.96)**: link preview (`index.html` description and Open Graph tags; `public/og.png`
1200x630 from `tools/og/make_og.py`, which uses the game's own screenshot and icon). `docs/TESTER_NOTE.md`: the message to send
testers (English and Brazilian Portuguese). Gates: at a gate you may break, pushing against it says how (`gateHowTo`: "Bite
the Root Tangle 5 times to break through", "Ram the Rock Fall 4 times: sprint into it"), and each hit shows `gateCount`
("Bite 2 / 5"). Death screen: once per device after `NUDGE_AFTER_RUNS` (3) logged runs, a "TELL US HOW IT WENT" button
(`HudScene.deathFeedback`, `ce.fbNudge`) dispatches `ce:feedback`, which the menu answers with Send feedback.
**Feedback and keeping saves (Dec 12, v0.95)**: "Send feedback" (home screen `#btnFeedback`, Options > Beta reports
`#oFeedback`) builds one text with `feedbackText` (src/ui/feedback.ts: the tester's words first, version, device, playtest
summary, the newest 5 problems) and opens the share sheet (`navigator.share`), copying it where there is none; the game
sends nothing itself. src/ui/keepSaves.ts: `askToKeepSaves` asks `navigator.storage.persist()` at start; on iPhone/iPad in
the browser (not the Home Screen app) `#btnHomeTip` offers "Keep your saves: add to Home Screen" until "Got it"
(`ce.homeTip`), because Safari clears a site's localStorage after 7 days without use and Home Screen apps are exempt
(webkit.org/tracking-prevention). E2E: `feedback_saves.mjs`.
**Beta UX bundle (Dec 11, v0.94)**: hooked by the Fisher Ape, the HUD status line says how to get free (`hookedHint` in
src/systems/coach.ts: EAT bites the line or sprint free; one hand: slide far to sprint). The bite ring has 8 teeth pointing in
(`GameScene.drawMouth`), so swallow (smooth) and bite are told apart without colour. Help line 14 px, HUD buttons 15 px.
A brand-new player starts on Easy (`DEFAULT_PROFILE.settings.difficulty`, back on Dec 13); saved choices, and old profiles
without one (sanitized to Normal), are kept. Easy only changes the other creatures (src/data/difficulty.json), never the
hero's speed: the Dec 11 region_twists failure was the test reading the Coral Sea before `applyPerks` had run for level 15
(the stale level 1 head start, 1.15x); `goTo` now also waits for `modsLevel === player.level`.
**Safari (Dec 13)**: CI job "safari (iPhone)" plays tests/e2e/safari.mjs in Playwright's WebKit as an iPhone 13 (first
visit and Home Screen tip, Play, swim, save, reload and Continue, death screen; screenshots uploaded as safari-screenshots).
It is outside the "browser" summary, so a WebKit-only problem shows without blocking a merge. WebKit calls a fetch cut off
by a reload "access control checks": ignored only during the test's own reloads.
**Beta step 3 (Dec 11, v0.93)**: first visit on a phone. BootScene no longer loads the recorded track; HudScene
`loadMusicFile` downloads `MUSIC_FILE` (src/assets.ts) after the home screen shows and `Music.setFile` starts it if its mood
(Sunny Reef) is already on (quiet until then). Coach (src/systems/coach.ts): land heroes (`CoachFacts.land`) skip
'plankton' and get "Walk up to a small animal and ..." for 'swallow' (a land animal eaten = `stats.fish`++ and a bite, so
'bite' passes too); tips are functions of the facts; 'air' (once) when a land hero is in the water (`inWater`); 'hunted'
says "Run away" on land. The HUD help line has origin (0, 1) and wraps at `width - 32`.
**Beta step 4 (Dec 4, v0.88)**: the home screen shows a BETA tag and "Beta · vX" on the version line. Options > "Testing
and admin" (testing, enemy settings, performance meter) is hidden from players: `adminUnlocked()` in testSettings.ts shows it
on a device opened once with `?dev`, after five quick taps on the version line (toggles `ce.admin`; works in the installed
app), or while a testing setting is on. "Beta reports" (problem log, playtest log) stay visible. E2E: `beta_ui.mjs`; tests that
use the admin options set `ce.admin` first.
**CI speed (Dec 2)**: browser suites run in 13 shards balanced by measured time (about 7-9 min each; put a new suite in a
short shard). The `test` job builds once and uploads `dist`; shards download it (no rebuild). A suite that fails is rerun once by
itself and only fails the shard if it fails again (a pass on retry prints a "flaky" warning: fix it). Every suite still blocks
the merge. GameScene also looks every 2 s for an owed perk (`perkCheckIn`). If GitHub drops a push event (outages), the next
merge to main deploys everything.
**Trench Mountain v2 (Dec 2, v0.86)**: `tools/islands/make_mountain.py` now builds 104 x 43 (42 rows above the sea, the sky
goes to 1400): ledges every 4 rows, a cave on the left side (rows 24-26, floor on the row-27 step) into a hidden room in the rock
(semi shelf on row 24, gems), secret sky ledges off the right side (from row 14 up) and the lower left, 23 gems. The summit gives
a free perk once per run: it is kept in `bossesBeaten` as 'summit' (beatenFromSave keeps it; checkPerks adds 1; the run's boss
count leaves it out), achievement `summit` (King of the Mountain); touching the flag again gives nothing.
**Boss cave looks and region layers (Dec 2, v0.85)**: `arenaTheme` per boss ('coral' default, 'lava' for the Lava Grotto:
basalt, lava cracks, glowing vents and shimmer; 'kelp' for the Orca Hall: green water, tall kelp, light shafts), palettes in
arenaArt.ts THEMES. The depth layers are per region (GameScene drawWater, `LAYERS`): back style `spires|kelp|coral` and front
style `thorns|kelp|coral|shards` (sceneryArt makeBackLayer/makeFrontLayer), one flat-color texture tinted per region with
`setTint` + `TintModes.FILL`. One strip per region plus copies at +-W: with scroll factor f the strip sits at
c + (from - c) * f, (to - from) * f wide (c = half the screen), so neighbors meet mid-screen. boss.mjs `askAt` retries the
swim onto the entrance up to 3 times (a busy machine can miss the arrival).
**Boss signature moves (Dec 2, v0.84)**: optional `special` per boss (`BossSpecial` in bosses.ts; modes `ink`, `up`, `aim`,
`slam`). The Kraken: `ink`, a dark cloud (BossSystem.inkCloud, depth 9, stays `duration` s) where it stands, then it darts away
for 1.2 s. Old Orca: `breach`, it swims up over you (`up`, follows your x), a ring marks where you are (`aim`, `telegraph` s), then
it crashes down there in 0.35 s (`slam`) and hits in `radius`. Checked in `bosses_more.mjs`. Flaky e2e made robust: boss.mjs waits
for the game to forget a "Not now"/"Stay" (`caveDeclined`, `exitDeclined`) before swimming back; gamepad.mjs retries X; studio_game
waits up to 90 s for Try in game.
**Two more bosses, rough edges and depth layers (Dec 1, v0.83)**: `bosses.list` now has **The Kraken** (giant octopus, Lava
Grotto at x 61500 in the Volcanic Rift, level 30) and **Old Orca** (Orca Hall at x 91000 in the Kelp Forest, level 45) next to the
Electric Eel. Same arena and moves (BossSystem); optional per-boss flavor `moveText`, `leapText`, `weakText`, `ringColor`
(`ringColor()` in bosses.ts). Achievements `kraken` and `orca`. E2E `bosses_more.mjs`. **Island edges** (makeTileIsland) are
drawn irregular, visual only (the blocks are still what you collide with): rounded outer corners (3 px top, 6 px bottom), sides and
undersides nibbled 0-2 px, curved fillets in the inside corners of wet undersides, little rock drips under wet overhangs; a fill
pass then an outline pass. **Depth layers** in the mood of Hollow Knight (original art, sceneryArt.ts): `makeBackSpires` (ruined
spires, broken arches, chains; scroll 0.85, alpha 0.22, depth -60) and `makeFrontThorns` (dark thorny stalks on the seabed in
FRONT of the fish: scroll 1.25, depth 14). Texture widths keep the loop seamless (323 art px at 0.85, 375 at 1.25).
**Elder Croc, new look and land (Dec 1)**: Rhopers' two sheets (`tools/elder/elder_{swim,walk}_sheet.jpg`, one row of 4 frames each,
facing left, white background with bubbles) are now its default design: `tools/elder/convert_elder2.py` runs `build_elder2.mjs`
(skin engine like the raptor; signature greens `#668c78`, `#516e5c`, `#436658`; seedVersion 4, hatchling 6). Poses: move = swim 1, 3,
4; attack = swim 1 + swim 2 (jaws open); **walk** = WALK 1-4 (a new optional pose: `PoseMap.walk`, `SkinFrames.walk`, played on land
by `Fish.animate` when `Fish.landSpeed` >= 0, which GameScene sets out of the water); damage = walk 2; idle/rest = walk 4. The first
look ships as the skin **Classic** (`studio/seeds/sk-elderclassic-*.json`, `skinOf`; `SHIPPED_SKINS` in `skins.ts`, offered on the
Look row, whose default chip then reads "New look"). It is **amphibious** (`heroes.elder_croc.land.amphibious`): starts at sea, swims
at full speed with no breath limit, never dries out, walks (170) and jumps on land like the raptor; touch uses the stick in the water
and the D-pad on land. E2E: `elder_land.mjs`.
**Spino** is the sixth hero: Mike's brown spinosaurus with a tall sail, **one sheet per stage** (Nov 26, `tools/spino/spino_<stage>_sheet.jpg`:
the hatchling is drawn inside its egg by Mike, so `egg_hatchling.py` skips Spino; the adult has a pale belly and pale crackle marks on
its back, a later sheet that replaced the yellow-striped one), each with IDLE, SWIM, SWIM ATTACK and HURT top to bottom, facing left
(except the adult's HURT, which faces right: `FACING` in `build_spino.mjs`). `tools/spino/convert_spino.py` decodes them and runs `build_spino.mjs`, which uses the
Sprite Studio skin engine (`public/studio/skinmaker.js`): clears closed-in white background pockets (between legs), finds the four poses
(labels, splash and blood dots skipped), turns them right, maps colors to Endesga 32 plus three signature browns measured on the sheets
(`SIGNATURE`; Endesga's nearest read red-orange) and places them on the `spino` framework (112x52, mouth [105, 23]). Swim = idle + swim
(idle and rest = idle), bite = swim + swim attack, hurt = hurt, roar = the bite then idle. seedVersion 6 (adult 7, since its sheet was replaced after 6 shipped). (The first Spino,
Nov 25, was blue, from `spino_sheet.jpg`.)
**Drifter Raptor** (id `raptor`, Nov 30) is the seventh hero and the **first land hero**: Mike's red feathered raptor (teal feathers,
grey beak) from three sheets of Rhopers' (`tools/raptor/raptor_{idle,walk,bite}_sheet.jpg`, a 2x2 grid of labeled frames each,
facing left). `tools/raptor/convert_raptor.py` decodes them and runs `build_raptor.mjs` (skin engine like Spino: pale effect strokes
and closed-in white pockets cleared, white fringe along the outline cleared, turned right, Endesga 32 + signature `#933d3d`, `#5b2328`,
`#357167`, framework `raptor` 112x64, mouth [96, 26]). Poses: idle = IDLE 1-4, move = WALK 1-4 (also its swim), attack = BITE 1-4
with `open` on BITE 2, damage = BITE 4, celebrate = BITE 1 + IDLE 1 (the engine keeps 5 frames a pose and no idle, so idle goes in as
celebrate and is moved). Juvenile and adult share the drawing (seedVersion 3); the hatchling is in its egg (`egg_hatchling.py raptor`).
Land rules (`balance.json` heroes.raptor `land`, `landHeroOf`, `GameScene.landHero`): a new run starts standing on the Home Island
(`placeOnHomeIsland`; also when a save is deep at sea); on land it walks at `walkSpeed` (x the species' sprint multiplier when
sprinting), jumps once per fresh push up (`jumpPressed`: up or an up-diagonal, dirY < -0.65; holding it never re-jumps, letting go anywhere readies the next jump, and a stick tilted a little up while walking never jumps; the sea heroes' sprint + up hop does not apply), falls with its own `gravity` (a quick hop of about 2.5 blocks) and never moves faster than `airSpeedMax` sideways in the air (Nov 30 fixes: it hopped all the time; and the touch joystick reports its direction in pixels, dirX 60 not 1, which walking multiplied, flinging it across the island: `GameScene.update` now makes every intent direction a unit vector; E2E `raptor_touch.mjs` drags the real joystick), steers in the air at walk speed and never dries out; at sea it swims at
`swimSpeedMul` (`envSpeed`), holds its breath for `breathSeconds` with its head under (`breath`, refilled `breathRefill` x faster out
of it; not in boss caves), then loses `drownDamagePerSecond` of max health a second (death cause `drowned`); the HUD shows "Holding
breath" / "OUT OF BREATH"; up at the surface jumps it out (`checkLeap(intent)`). Abilities Lunge / Feeding Frenzy / Crushing Bite. Breath lasts 60 s.
**Great Hammerhead** (id `hammerhead`, Dec 28, v0.98) is the eighth hero, added at Rhopers' request during the content freeze:
his ten strips (`tools/hammerhead/01_hatch.png` ... `10_idle.png`, five numbered frames each, facing left, white background
with a drop shadow). `tools/hammerhead/convert_hammerhead.py` (PIL + numpy) cuts each strip into its 5 cells, clears the
background, shadow, numbers and small motion marks (the hatch and electric strips keep their sparks and shell pieces), samples
every frame at one scale (2.75 source px per art px) onto the `hammerhead` framework (100x64, body center = canvas center),
maps colors to Endesga 32 plus signature `#afeff6`, `#84cedf`, `#ebda96` (electric glow and sparks; only strongly colored
pixels may use them), turns the frames right and pins the snout in swim, idle and bite frames. Hatchling = Rhopers' own egg
drawings (so `egg_hatchling.py` skips it): idle = looking around, move = the egg bob, bite (open = frame 2), hurt, shout as roar.
Juvenile and adult share the free shark: idle, swim, bite, hurt, roar = the electric strip, plus two **optional poses** any
design may have (`PoseMap`/`SkinFrames` `special` and `hatch`, `Fish.playSpecial`/`playHatch`, played once over everything
else): `special` plays while the stage ability fires, `hatch` (on a juvenile) plays once when `evolve` reaches the juvenile.
Abilities Dart / **Electric Pulse** (`shock`: `tailSlam('shock')`, slam's burst with its own numbers, a cyan ring, a flash and
the special pose) / Feeding Frenzy. Agile (turnSpeed 6), thin hide (armor 0.08). E2E `hammerhead.mjs` (shard "heroes 1"; its
screenshots are uploaded as the `hero-screenshots-*` artifact).
**Late designs (Jan 1, v0.98.1)**: the home screen waits at most 4 s for the creature looks before a run starts. On Rhopers'
iPhone a Great Hammerhead run (the biggest designs) started before its design arrived, and `applyLook` fell back to the
species' placeholder art (the crocodile atlas frames) for the whole stage. `GameScene.fetchLookLater` now fetches a missing
stage design and calls `applyLook` again when it arrives. E2E: `hammerhead.mjs` delays the designs by 7 s; `safari.mjs` step 5
picks the hammerhead with a real tap on an iPhone 13 screen and starts a run.
**Land life and air spots (Nov 30, `src/scenes/LandLifeSystem.ts`, pure rules `src/systems/landLife.ts`, art `src/systems/landCritterArt.ts`,
`balance.json` "landLife")**: critters (Chicken and Lizard and Beach Crab on sand/mangrove/volcano, Penguin on icebergs; original
pixel grids, auto-outlined, 2 walk frames, drawn at 3 world px per art px) walk the flat block tops above the water (`walkSpans`, one
per `blocksPerCritter` blocks, at most `maxPerSpan`), pause and wander, and run from the player within `fleeRadius` (chickens flap).
Out of the water, EAT's snap (`snapBite`) eats the nearest one in reach (`landLife.biteAt`): XP = `xpShare` of a level via `gainXp`,
popup with its name, it comes back after `respawnSeconds` out of sight. Air spots (`airSpots`: one every `air.spacing` px at depths
stepping through `depthMin`-`depthMax`, moved out of rock) puff bubbles and, for land heroes only, are drawn as a big bubble; a land
hero inside one (`air.radius`) refills its breath at `air.refillPerSecond` ("Air!"). **Getting on islands and eating on land (Nov 30, v0.78)**: a land hero jumps out of the water at `exitJumpSpeed` (780, enough to reach an island's top from beside it); in the air, pushing toward an island's side (or bumping it) with the top no more than `land.ledgeGrab` (60) px above the feet climbs onto it (`GameScene.ledgeGrab`, every hero). `Fish.pose` (out of the water) now runs the same timers as `swim` (`tickTimers`: bite and dash cooldowns, stun, safety time, healing; plus stamina and hit-stop): before, the bite cooldown never ran out on land, so after one critter a land hero could not bite again. `landLife.biteAt` measures against the drawn body; critters flee slower (chicken 110, lizard 140, crab 80, penguin 70).
**Land fighters and the pounce (Dec 1)**: hostile kinds in `landLife.kinds` (`hostile`, `hp`, `damage`, `aggroRadius`, `chargeSpeed`, `windup`, `minSpanBlocks`): Wild Boar (sand, mangrove) and Monitor Lizard (volcano), one on every other run long enough (`hostilesFor`), never on the Home Island (where a land hero starts). The ability button reads POUNCE for a land hero on land. `fighterStep`: idle (wanders, never flees) -> sees a player on land on its run: windup (a red "!", shakes) -> charge -> on contact `GameScene.landHit` (`damage` of max health, knocked up and away, safety time) -> rest. Bites take `hp` down ("N left", knocked back); beaten = eaten (bigger `xpShare`). A land hero's Lunge on land is a POUNCE (`landLife.pounce`: leap `speedX`/`speedY`, jaws open, bites what it hits for `damage` bites, `GameScene.pounceT`).
**Touch D-pad for land heroes (Nov 30, `Joystick.dpad`, set by `HudScene` from `GameScene.landHero`)**: instead of the floating stick, a fixed retro cross of arrows bottom-left; a thumb anywhere on the left half points from its center, snapped to the 8 arrows at full strength (a unit direction), so walking is steady and up jumps; the pressed arrows light up. The help line and the coach say walk/jump. E2E: `raptor_touch.mjs`.
E2E: `raptor.mjs`, `land_life.mjs`; unit:
`tests/landLife.test.ts`.
Abilities: croc Shell Guard / Lunge / Death Roll; Elder Croc Lunge / Death Roll / Crushing Bite (armor 0.3, slower); Mosa Dart / Tail Slam / Crushing Bite;
White Shark Dart / Lunge / Feeding Frenzy (a short bite and speed boost on top of the perks); Elder Shark Lunge / Crushing Bite /
Feeding Frenzy (tougher skin than the White Shark); Spino Lunge / Tail Slam / Feeding Frenzy (fast, armor 0.15); Great Hammerhead Dart / Electric Pulse / Feeding Frenzy (agile, armor 0.08).

## Sprite Studio -> game (`src/skins.ts`, `public/studio/index.html`)
Every creature look (hero stages and reef creatures) is a studio project id. The menu loads them all with
`loadStageLooks([...ALL_STAGE_SKINS, ...ALL_SPECIES_LOOKS])` (again on focus and on returning home): the studio
copy wins unless it is an untouched, outdated starter (shipped `SEED_STAMPS` timestamp and lower `seedVersion`),
then the shipped seed; Boot's `look:` seed cache is only the last fallback. Studio pose fps reach the game
(`SkinFrames.fps`). Studio rules: `seedStarters()` runs before opening `?project=`, and opening a project keeps
its `updatedAt` (`S.stamp`); only a real edit stamps a new time. The home Sprite Studio card lists every design
with a direct link. `tests/e2e/studio_game.mjs` covers the whole chain. The studio's **Original** button (starter
designs and their `-vN` copies) restores one pose or the whole drawing from `studio/seeds` (with undo; a whole
restore keeps the shipped stamp, so later shipped versions still apply).

**Central Sprite Studio (Dec 2, v0.87)**: one studio for all of Rhopers' games lives in its own repo (GabeRhopers/sprite-studio,
https://gaberhopers.github.io/sprite-studio/?game=ce; same web address as this game, so on a device it shares the `spritestudio:`
drawings). This studio keeps working on its own (offline, Try in game) and links there ("All games" in the top bar, `#btnCentral`).
**Open project file** (Projects dialog, `#npFile` -> `#projIn`): opens a `.sprite.json` from any studio as a new project after
`checkProjectFile` (canvas 1-256, hex palette, frames of w*h chars in the palette, at most 5 frames a pose); Export > Project file
tags `game: 'ce'`. CSS `[hidden]` now really hides (the Jaws row showed on every pose). Keep these in step with the central copy.
E2E: `studio_import.mjs`.

**New skin** (`public/studio/skinmaker.js`, a plain ES module the studio page loads as `window.SkinMaker`; pure, unit tested
in `tests/skinmaker.test.ts`): a new look for a hero, from a picture or as a color version, all three stages. The browser
version of what `convert_elder.py` and `egg_hatchling.py` do: background = transparent, or the most common border color, but
only the part connected to the picture's edge (a dark body that matches a navy sheet stays in the sprite) with a tolerance set by
the background's noise; sprites = 8-connected shapes of at least 20% of the biggest; short wide shapes are text labels and
start a new pose group (no labels: one group per row); one shared scale fits the biggest sprite on the hero's canvas (size
slider 50-100%); colors map to Endesga 32 plus up to 3 signature colors (k-means on the far ones); facing = the column profile
compared with the hero's own juvenile (`facesRight`); pose guess per group (a much taller group = Roar, then Swim, Bite, Hurt;
4+ groups = Swim, Swim, Bite, Hurt); placed like the converters (snout fixed for swim and bite); missing poses are made (one
swim frame -> tail sway, no bite -> the jaw opens); hatchling by the egg port (`eggHatchling`, shell and hide per hero in
`SKIN_HEROES`); color versions `recolor` (dark, albino, golden; the outline stays). The wizard (topbar **New skin**, or
`studio/index.html?newskin=<hero>`) shows each sprite with a pose menu and a turn-around button, live previews, a name and
"also make" colors. A skin is saved as `sk-<time>[-<d|a|g>]-<stage>` projects tagged `skinOf: { hero, name, set, stage }`
(serialize keeps it, so editing a skin design keeps it in the skin), and the adult opens for adjusting.
Game: the home screen's **Look** row under the heroes (`renderLookPick`: Original, each complete skin of the picked hero from
`heroSkins(listStudioProjects())`, "+ New skin") saves `settings.looks[hero] = set` (`sanitizeLooks`); `setHeroLooks` +
`loadLooks` load the picked sets; `GameScene.applyLook` uses `heroLookSkin(hero, stage)` (texture `skin_<id>`) and falls back
to the hero's own design. The hero buttons and the home logo show the picked skin. E2E: `skins.mjs` (Rhopers' Fang sheet).

## Terrain (`src/systems/terrain.ts`, art in `src/systems/terrainArt.ts`, `balance.json` "terrain")
The seabed is a ground line (`groundAt(x)`): dunes everywhere, rocky ridges, and seamounts whose plateau tops
reach into the Reef (so juveniles, who can't swim deeper, still see scenery) with coral gardens on top. Islands
are built from blocks (`src/systems/tileIslands.ts`, see "Islands built from blocks"); `ceilAt(x)` is an island's
underside there. Solid = below the ground, inside an island block, or inside a mid-water rock. `GameScene.collideTerrain` pushes every
swimmer out along the normal each frame (no Arcade bodies for terrain; ramming it fast stuns the player like a rock).
Brains steer away (`AIWorld.terrain.avoid`) and never pick wander points inside it; fish, food, rocks, kelp,
bubbles, skeletons and the crab's home all use the ground line. Mangrove roots and coral gardens are hiding
places (pushed into `kelpZones`). `seabedTop` is still the base of the depth math (areas, depth limits).
Keep the world center clear: the player starts there.
Scenery (`balance.json` "scenery", art in `src/systems/sceneryArt.ts`, painted on a `Grid` and auto-outlined):
pieces sit on the ground line at their x (galleon, a wreck on a seamount top, submarine, whale bones, ruins, an
arch, vents, cannons, chests, a helmet, an anchor). Kinds in `hide` are hiding places; the arch is a ring of rock
circles in the `rocks` group (solid, open underneath); vents puff bubbles and heal the player (`inVent`,
`healPerSecond` of max health). Rocks and kelp keep clear of scenery (`sceneryAt`). Floats (rowboats, a beach
ball, bottles) bob at the surface. Far parallax layers: islands on the horizon (Shallows), faded peaks (Reef).

## The looping world and regions (`src/systems/regions.ts`, `balance.json` "world", "regions")
The sea is `world.width` (114000) wide and loops: x and x + W are the same place. Seven regions left to right
(tropics, then the deep, then the poles; one Tide each): Coral Sea (0-24000; 0-9000 is the original map), Mangrove
Swamp (24000-38000), Sargasso Drift (38000-54000: open blue water, golden weed mats float at the surface and are
hiding places, `scenery.floats` kind `weed`), Volcanic Rift (54000-72000), Twilight Trench (72000-84000: a sea cave, five overlapping `roof` block slabs (style `cave`) make one roof over
the whole trench, so no sunlight reaches in; high seamount walls either side of a deep floor, glowing sea pens), Kelp Forest (84000-98000: rocky ridges and dense
giant kelp, `makeGiantKelp`, extra patches on top of `world.kelpPatches`), Frozen Sea (98000-114000). The 4 old regions
were doubled on Nov 23 (first half = old layout, second half mirrored); the 7-region order came the same day (the Rift
moved +16000, the Frozen Sea +42000). Saves from the 72000 px sea are moved to the same place (`migrateX`,
`Checkpoint.worldW`). Fish farther than
`ai.sleepDistance` (12000) from the player sleep (`Creature.asleep`: no thinking, no physics body, not drawn) and wake
where they were; `populationScale` grew with the sea; crowd control caps the density (below). Each region has water colors (`regionStops`), ground colors (`makeGround`, chunked to 1024 art px for iPads),
kelp (reeds, tube worms, brown kelp), rock tint, island style (`sand`, `mangrove`, `volcano`, `iceberg`) and music
mood. Volcano islands (block template `crater`) have lava glowing in the crater and no roots; LightScene makes every vent glow orange; borders blend over `regions.blend` (dithered). Terrain shapes use loop distance and
`wrap(x)`, so the ground repeats. Scenery within `loopOverlap` of an edge is copied past the other edge
(`mirrorEdges`, incl. rock circles, hide zones, vents, swaying kelp). The player wraps at the edges (`loopWorld`
-> `loopShift` moves player, camera, food and bubbles by W in one frame); every fish is kept within W/2 of the
focus (`keepNearFocus`); Brains aim at the nearest copy (`AIWorld.wrapNear`); `inKelp` folds x. Far parallax
layers use texture widths that make W x scrollFactor a whole number of tiles (no jump). Far fish think every third
frame (`LOD_DISTANCE`); far scenery is hidden (`cullStatics`). A region banner shows on entering. New runs start at
`world.startX`. Region gameplay twists come next (plan doc).

## Region twists (`src/systems/regionTwists.ts`, `balance.json` "regionTwists")
Each region plays a little differently (a missing field is 1 = no change): `vision` (every fish's sight there,
via `AIWorld.visionAt` in Brain.decide; Swamp 0.7), `food` (plankton density, Swamp 1.6), and for the player
`hunger` and `speed` (Volcanic Rift hungrier; Frozen Sea slower and hungrier), `ventHeal` (Rift x2, Ice x1.5) and
`ventWarms` (Frozen Sea: resting by a warm vent cancels the hunger and speed twist; the Frozen Sea has 6 vents),
`current` (Sargasso: px/s pushing every awake swimmer east, `updateEnvironment`), `bigSlow` (Kelp: `Fish.envSpeed` for
the adult player and tier 3+ fish), `dark` (Trench: `GameScene.regionDark` eases toward it; LightScene darkens around
the player day and night and lights the plankton).
GameScene: `twistOf(id)` (cached), `twist` (player's region), applied in `applyPerks` (re-run when
`twistKeyNow()` = region + warmed-by-vent changes), `updateVents` and the plankton density. The area banner shows the
twist's `hint` in a smaller line (`HudScene.areaBanner(name, hint)`). E2E: `region_twists.mjs`.

Gates (one per border): Root Tangle (10, bite), Weed Raft (20, bite, golden), Rock Fall (30, ram), Trench Lip (40,
ram), Kelp Curtain (50, bite), Ice Walls (60, ram, both sides of the Frozen Sea). Gate styles: roots, weed, kelp
(strands painted with their palette), rocks, ice.

## Gates between regions (`src/systems/gates.ts` rules, `src/scenes/GateSystem.ts` art and play, `balance.json` "gates")
Each Tide opens the next region: Root Tangle (Coral Sea -> Swamp, x 24000, after the level 10 crab, bite it 5x with EAT),
Rock Fall (-> Volcanic Rift, x 38000, crab 20, ram 4x), two Ice Walls (-> Frozen Sea, x 56000 and 71900 at the loop's
seam, crab 30, ram 4x). A wall spans the whole water column, is solid for the player only (fish slip through), shows 3
crack stages, then breaks with bursts and a banner (`HudScene.bigBanner`). Too early: pushed back plus a "Beat the level N
Checkpoint Crab" popup. Rams count the speed aimed at the wall above `gates.ramSpeedRatio` x cruise (or a dash); the wall
bounces you back (`bounce`) so holding forward keeps ramming. Broken gates are saved (`Checkpoint.gatesOpen`), kept by
SWIM AGAIN (`nextGatesOpen`); saves from before gates keep the whole sea open (`openedFromSave`). Walls near the seam
get a copy past the edge. Tests that are not about gates call `gates.openAll()`. Leopard Seal unlocks at 31 and the
Giant Octopus at 21, when their regions open. E2E: `tests/e2e/gates.mjs`; unit: `tests/gates.test.ts`.

## The deeper sea (v0.69, Nov 27)
- `world.height` 3200 -> 6020: the water (surfaceY to height - seabedDepth) is 5640 px, twice the old 2820. Everything given as a
  share of the water follows on its own (depth bands, species depths, seamount tops, structures, player start). Things in px
  were scaled where they should reach across the water: giant kelp heights (shares 0.6-0.94), the far peaks backdrop (43% of
  the water), the Fisher Ape's hook (hookDepthMin/Max halved to keep the same px). `crowd.regionMaxDensity` 11 -> 14 so the
  taller bands are not half empty (`nearMax` still caps the awake fish). Islands, ridges and dunes stay in px.
- e2e tip: never return a game object from `page.evaluate`/`waitFor` (`!!g.player`, not `g.player`): serializing the scene
  graph went past Node's string limit (ERR_STRING_TOO_LONG) once the world grew.

## Mid-water structures (Nov 27, `balance.json` terrain `structures`, `Terrain.structures`; `tests/structures.test.ts`, `tests/e2e/structures.mjs`)
- Each region has its own mix (`PLANS` in `tools/structures/place.mts`, 30 in all) and its own material (`STRUCTURE_LOOKS` in
  worldTextures): Coral Sea coral ledges and stone, Swamp sunken logs and a mud lump, Sargasso floating weed mats only (open
  ocean, no rock), Volcanic Rift basalt outcrops with glowing specks, Twilight Trench ledges stepping into the dark, Kelp Forest
  mossy stones, Frozen Sea ice shelves and ice chunks. The script keeps them clear of the ground, islands and the start; rerun
  it after big terrain changes and paste its output. `y` is the share of the water (center of a rock, top of a shelf).
- **rock** (outcrop): an oval `width` x `height`, solid all round. `Terrain.isSolid`, `resolve` (push-out to the inflated oval,
  after ground and ceiling) and `avoid` (AI steers around) include it, so spawning, wandering and `collideTerrain` need nothing
  else. Round sides: swimming into one you slide over or under it.
- **shelf** (semi-solid): a ledge `width` long, one-way. `Terrain.shelfUnder(x, prevY, y, r)` returns its top only when the
  swimmer was entirely above it before the move; `GameScene.collideTerrain` keeps each creature's last y (`shelfPrevY`, jumps
  over 300 px count as teleports) and sets it on top. From below or the side it is open water (`isSolid` ignores shelves).
  No drop-through button yet: swim off the end.
- Art: `makeOutcrop` / `makeShelf` (worldTextures) with the region's look, drawn by `placeStructures` at depth -14 (named 'structure'). The map shows
  them (grey ovals, coral ledges; ThingKind 'structure', not editable yet).

## Leaping and land (`GameScene` "Land" section, `balance.json` "land")
- Sprint upward through the surface to leap (`checkLeap`: sprinting, near the surface, rising faster than `jumpSpeed`). No extra button.
- **The island jump (Jan 1, 2027, v0.99; Rhopers: "going into the islands is very hard")**. The old leap was its upward speed
  x 1.25, at most `maxJumpSpeed` 560 under `gravity` 1300 (about 120 px), and a bigger body starts it deeper (its feet are low
  when its head breaks the surface): a flight simulation of the real islands (`tests/islandJump.test.ts`) got onto the island
  in about 1 leap in 10 (666 of 6528), almost never for an adult, whose feet barely reached the waterline while every island's
  first step is a block above it. Now `checkLeap` asks `islandJump` (`src/systems/islandJump.ts`, pure): within
  `land.assist.range` px of an island side (pushing toward it, or straight up: the nearest side), the leap is aimed so the feet
  clear the first step above the water by `clearance` and land on it (the first column whose top is above the water, up to 3
  blocks in; at most `maxSpeed`). A sea hero still needs sprint, but only `minRise` px/s of rise and a push up of `minUp` (a
  slanted approach works); land heroes jump with up as before, aimed the same way, and may go faster sideways than
  `airSpeedMax` during the jump. While `GameScene.leap` runs, a bump against a lower step keeps the sideways throw (it went to
  0 and the hero fell back), and the ledge grab looks toward the island (`ledgeGrabAt`, moved to islandJump.ts; a straight-up
  throw used to look right, away from an island on its left). The simulation now lands 5780 of 5780 (4 heroes x 4 sizes x
  every island side x near and far x straight and slanted). Also: a sea hero on land hops with a fresh push up (no sprint),
  `crawlSpeed` 90 -> 120, `drySafeSeconds` 5 -> 8, the coach's one-time `island` tip (`islandHint`, `GameScene.nearIsland`),
  and an Islands part in How to play. E2E: `island_jump.mjs` (shard "heroes 1"; real keys for 5 creatures on 6 islands, the
  no-sprint hop, the tip, and a phone held upright with one-hand touches; screenshots `island_*.png`).
- `landState` is 'water', 'air' or 'land'. `updateOutOfWater` applies gravity, lands on islands, crawls and hops. `collideTerrain` skips the player out of the water.
- **Islands built from blocks (v0.71, Nov 30; `src/systems/tileIslands.ts`, pure; `tests/tileIslands.test.ts`)**. The Nov 27
  smooth islands (one profile per island + a sandbank ceiling line) still let creatures get up them, so all 48 were removed with
  their code (`islandShape.ts`, `IslandLand`, the ceiling array, the per-style art makers). Now an island is a grid of square
  blocks (`TILE` = 32 world px = 8 art px) from a text template in balance.json `terrain.islandShapes` (`rows` of `#`/`.`,
  `water` = index of the first row under the surface; made by `tools/islands/make_shapes.py`, editable by hand) placed by
  `terrain.islands` (`x`, `shape`, `style`). Blocks sit on one world grid: `world.surfaceY` is a multiple of TILE (288; the
  sky grew from 120 so islands can stand up to 8 blocks high and land creatures can jump; `world.height` 6188 keeps the water
  5640 px). The SAME blocks are: solid underwater (`TileIslands.resolveCircle`: out of the nearest EXPOSED face only, so a
  seam between two blocks is a flat face and nothing ramps up a side; deep inside: the shortest way out), the ground on land
  (`moveBox`: sideways then up/down in quarter-block steps; walls stop sideways moves completely, no step-up; falling onto a
  block top lands; a jump into an underside stops), and the drawing (`terrainArt.makeTileIsland`: one 8x8 art tile per block,
  style colors by depth, a cap on exposed tops (grass, mud, snow), an outline on exposed sides; palms on sand, bushes on
  mangroves, lava in volcano craters, roots under sand and mangrove islands = `rootZones` hiding places). Terrain:
  `islands` (`TileIslands`), `isSolid`/`resolve`/`avoid` include the blocks. GameScene: `drawIslands`, `landTopAt` =
  `islands.topAt`, `updateOutOfWater` uses `moveBox` (+ air steering toward `crawlSpeed` x 1.5; sprint + up hops one or two
  blocks). 21 islands: the big flat Home Island (x 1300, for the Nest), sand islands, 3 mangroves, 3 volcano craters, 5
  `roof` slabs over the Twilight Trench, 4 icebergs (`peak`). Map: islands are things with a Shape menu (no width/depth
  sliders); custom maps saved before v0.71 drop their old island list (it falls back to the Original's). E2E: `islands.mjs`
  (drawn over the blocks, a step stops a walker, a hop gets up, swimming up an island's side never lifts you onto it), `land.mjs`.
- `updateDrying`: safe for `drySafeSeconds`, then `dryDamagePerSecond` of max HP. Death cause 'dried'. The HUD shows the countdown and a warning.
- E2E: `tests/e2e/land.mjs`.

## The Trench Mountain (Dec 1, v1; `tools/islands/make_mountain.py`, `balance.json` islandShapes `mountain`, style `mountain`)
A big stepped mountain (82 x 37 blocks, 36 above the water, top at y -864) standing on the Twilight Trench's cave roof at x 78000,
for land heroes to climb. Steps are 3 blocks high (a jump plus the ledge grab). Template chars beyond `#`/`.`: `=` **semi-solid
ledge** (`TileIsland.semi`; `moveBox` lands feet coming down onto one unless `drop`; walls, heads and swimmers ignore them;
`standing`/`onSemi`; down on a ledge drops through, `GameScene.dropT`), `*` a **gem** and `^` the **summit flag** (`gems`, `summit`;
`LandLifeSystem.finds`: touch to take, `landLife.finds` `gemXpShare` each, "Gem N/11"; the summit gives `summitXpShare` and a SUMMIT!
banner, once per run). Mountain Goats (harmless, every other step) and Wild Boars live there. Art: grey rock with snow caps,
wooden planks for ledges. The world gained sky: `world.skyAbove` (1400) px above y 0 (sky rect, stars, physics bounds);
`GameScene.fitSky` keeps the camera's top at 0 unless the hero climbs higher, so sea play looks the same. `TileIslands.topAt`
takes the highest top of overlapping islands; the Trench darkness (`regionDark`) applies only under the water. Map checks allow
mountain/cave overlaps. E2E: `mountain.mjs`; unit: `tileIslands.test.ts` (semi-solids).

## The Nest and achievements (Nov 30; `GameScene` "the Nest", `src/systems/achievements.ts` pure, `menu.ts` "achievements and the Nest")
- **The Nest** (`balance.json` "nest", art `terrainArt.makeNest`: a woven bowl with a dark door and eggs on the rim) stands on the
  Home Island at `offset` from its middle (`GameScene.nest`). Touching it (within `enterRadius` + the hero's size; land or air,
  any hero) calls `enterNest`: full health, stamina and breath, a checkpoint, the achievement check, then `ce:nest` with
  `nestReport()`. The menu pauses the game and opens **Your Nest** (`#panel`, tabs `data-nesttab`): Rest (safe, healed, saved),
  Stats (this run: level, time, plankton, fish, defeated, crabs, bosses, regions; all runs: runs, bests, deaths by kind),
  Achievements (earned first, `.ach.got`), Creatures (`data-switch`: this run is saved, `goHome`, then `showHome` picks that
  creature and continues its game or starts one; `switchTo`). **Leave the nest** (`#nLeave`) resumes (`leaveNest`); it asks again
  only after `askAgainRadius` away (`nestDeclined`). Within `safeRadius` (`inNestZone`) fish can't see the hero (`isHidden`) and
  `attackPlayer`/`hurtPlayerBy` do nothing. Never in boss caves, bots or test swims.
- **Achievements** (20, `ACHIEVEMENTS`: first fish, plankton, fish, kills, levels 5/10/20/30/50, crab, Electric Eel, Reef, Deep,
  Swamp, all 7 regions, stand on land, rest in the Nest, a night, 10 minutes, a land creature). `GameScene.updateFacts` keeps the
  run's facts (regions visited, deepest band, landed, nested, a night seen through to dawn) and once a second sends the ids the
  run newly fits (`earned`) in `ce:achievements`; the menu keeps them per player (`profile.achievements`: id -> time,
  `sanitizeAchievements`) and shows each new one in its own toast at the top (`#achToast`, "Achievement: <name>", queued 3.2 s apart; the HUD banners stay for regions, tides and bosses).
- E2E: `nest.mjs`; unit: `tests/achievements.test.ts`.

## Enemy settings (`src/data/adminSettings.ts`, Options > Enemy settings)
Per enemy (species with a population), in sections When / Where / How many / Variety / Strength and behavior:
the spawn factors (below), region weights, depth, appears from level, how many, aggression, vision, top speed, health,
bite, fights-above-its-size. Saved on the device (`ce.admin.enemies`, only differences from shipped), clamped to safe
ranges, applied at startup (`main.ts`) and on Save to the shared SPECIES/BALANCE objects; Reset all.

## Day and night (`src/systems/dayNight.ts`, `src/scenes/LightScene.ts`, `balance.json` "dayNight")
Four periods (Dawn, Day, Dusk, Night) loop; `DayNight.lightAt(seconds)` holds each period's look and blends
neighbors over `blendSeconds` (smoothstep, centered on the change). GameScene keeps `dayTime` (saved in the
checkpoint), `light` and `period`; it colors the sky, fades rays, moves the sun and moon, twinkles stars, and
sets food `density`/`glow`. Brains read `AIWorld.light`: vision (prey vs predators, tier >= 3), predator hunger
at dawn/dusk, sleepy small fish at night. LightScene (between Game and Hud, own unzoomed camera) draws the water
tint, the darkness with a soft opening around the player, and glowing plankton dots above it; it positions them
on PRE_RENDER so they line up with the game camera. HUD: clock (name + progress bar) and a calm period banner.

## Checkpoint Crab (`GameScene` "Checkpoint Crab" section, `balance.json` "checkpointCrab")
Every `everyLevels` (10) levels a crab (species `checkpoint_crab`, look `crab-checkpoint`, drawn by
`tools/heroes/draw_crab.py`, `upright` so it never tilts) appears near the deepest water the player may swim in.
It is a `guardian` creature: its Brain stays in its home band, chases only the player within `guardRange`,
never flees; other fish ignore it; it can't be swallowed. Its health (about `hitsToDefeat` of the player's
bites) and pinch (`pinchHpFraction` of the player's health + stun) are set from the player when it appears.
Defeating it sets `crabLevel` (saved in the checkpoint). After dying, SWIM AGAIN restarts at `crabLevel`
(or level 1), with perks. This replaced the old "back to the start of your stage" rule.

## Tides and endless levels (`balance.json` "tides", helpers in `src/data/index.ts`)
No level cap (`stages.maxLevel` is a practical 999). A Tide is 10 levels (`tideOf`, `tideName`: themes repeat
as "+" versions); the Checkpoint Crab ends each Tide. Past the adult stage (level 30) are Legend levels
(`legendLevel`): the body stays adult-sized (stage `to` 30, `across` clamps), rank and power grow
`legendRankPerLevel` per level (`formAt`), and a perk comes every `legendPerkEvery` levels (`perksEarned`).
Reef fish spawn `aiLevelBonus` levels higher in later Tides. Each level needs at least `levelStepMin` (15%) more XP than
the one before (on top of the curve with `levelHardness`), up to `levelHardnessMaxLevels` (40); after that the
normal curve carries on (a few % per level), so endless levels stay reachable (`xpToNext`, memoized). Tide visuals and music come later.

## Hatchling head start (`balance.json` "earlyHelp", `earlyHelpMods` in `src/systems/perks.ts`)
New hatchlings swim `speed` faster, turn `turn` quicker, drain sprint stamina at `stamina` x (sprint lasts longer) and
take `damageTaken` x damage, fully up to level `fullUntil` (5), fading evenly to nothing at `endsAt` (15). It multiplies
into the player's mods with the perks (`applyPerks`, refreshed whenever the level changes; `PerkMods` gained `turn`
and `stamina`). The pause menu shows the current head start. AI fish are unchanged.

## Map (`map.html`, `src/map/main.ts`, pure model and checks in `src/map/model.ts`)
A second Vite page (`build.rollupOptions.input`: main + map; precached by the service worker, so it works offline), linked from
the Sprite Studio card ("Open the map of the sea") and openable at a spot with `map.html?x=2400`. Phase 1 (Nov 26) = view and
checks; editing is planned in phases (plan doc "Map editor"). `buildMap(BALANCE)` turns the world into `things` (islands,
seamounts, ridges, scenery, floats, gates, caves, the start; ids like `island:3` = index in balance.json) and builds the game's own
`Terrain`, so the seabed drawn is the one you swim through. The canvas squeezes the sea sideways (`view.s` world px per screen px,
whole sea = `W / screen width`) and always fits the full depth (sky, water in the region's 4 colors, ground by kind, islands by
style, depth bands and names); drag/pinch/wheel/buttons/arrow keys; region buttons jump; tap = `hitTest` (point things within 16 px,
then an island above its underside, then the seamount or ridge near the ground) or the region summary. `mapChecks` (errors and
warnings, `CHECKS`): regions cover 0..width with no gaps, things inside the world, nothing solid near the start (scenery you swim
past is fine, the arch counts), gates within `gateSnap` of a border, each cave entrance reachable by the stage at its boss's level,
at least `passage` px of water under every island, islands not overlapping (cave rocks overlap on purpose), big scenery (`FOOTPRINT`
>= 250) not drawn over each other. Today's map has none. `window.ceMap` is for tests. E2E: `map.mjs`; unit: `tests/map.test.ts`.
**Edit (Phase 2, `src/map/edits.ts`, pure; `tests/mapEdits.test.ts`)**: the Edit button (or `map.html?edit`) adds a second header row
(Undo, Redo, + Add, Export file, Rename, Start over, Delete map). Editable lists (`MapLists`): islands, seamounts, ridges, scenery pieces, floats and each
boss's cave entrance x (`LIST_OF`; gates and the start stay put until region editing, Phase 4). Drag a thing to move it (only things,
the map does not pan then), the details panel has sliders (`LIMITS`: width; island depth, seamount top, ridge height; scenery scale),
an island Look menu and Delete (not caves); Add puts the picked kind (`addChoices`: island styles, seamount, ridge, every scenery and
float kind already shipped) in the middle of the screen. Every change is checked at once (Problems updates).
**The Original is never changed (v0.70)**: the shipped map is the "Original", read-only in the editor and always the default to play.
The first change to it (any `commit`) makes a map of the player's, "My map 1", "My map 2"... (`createMap`), and the edit lands there.
Maps live in `ce.maps` (`CustomMap`: id, name, `base` = `fingerprint` of the Original it was made from, `lists` = only the lists that
differ, `updated`; at most `MAX_MAPS` = 12). The header has a map picker (Original, your maps, + New map, "(playing)" marks the one
the game plays) and Play this map; the edit bar has Rename, Start over (copy of the Original again) and Delete map. `ce.map.play`
holds the map the game plays; missing or unknown = the Original (`playMapId`); deleting the played map goes back to the Original.
The old single save `ce.admin.map` is moved into "My map 1" on first read and is not played. The game applies the chosen map at
startup (`applyPlayMap` in `main.ts`, after the enemy settings; `currentMap` holds its id and name). Home screen: a "Map: <name>
Change" chip (shown once the player has a map) opens Which map? (Play reloads the page: the sea is built once). Saved runs remember
their map (`Checkpoint.map`, missing = Original); Continue on another map asks "Switch maps?" (switch reloads and continues by
itself via `requestAutoContinue`, or continue on the current sea). Export file (`exportMap`) + `node tools/map/import_map.mjs <file>` writes them into balance.json for everyone.
`hitTest` also checks the height (scenery and caves on the seabed, floats at the surface), so grabbing an island never grabs a
nearby wreck. E2E: `map_edit.mjs`.

## First minutes coach (`src/systems/coach.ts` pure, `HudScene.updateCoach`, `src/ui/coachStore.ts`)
A new player's first run teaches by doing: one line near the top (`coach` text object), each step moving on as soon as it is
done: swim 400 px (`coachMoved`, wrap jumps ignored), eat 5 plankton (`stats.plankton`), swallow a fish (`stats.fish`), bite
(`GameScene.playerBites`), reach level 2; then "Nice! ... Checkpoint Crab" for `DONE_SECONDS`. Wording follows the controls
(touch joystick + EAT, keyboard Space, controller A). Steps can complete together. While the coach talks, the bottom help line
stays hidden. After the steps, one-time tips show for `TIP_SECONDS` when they matter (stomach >= 90%, being hunted). Saved per
player: `settings.coachDone`, `settings.tipsSeen` (players with 3+ runs before the coach existed count as done); Options > Tips for
new players > Show again resets both. Bots (`?bot`) and Try in game (`?try`) never see it. E2E: `coach.mjs`; unit: `tests/coach.test.ts`.
CI runs the game at about 10 fps (software rendering), so e2e tests wait on progress (`waitFor`), never on fixed seconds of play.

## Playtest log (`src/ui/playLog.ts`, recorded in `menu.ts`)
Every run on the device goes into `ce.playlog` (last 60; private, never sent; carried in the backup file): player, hero, seconds,
start and end level, how it ended (`died` with cause and region, `home`, or `closed` = the page closed mid-run via `pagehide`),
kills, fish, coach finished. `ce:run` carries `seconds`, `startLevel` (`GameScene.runStartLevel`), `region`, `hero`.
Options > Playtest log shows `playReport` (runs, days, typical run length, runs under a minute, best level, runs reaching the first
crab, endings, deaths by cause and region, heroes, the last 30 runs) with Copy report / Save file / Clear. `summarize` and
`playReport` are pure (`tests/playlog.test.ts`). E2E: `playlog.mjs`.

## Performance meter (`src/ui/perfMeter.ts`)
Options > Performance meter (remembered, `ce.perf.show`) or `?perf=1` shows a corner panel, updated twice a second: fps, the
slowest 5% of frames as fps ("slowest"), the worst frame, creatures (all / awake / drawn), display objects, textures, renderer
size and pixel ratio, JS memory where the browser reports it. Always on and cheap: a session log (`ce.perf`, last 20; written when
the page hides or closes after 30+ s of play) with fps, slowest, hitch share, most creatures awake/drawn and a grade
(`smooth` >= 55 fps and slowest >= 40, `ok` >= 40/25, else `choppy`); Options shows the last one, and it travels in the
backup file. Stats helpers are pure (`summarizeFrames`, `grade`; `tests/perf.test.ts`). `window.cePerf` (seconds, log) is for
tests. Nov 25 baseline in CI (software rendering): the game's own update is ~3-5 ms per frame with ~200 creatures awake; the
rest is drawing, so measure on the real iPad before optimizing. E2E: `perf.mjs`.

## Offline, install and backup (`vite.config.ts` VitePWA, `src/offline.ts`, `src/save/backup.ts`)
The game needs no internet after the first visit. `vite-plugin-pwa` (generateSW) precaches the whole build: code, atlas,
music, the bundled fonts (`public/fonts`, Pixelify Sans and Work Sans under the OFL; no Google Fonts), Sprite Studio,
`skinmaker.js` and every starter design. `ignoreURLParametersMatching: [/.*/]` makes links with `?project=`, `?newskin=`,
`?try=` work offline; `navigateFallbackDenylist` keeps studio links from falling back to the game page. `registerType: 'prompt'`:
a new version waits for the home screen's "New version ready: tap to update" (`ce:update-ready` -> `#btnUpdate` ->
`applyUpdate`), so a run is never reloaded mid-swim; `ce:offline-ready` shows a badge. `startOffline()` also asks for
persistent storage. The manifest (fullscreen, any orientation) and icons (`tools/icons/make_icons.py`: Mike's croc on a sea
tile, a maskable one for Android) make it installable (iPad "Add to Home Screen", Android "Install app").
Never load anything from another site at runtime (the offline test checks it). Options > **Backup**: Save file downloads every
`ce.*` and `spritestudio*` key (saves keep their checksums; not the problem log) as `creature-evolution-backup-<date>.json`;
Load file checks it (`parseBackup`), asks, replaces those keys and reloads. E2E: `offline.mjs`; unit: `tests/backup.test.ts`.

## Screen fit on Android and notches (Nov 30, `src/ui/safeArea.ts`)
`#game` is `100dvh` tall (the part of the screen the browser is not covering; `100vh` fallback), the viewport meta has
`viewport-fit=cover`, and `main.ts` refits the game on `visualViewport` resize and rotation. `safeBottom()` reads
`env(safe-area-inset-bottom)` through a hidden probe (`.safe-probe`); `HudScene.layout` lifts the joystick, EAT, sprint, ability
buttons and the help line above it, so Android's bottom bar or gesture bar never covers them. Overlays pad by all four insets.
E2E: `touch_layout.mjs` (pads the probe to fake a bar).

## Players and save slots (`SaveManager`, home screen "Playing as" chip and Saved games)
Up to `MAX_PLAYERS` (4) players share a device (`ce.save.players`: list + active one). Each player has their own profile
(settings incl. picked hero, records, lifetime; player 1 keeps `ce.save.profile`, others `ce.save.profile.pN`) and, for
every hero, `SLOT_COUNT` (5) save slots with names (`profile.slots[hero] = { active, names }`). A run is saved under
`ce.save.run.p{player}.{hero}.{slot}` (with its own `.bak`). Picking a hero on the home screen switches to its slots and
CONTINUE (`pickHero`); Saved games shows "<player>'s <hero> games" with creature tabs. Who's playing? (the chip): add (copies
sound and controller settings), rename, delete (with its games; never the last player), switch (writes the active player and
reloads the page, since the menu holds the profile in closures). Saves from before players (3 slots shared by every hero,
`ce.save.checkpoint[.N]`) move once to player 1, each into the next free slot of the hero it was played with, keeping
custom names (`migrateToPlayers`, run by the first `loadPlayers`). Switch players and slots only from the home screen,
never mid-run. Text inputs stop Enter's default (it would also press the button that gets focus next).
E2E: `slots.mjs`; unit: `tests/save.test.ts`.

## Higher-level enemies
Species with `unlockLevel` only join the reef once the player reaches that level (`spawnAmbientFish`
skips them; `spawnUnlocked` adds them on level-up with a NEW banner and the species' `intro`).
Lionfish (6, `venom`: biting or swallowing it costs the player health), Moray Eel (14, `behavior.ambush`:
lurks, one lunge per hunt, short chase), Barracuda (22, pack hunter). `rankMul` lets a slim fish fight
above its size (AI rank and power = size x rankMul). Looks drawn by `tools/fish/draw_fish.py`.
More creatures (`tools/fish/draw_more.py`, which imports the helpers from `draw_fish.py`): Archerfish (swamp prey),
Polar Cod (ice prey), Bull Shark (16, swamp), Leopard Seal (31, ice, shallow), Anglerfish (21, the Deep, `ambush`,
`lure`: a glowing dot drawn by LightScene at that offset in body radii), Great White Shark (25, `ambush`, strikes
from below), Sperm Whale (30, framework `whale`, 192x72 canvas, `armor`, mostly calm, hunts tier 4). Drawings may be
up to 192 px wide (`validateProject`, studio size inputs). When several enemies unlock at once, each gets a banner.
Not fish (`tools/fish/draw_beasts.py`, looks `beast-*`): Box Jellyfish (8, `alpha` see-through, `venom`), Sea Snake (12),
Giant Octopus (21, Volcanic Rift, `ambush` + `camo`: while slower than `ai.camoStillSpeed` it fades to `ai.camoAlpha`
and `isHidden` hides it from fish farther than kelpSeeThroughDistance x its size; `Fish.camouflaged`), Giant Squid
(24, the Deep), Orca (33, Frozen Sea, pods via `schooling`, hunts tier 4). Soft-bodied animals leave a pale body, not a skeleton.

Twilight Trench (`tools/fish/draw_trench.py`, which imports `draw_fish` and `draw_beasts`): Lanternfish (40, prey schools,
more at night), Viperfish (41, `ambush`, `lure` on its dorsal ray, fangs), Vampire Squid (42, harmless, eats plankton,
`cloud`: when the bigger player comes within `trench.cloudRange` body sizes it puffs glowing slime, the player is blinded for
`cloud` seconds (`GameScene.blindT`, LightScene `glare`) and it flees; then `trench.cloudCooldown`; one cloud at a time),
Gulper Eel (44, `devourRatio` 1: swallows fish its own size). `glow` (a color) gives a body glow drawn by LightScene,
brighter in the dark. All four live only in the Trench. E2E: `tests/e2e/trench.mjs`; unit: `tests/trench.test.ts`.

Sargasso Drift (`tools/fish/draw_sargasso.py`, all unlock at 20 to 25 and live in the Sargasso): Flying Fish (prey schools
near the surface), Sargassum Fish (`camo` ambusher in the weed), Mahi-mahi (20, golden packs), Yellowfin Tuna (22, fastest
sprinters), Sailfish (25, sail and bill, `ambush`), Man o' War (drifts at the surface, `venom`, see-through) and the
**Green Sea Turtle** (`friendly`: the player can't eat or bite it and no fish hunts it; `armor`). A diet may name a species id
as well as tiers (`Brain.dietAllows`): the turtle's diet is `man_o_war`, so it eats them. E2E: `sargasso.mjs`.

Kelp Forest (`tools/fish/draw_kelp.py`, all live only in the Kelp Forest, Tide 6): Garibaldi (50, bright orange prey),
California Sheephead (51, eats tier 1 and `sea_urchin`, buck teeth), Purple Sea Urchin (50, creeps near the seabed at
`maxSpeed` 25, `venom`, `upright`), **Sea Otter** (52, `friendly` like the turtle, diet `sea_urchin`) and California Sea Lion
(55, fast agile pack hunter, `rankMul` 5). E2E: `kelp.mjs`; unit: `tests/kelp.test.ts`.

## The Fisher Ape (`src/scenes/FisherSystem.ts`, rules in `src/systems/fisher.ts`, `balance.json` "fisher")
Rhopers, Nov 27 (from his sheet `tools/fisher/fisher_ape_sheet.jpg`; `tools/fisher/convert_fisher.py` keeps idle x3, walk x3, cast,
hook, catch and celebration x2, wipes the drawn line and fish from HOOK, makes background-blue pockets see-through and runs
`build_fisher.mjs` with the skin engine: feet on the bottom line, face in column 21, framework `fisher_ape` 48x48, look
`beast-fisher_ape`, in `EXTRA_LOOKS` so Boot, the menu and the studio load it like a species look). Not a swimmer: a monkey in a
rowboat (`w_float_rowboat`, depth 9; he stands in it at `artScale` world px per art px). One at a time: after `firstAfter`, then every
`everyMin`-`everyMax` s, by day in the Coral Sea and Mangrove Swamp (`canVisit`; never in a boss cave), he rows in from off screen
(`arrive`), casts (`cast`, attack frame 0), the line goes in past the boat's end (`castX`) with a red-and-white bobber and a hook
(Graphics, any depth) and drops (`drop`) to a small fish's depth or `hookDepthMin`-`Max` of the water, waits, reels (`reel`, attack
frame 1). Fish up to `catchMaxSize` touching the hook are reeled up and caught (`respawnAmbient`, `catch` = celebrate frames). The hero
touching it is HOOKED: `hookDamage` (`hookDamageFraction`, never the last bit of health); stages in `pullStages` are pulled toward
the hook at `pullSpeed` until EAT is held (bites the line) or `breakSprintSeconds` of sprinting ("Free!"); reaching the surface
gives another small hit and drops them back; an adult just gets stung ("Snap!"). `rehookSeconds` of safety after. Ramming the boat
from below (swimming up fast within 0.35 s, `boatHitSpeedRatio` x cruise) or leaping into it counts a hit ("Bonk!");
`boatHitsToScare` hits scare him off ("Scared off!", `scareXpShare` of a level in XP). He leaves (`leave`) after `catches` catches or
`stay` seconds, or is gone at once if the player gets far away or enters a cave. First visit per run: a NEW banner. Tests:
`fisher.spawnNow(side)`. E2E: `fisher.mjs`; unit: `tests/fisher.test.ts`.

## Bosses (`src/scenes/BossSystem.ts`, rules in `src/systems/bosses.ts`, art in `src/systems/arenaArt.ts`, `balance.json` "bosses")
Each boss has its own **arena, a separate screen** (Rhopers, Nov 25, end to end): (1) a SMALL cave entrance sits on the
seabed in the open world, in the background (`makeCaveEntrance`, depth -11: in front of coral, behind every fish; a small
"CORAL CAVE" label). The Electric Eel's is at `entranceX` 2400 on a Coral Sea seamount top a juvenile reaches. (2) Swimming onto
it (`entranceSpot`, within `arena.enterRadius`) ALWAYS asks: `askCave` -> `ce:cave` (mode `enter`) -> the menu pauses and asks
"Enter the cave" / "Not now" (`answerCave`); before `level` a popup turns you back; after an answer or coming out it asks again
only once you were `askAgainRadius` away. (3) Enter: you appear in the arena, a closed cave BELOW the world (`arenaLayout`: `outer`
= the whole picture, `inner` = open water, `exit`, `air` pocket, `start`, `boss`; at world height + `gapBelowWorld`, under the
entrance's x; drawn by `makeArena`: rock walls, stalactites, sandy floor with coral, an air pocket in the ceiling, the EXIT
tunnel lit from outside, an "EXIT" label). The camera is bounded to `outer` (only the arena shows); physics bounds reach down to
it; `collideArena` keeps the player and the boss in `inner` (no seabed down there; brains of bosses skip terrain steering);
`updateAreas` skips depth rules; it is dim (`caveDark`). (4) Swimming into the EXIT tunnel asks "Leave the cave?" (mode
`leave`): Leave = back above the entrance (`leaveArena`, the boss heals `regenPerSecond`), Stay = nudged out of the tunnel, asked
again only after swimming back in. (5) Losing inside never ends the run (`playerDied` -> `arenaLoss`): you wake at the entrance with
`lossHpFraction` health, `lossInvulnSeconds` safe, the boss back to full (`healFull`). A checkpoint written inside saves you at the
entrance. `init()` resets the arena state; bot and test swims are never asked in. (The earlier versions, an open-world cave in the
swamp and then a cave chamber in the Coral Sea, are gone.)
The fight: the boss spawns when you come in (BossSystem only for `host.arena()`), a guardian (`Creature.boss`) with a `BossBrain`
whose `mode` BossSystem drives: hunt -> charge (crackles for `shock.telegraph` s, a growing warning ring) -> shock ring; hunt ->
rise (to the air pocket) -> gulp (`breath.gulp` s, your bites x `breath.damageMul`, the boss bar turns yellow); below
`leap.belowHealth` shocks come faster and it leap-shocks the air pocket while gulping. Health = `hitsToDefeat` of your bites; its
bite and shocks take shares of your health (`hurtPlayerBy`, capped by maxHitFraction). Beaten: XP (`rewardLevels`), full health,
a free perk pick (`rewardPerks`; `bossPerks(bossesBeaten)` is added to `perksOwed`; the choice opens `bosses.perkDelaySeconds`
after the banner), the trophy (Insulated: shocks x `trophyShockMul`, `shockMul`), banner, saved (`Checkpoint.bossesBeaten`, kept
by SWIM AGAIN via `nextBossesBeaten`); it never comes back in that run (the arena stays open and quiet). HUD:
`HudScene.bossBar`. Music: Crab Showdown nearby. Saves keep `worldW` and `bossesBeaten`. E2E: `boss.mjs`; unit:
`tests/bosses.test.ts`.

## Region fish (`balance.json` "biomes", `pickHomeX` in `src/systems/regions.ts`)
Each species has a weight per region (0 = never there; missing = 1, read with `biomeWeight`). `spawnAmbientFish`
shares a species' fish out by weight x region width; each Creature gets `homeX(near?)`: Brains use it for wander
targets (stay within `roam` px while the region suits them and the spot does not cross into a region they like less,
otherwise head for a liked region) and `respawnAmbient` uses it too. Hunting and fleeing can still carry a fish
across a border; wandering brings it home. The weights are editable per enemy in Options > Enemy settings
("In Coral Sea", ...). E2E: `tests/e2e/creatures.mjs`; unit: `tests/creatures.test.ts`.

## Enemy spawn factors (`src/systems/spawnFactors.ts`, `balance.json` "spawnDefaults" + "spawnFactors")
Per enemy, over the defaults: WHEN lastLevel, activity per period (dawn/day/dusk/night share out), waveEvery/waveStay,
respawnDelay; WHERE region weights ("biomes"), depth (species spawn), nearPlayer, roam; HOW MANY count (population),
perTide, groupMin/groupMax, maxHunters; VARIETY levelMin/levelMax, eliteChance/eliteLevels. GameScene: `spawnSpecies`
spawns in groups with rolled levels (`rollLevel`, elites get a golden tint, `Fish.setElite`); each fish has a `slot`
(0..1) and `updateSpawnFactors` (once a second of game time) marks `away` the ones above the species' `outShare`
(away fish sleep like far ones and come back off screen via `placeAmbient`), and tops up counts on a new Tide;
`respawnAmbient` applies nearPlayer, levels and `respawnT`; the creature loop caps hunters per species (`maxHunters`,
`brain.forget`). Brains, player eating and rams ignore sleeping fish. All factors are sliders in Options > Enemy settings,
in sections (`EnemyField.group`, `ENEMY_GROUPS`). E2E tests pick fish with `!c.away`. E2E: `spawn_factors.mjs`.

## Crowd control (`src/systems/crowd.ts`, `balance.json` "crowd")
Keeps the sea lively but never packed. (1) Region density cap: `regionMaxDensity` fish per 1000 px; species counts x
`populationScale` are spread by region weight x width, and a region above the cap thins every species there alike
(`GameScene.crowdFactors`, set in `spawnAmbientFish`; `targetCount` x `keptShare`, `homeX` weights x the factor). Before
this, single-region species (archerfish, polar cod, lanternfish) were 2 to 3x denser than the original reef because the
world grew more than their region. (2) Tide growth capped at `maxTideMul` x the base count. (3) Outgrown fish: once the
player's rank is `outgrownRankRatio` x a fish's, only `outgrownShare` of them stay out (`outgrownMul` in
`updateSpawnFactors`). (4) Screen budget: at most `nearMax` awake fish within `nearRadius` of the player; extra ones off
screen nap (`Creature.crowded`, asleep like far fish), farthest first, and wake off screen below `nearWake`
(`updateScreenBudget`, `trimCrowd`; never hides a fish in view). (5) `maxHuntersTotal` fish of all kinds hunt the player
at once. E2E: `crowd.mjs`; unit: `tests/crowd.test.ts`.

## Rams and bumps (`GameScene.updateRams`, rock collider)
A ram counts only the speed aimed into the target (`Fish.lastVx/lastVy` along the line to it), never a graze.
Ramming a fish stuns it and knocks it aside; it halves your speed only if it is clearly stronger
(`combat.ramSlowRankRatio`, 1.25x your rank). A rock stuns you only on a head-on hit. (Before Nov 23, brushing past
a same-size tang at normal speed halved your speed: the "small breaks" in swimming.)

## The bite timeline (`GameScene.startBite` / `updatePendingBites` / `snapBite`, `balance.json` combat `bite`)
Rhopers, Nov 27 (replaced the Nov 26 one-second delay). Every bite is wind-up (jaws opening) -> the hit (jaws snap shut) ->
recovery, like startup / active / recovery in fighting games; one entry per biter in `pendingBites` (`PendingBite`).
- **Player:** pressing EAT (Space, A, right mouse) opens the jaws (`windup`); holding keeps them open (`hold` phase,
  `Fish.jawSpeed` = `holdSpeedMul`, swallowable fish that swim in are still swallowed) up to `holdMaxSeconds`; letting go snaps
  them shut (a quick tap snaps right after the wind-up). The hit picks the nearest creature in reach that is too big to swallow
  (`playerBiteTargetNow`); held past the wind-up adds up to `chargeDamageBonus` (full at `chargeSeconds`, shown as `-N!`). A press
  with a swallowable fish in reach swallows instead. No creature in reach: a chunk of meat too big to swallow is bitten into 2 to
  `meatBreakMaxPieces` smaller pieces (`breakMeatAtMouth`, each `meatBreakPieceMul` x devour size, always under 70% of the chunk),
  so any carcass can be eaten bit by bit; otherwise a whoosh.
- **Creatures:** `startBite` winds up `aiWindup` + `aiWindupPerTier` per size tier (max `aiWindupMax`), a readable telegraph; the
  bite lands only if the target is still within `landReachMul` x the reach ("Dodged!" otherwise).
- **The hit** (`bite(.., started, big)`): damage, hurt frame and red flash, chunks, sound, popup, and **hit-stop**: the biter and
  the target freeze for `hitstop` (`hitstopBig` for a full charge or a kill; `Fish.freeze`, which keeps the velocity, knockback
  included, and pauses the timeline). Only those two freeze, never the game. Getting bitten or stunned before your bite lands
  cancels it (`cancelJaw`). Dash bites and the grab abilities hit at once; `bite()` itself stays instant (tests call it).
- **Look** (`Fish.openJaw/holdJaw/snapJaw`, `jawFrame`): the wind-up plays the bite frames up to the widest-open one, holding
  shows it, the snap plays the frames after it (none: the closed swim frame). Sprite Studio's bite pose has a **Jaws open on this
  frame** button (`open` on the attack pose, kept by serialize; `poseMap().biteOpen`); default the last bite frame.
- The coach says "hold EAT to open wide, let go to bite". E2E: `bite_timeline.mjs`; unit: `skins.test.ts` (the marker).

## Player damage rules (`GameScene.attackPlayer`)
AI never swallows the player. Predators that could swallow you "chomp" (x1.5 damage);
every hit is capped at `playerDefense.maxHitFraction` of max HP, then knockback +
invulnerability. Armor per species (`armor` in species.json).

## Rules
- **Art comes from the single atlas** (`ATLAS` in `src/assets.ts`):
  `scene.add.image(x, y, ATLAS, 'frame_name')`. Do not load loose PNGs at runtime.
  To add art: drop the PNG in `art/...`, run `npm run atlas`.
- **Pixel art direction** (plan in the Game Design Plan doc): every sprite uses the Endesga 32 palette
  (`public/studio/palette-endesga32.json`) plus at most 3 signature colors per creature; textures hold
  1 pixel per art pixel and use smooth pixel art (`texture.setSmoothPixelArt(true)`); small effects
  (bubbles, food) come from `src/systems/pixelTextures.ts`. The world (water bands, rocks, kelp,
  light rays, far silhouettes; ground, islands and coral in `terrainArt.ts`) is generated in `src/systems/worldTextures.ts` and drawn at
  `WORLD_PX` = 4 world px per art px; rock collision circles and kelp zones keep their old sizes. Camera zoom changes only per stage.
  Reef fish looks are Sprite Studio starter designs (`public/studio/seeds/fish-*.json`, drawn by
  `tools/fish/draw_fish.py`), linked by `look` in species.json, built once per scene.
  Target pixel density: about 3.5 world pixels per art pixel (size / bodyRadius).
  Play screen is minimal (Rhopers): compact bars with 8x8 pixel icons (`hudIcon`, `BAR_X/BAR_W`), an LV badge,
  perk icons; the help line fades after `HINT_SECONDS`; full numbers are in the pause menu (`detailsHtml`).
  Interface: labels, numbers and banners use the pixel font Pixelify Sans (`--font-display`, HUD `FONT`);
  longer help text stays in the plain body font. Perk icons are 16x16 pixel grids in `src/ui/perkIcons.ts`
  (no emoji). The home logo animates the picked hero's adult design.
- **No Phaser ParticleEmitter for now**; use the pooled `Bubbles` helper or
  similar plain-image pools.
- Use Arcade Physics with **circle bodies only** (fish rotate; circles do not care).
- Keep it touch-first: every action needs a touch path (button or gesture).
- Controllers: `src/input/gamepad.ts` (`pads`, browser Gamepad API, standard layout, every pad counts,
  one poll per frame shared by game, HUD and menus). In game: stick/D-pad swim, A eat, B/LT/RT sprint,
  X/Y/RB ability, Start pause. Menus: D-pad moves focus (`.pad-focus`), A presses, B goes back (never skips
  a perk choice). Death screen: A swim again, B home. New actions need a controller button too.
  Button mapping: in-game actions (`PadAction`: eat, sprint, ability, pause) go through `pads.map`
  (`pads.act` / `pads.actJust`), set in Options > Controller buttons (Change / Add / Default buttons; the next
  pressed button is captured while the menu's own pad handling pauses) and saved as `settings.padMap`
  (null = defaults, checked by `sanitizePadMap`; a button does one action; no action is left without one).
  Button names follow the controller family (`padStyle`: Xbox, PlayStation, Switch). Menus stay on D-pad, A, B.
- Phaser 4 API reference for agents: `node_modules/phaser/skills/*/SKILL.md`.
  Read the relevant skill before using an unfamiliar API.
- Only CC0 assets (or clearly licensed for commercial use). Log every asset in
  `CREDITS.md`. Never use names, art or species designs from Feed and Grow: Fish.
- Deliver changes as pull requests, not direct pushes to `main`.

## Roadmap (one-week sprints)
- [x] Sprint 0: setup, atlas, data files
- [x] Sprint 1: swim feel, world, kelp, rocks, camera zoom, touch controls
- [x] Sprint 2: plankton (auto-eat on mouth contact), swallow smaller fish (Space/E/right-click/EAT), XP, level-ups, mouth ring, HUD growth bar
- [x] Sprint 3: AI brains (wander+schooling, flee, hunt with stalking vs player, forage plankton, rest, hunger/desperation), kelp hides fish, player can be eaten (death screen, restart), Easy/Normal/Hard
- [x] Sprint 4: bite (anything too big to swallow) with meat chunks, kills + skeletons, ram stun, rock impact stun, critical wounds, wounded state + distress, HP regen, AI biting/retaliation, death by bite, Dash (E/Q/DASH)
- [x] Sprint 5: stomach (1/3 XP now, 2/3 banked; 95% full; rest above 75% to digest; metabolism; starvation), procedural SFX, CC0 music, heartbeat when hunted, start screen, sound toggle
- [x] Since then (Nov 21 to Dec 2): Tides, gates, 7 regions, ~40 creatures, 7 heroes (2 amphibious or land), 3 boss arenas,
  Trench Mountain, players and saves, Sprite Studio skins, offline play, tutorial tips, playtest and problem logs on the device
- [ ] **Beta for family and friends (development part, reviewed Dec 4; replaces the Nov 25 "MVP finish line").** Content is
  frozen: no new heroes, regions or bosses until the beta ships (exception, Dec 28: Rhopers asked for the Great Hammerhead). One small PR per step:
  1. Freeze and clean up (this roadmap; the perk safety net deployed; the gates test charges like a player)
  2. Speed check on the iPad and a cheap Android phone (`?perf=1`); an automatic low-detail mode if it stutters
  3. First visit on a phone: load time, the tutorial for a brand-new player (land heroes too), a "turn your phone" hint
     Done (Dec 11, v0.93.0, needs a real phone to confirm): the music file (0.5 MB) loads after the home screen, so the
     first load drops from about 1.3 MB to about 0.75 MB (gzip); land heroes skip the plankton step and learn to eat a
     small animal; a one-time air tip on a land hero's first swim; the help line wraps on narrow screens; "turn your
     phone" shows only when held upright with One-hand controls Off (Auto plays upright). E2E: `first_visit.mjs`.
  4. Beta cleanup: "Testing and admin" only with `?dev`; "Beta" and the version on the title screen
  5. Saves survive updates: a save file from today kept as a test fixture that every future version must load
  6. Long-run stability: the bot plays every hero in every region; zero page errors
  7. Balance pass: first three regions, hero fairness, the three bosses (numbers only)
     Done in part (Dec 5, v0.92.0), by stat math (power = health / (1 - armor) x bite; the bot ran too slowly here to
     measure fights). Croc (starter) bite 8 -> 8.5 (Spino beat it on every stat); Mosa health 50 -> 52 and Shark
     46 -> 48 (weakest two); Elder Croc health 58 -> 54 (was about 33% above the middle); Spino 54 -> 52. Spread now
     about 460 to 655 (was 445 to 705); faster heroes stay a bit lower. Old Orca's crash dive every 8 -> 10 s and
     0.14 -> 0.12 of health (it hit about 2.4x harder per second than the Electric Eel). First three regions: no
     change until phone play-testers report (step 3).
  8. Optional: Android APK (the web link already works offline)
- Later (not development): art origins check, the name, a feedback form, a note for testers, itch.io page, link preview.
