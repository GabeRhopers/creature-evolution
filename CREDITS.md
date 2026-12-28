# Credits

| Asset | Author | License | Source | Used for |
|---|---|---|---|---|
| Fish Pack 2.0 | Kenney (www.kenney.nl) | CC0 | https://opengameart.org/content/fish-pack-0 | Fish, kelp, rocks, sand, bubbles |
| Aquaria (music) | cynicmusic (http://cynicmusic.com) | CC0 | https://opengameart.org/content/aquaria | Background music loop (converted to 96 kbps MP3) |
| Player crocodile | Original pixel-art design by the developer's son; cleaned up and animated (swim, bite, rest frames) | Family original | `scripts/croc-frames.py` | Player character |
| Mosa | Original pixel-art design and five swim poses by the developer's son; sampled cell by cell, hatchling and bite frames derived from it | Family original | `tools/mosa/` (drawings: `reference-*.jpg`) | Second playable hero |
| White Shark | Original pixel-art design in the style of the developer's son's Croc and Mosa, generated in code | Original | `tools/heroes/draw_shark.py` | Third playable hero |
| Elder Shark, was Fang (pixel great white) | Pixel-art sheet with idle, swim, attack and hurt poses, supplied by the developer; sampled to art pixels and turned to face right | Supplied by the developer | `tools/fang/` (sheet: `fang_sheet.jpg`) | Fourth playable hero |
| Elder Shark swim | Pixel-art sheet with an idle and a swim pose (tail curving down), supplied by the developer; text labels ignored, matched to the existing drawing | Supplied by the developer | `tools/fang/elder_shark_swim_sheet.jpg`, `update_swim.py` | New swim animation |
| Elder Croc | Pixel-art sheet with idle, walk, bite and hurt poses, supplied by the developer; sampled to art pixels and turned to face right (stray bits of the sheet left out) | Supplied by the developer | `tools/elder/` (sheet: `elder_sheet.jpg`) | Fifth playable hero |
| Spino | Three pixel-art sheets of a brown spinosaurus, one per stage (hatchling in its egg, juvenile, adult with a pale belly and pale markings; idle, swim, swim attack and hurt, facing left), designed by the developer's son and supplied by the developer; converted with the Sprite Studio skin engine and turned to face right. The first, blue Spino sheet (`spino_sheet.jpg`) is kept for history | Supplied by the developer | `tools/spino/` (sheets: `spino_hatchling_sheet.jpg`, `spino_juvenile_sheet.jpg`, `spino_adult_sheet.jpg`) | Sixth playable hero |
| Drifter Raptor | Three pixel-art sheets of a red feathered raptor with teal feathers and a grey beak (IDLE, WALK and BITE, four frames each, facing left), designed by the developer's son and supplied by the developer; converted with the Sprite Studio skin engine and turned to face right; the hatchling inside its egg is made by `tools/heroes/egg_hatchling.py` | Supplied by the developer | `tools/raptor/` (`raptor_idle_sheet.jpg`, `raptor_walk_sheet.jpg`, `raptor_bite_sheet.jpg`) | Seventh playable hero, the first land hero |
| Great Hammerhead | Ten pixel-art strips of a great hammerhead shark, five frames each (inside its egg: hatching, hurt, bite, looking around, idle; free: electric attack, hurt, bite, swim, idle), facing left on a white background, supplied by the developer; cut into frames, background, drop shadows and frame numbers removed, sampled to art pixels and turned to face right | Supplied by the developer | `tools/hammerhead/` (strips `01_hatch.png` to `10_idle.png`, `convert_hammerhead.py`) | Eighth playable hero |
| Fisher Ape | Pixel-art sheet of a monkey with a fishing rod (idle, walk, cast, hook, catch, celebration), supplied by the developer; converted with the Sprite Studio skin engine (labels, ponds and the drawn line removed) | Supplied by the developer | `tools/fisher/` (sheet: `fisher_ape_sheet.jpg`) | Enemy: fishes from a rowboat |
| Pixelify Sans, Work Sans | Fonts bundled in `public/fonts` (were loaded from Google Fonts) | SIL Open Font License 1.1 (license texts next to the files) | `@fontsource/pixelify-sans`, `@fontsource/work-sans` 5.3.0 | Interface text, offline |
| Checkpoint Crab | Original pixel-art starter design in the style of the heroes, generated in code (Mike can redraw it in Sprite Studio) | Original | `tools/heroes/draw_crab.py` | Checkpoint mini-boss |
| Lionfish, Moray Eel, Barracuda | Original pixel-art designs generated in code, like the other reef fish | Original | `tools/fish/draw_fish.py` | Higher-level enemies |
| Archerfish, Polar Cod, Bull Shark, Leopard Seal, Anglerfish, Great White Shark, Sperm Whale | Original pixel-art designs generated in code | Original | `tools/fish/draw_more.py` | Region creatures and new hunters |
| Box Jellyfish, Sea Snake, Giant Octopus, Giant Squid, Orca | Original pixel-art designs generated in code | Original | `tools/fish/draw_beasts.py` | Enemies that are not fish |
| Lanternfish, Viperfish, Gulper Eel, Vampire Squid | Original pixel-art designs generated in code | Original | `tools/fish/draw_trench.py` | Twilight Trench creatures |
| Electric Eel (boss) | Original pixel-art design generated in code | Original | `tools/fish/draw_boss.py` | First boss, Spring Cave |
| Flying Fish, Sargassum Fish, Mahi-mahi, Yellowfin Tuna, Sailfish, Green Sea Turtle, Man o' War | Original pixel-art designs generated in code | Original | `tools/fish/draw_sargasso.py` | Sargasso Drift creatures |
| Garibaldi, California Sheephead, Purple Sea Urchin, Sea Otter, California Sea Lion | Original pixel-art designs generated in code | Original | `tools/fish/draw_kelp.py` | Kelp Forest creatures |
| Volcanic Rift (black sand, volcano islands, lava cracks, tube worms) | Original pixel art generated in code | Original | `src/systems/terrainArt.ts` | Fourth region |
| Sound effects | generated in code (`src/audio/Sfx.ts`) | n/a | | All SFX |

CC0 means no attribution is required; we credit anyway. Before adding any asset,
read the license file inside its download and add a row here.

## Palette
- **Endesga 32** by ENDESGA (https://lospec.com/palette-list/endesga-32): the shared color palette for all pixel art in the game and Sprite Studio.

## Land critters
- Chicken, lizard, beach crab, penguin and the air bubble: original pixel art drawn in code for this game (`src/systems/landCritterArt.ts`, Nov 30).

## Elder Croc (new look, Dec 1)
- Swim and walk sheets supplied by Rhopers (`tools/elder/elder_swim_sheet.jpg`, `elder_walk_sheet.jpg`), converted to pixel art for the game.

## Bosses, island edges and depth layers (Dec 1)
- The Kraken and Old Orca reuse the game's own giant octopus and orca art. Irregular island edges, the back spires and the front thorns are original procedural pixel art (inspired by the layered mood of Hollow Knight; nothing copied).
