// The Drifter Raptor, the seventh hero and the first land hero (Mike's design, Nov 30): three sheets from Rhopers, each a 2x2
// grid of labeled frames on white, facing left: raptor_idle_sheet.jpg (IDLE 1-4), raptor_walk_sheet.jpg (WALK 1-4) and
// raptor_bite_sheet.jpg (BITE 1 roar with the jaws wide, BITE 2 lunge with a claw swipe, BITE 3 the snap with impact sparks,
// BITE 4 recovery). Built with the Sprite Studio skin engine (public/studio/skinmaker.js) like Spino: find the frames
// (labels skipped), turn them to face right, map the colors (Endesga 32 plus three signature colors: Mike's red, dark red and
// teal feathers, measured on the sheets) and place them on the `raptor` framework (112x64) with the snout fixed.
// Poses: idle = IDLE, move = WALK (also its swim), attack = BITE 1-4 with "jaws open" on BITE 2 (the snap comes right after),
// damage = BITE 4, celebrate = BITE 1 + IDLE 1. The same drawing for all three stages (the hatchling is made by
// tools/heroes/egg_hatchling.py, inside its egg like every hero).
// Run through convert_raptor.py, which decodes the JPEGs:   python3 convert_raptor.py
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as SM from '../../public/studio/skinmaker.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SEEDS = path.join(HERE, '../../public/studio/seeds');
const hero = { w: 112, h: 64, framework: 'raptor', bodyRadius: 14, pixelScale: 2, mouthRadius: 0.7 };
const STAMP = '2026-11-21T12:00:00.000Z';
const VERSION = 3; // starters need 3 or more (framework.test)
const SIGNATURE = (process.env.SIGNATURE ?? '#933d3d,#5b2328,#357167').split(',');

/** Near-white pockets closed in by legs or feathers (not connected to the edge) become transparent. */
function clearPockets(img, minArea = 60) {
  const { w, h, data } = img;
  const white = (i) => data[i * 4] > 236 && data[i * 4 + 1] > 236 && data[i * 4 + 2] > 236;
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || !white(i)) continue;
    const region = [];
    stack.push(i); seen[i] = 1;
    let edge = false;
    while (stack.length) {
      const j = stack.pop(); region.push(j);
      const x = j % w, y = (j / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      for (const k of [j - 1, j + 1, j - w, j + w]) if (k >= 0 && k < w * h && !seen[k] && Math.abs((k % w) - x) <= 1 && white(k)) { seen[k] = 1; stack.push(k); }
    }
    if (!edge && region.length >= minArea) for (const j of region) data[j * 4 + 3] = 0;
  }
}

/** Pale blue-white effect strokes (swooshes, sparks) are not part of the animal: make them background. */
function clearEffects(img) {
  const { data } = img;
  for (let k = 0; k < data.length; k += 4) {
    const [r, g, b] = [data[k], data[k + 1], data[k + 2]];
    if (b > 175 && b >= r + 8 && g > 150 && r > 120) { data[k] = data[k + 1] = data[k + 2] = 255; }
  }
}

const load = (name, raw, w, h) => ({ name, img: { w: +w, h: +h, data: new Uint8ClampedArray(fs.readFileSync(raw)) } });
const args = process.argv.slice(2);
const sheets = {};
for (let k = 0; k < args.length; k += 4) { const s = load(...args.slice(k, k + 4)); sheets[s.name] = s.img; }

/** The 4 frames of a sheet, in reading order (rows, then left to right). */
function frames(name) {
  const img = sheets[name];
  clearEffects(img);
  clearPockets(img);
  const found = SM.findSprites(img);
  const big = found.sprites.filter((s) => s.w > img.w * 0.2);
  if (big.length !== 4) throw new Error(`${name}: expected 4 frames, found ${big.length} (of ${found.sprites.length})`);
  const rowOf = (s) => (s.y + s.h / 2 < img.h / 2 ? 0 : 1);
  big.sort((a, b) => rowOf(a) - rowOf(b) || a.x - b.x);
  return { img, labels: found.labels, sprites: big };
}
const all = ['idle', 'walk', 'bite'].map(frames);
// One scale for every frame (so the body keeps its size), fitted to the biggest.
const scale = SM.fitScale(all.flatMap((f) => f.sprites), hero.w, hero.h, 1);
const palette = SM.ENDESGA32.concat(SIGNATURE);
const grids = all.map((f) => f.sprites.map((s) => SM.flipGrid(SM.mapColors(SM.sampleSprite(f.img, f.labels, s, scale), palette))));
// White fringe from the JPEG's white background along the outline: white pixels touching the outside become transparent
// (white inside the body, the teeth and the eye shine, stays).
const WHITE = palette.findIndex((c) => c.toLowerCase() === '#ffffff');
function clearFringe(g) {
  for (let pass = 0; pass < 2; pass++) {
    const out = [];
    for (let y = 0; y < g.length; y++)
      for (let x = 0; x < g[y].length; x++) {
        if (g[y][x] !== WHITE) continue;
        const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (g[y + dy]?.[x + dx] ?? -1) < 0);
        if (open) out.push([x, y]);
      }
    for (const [x, y] of out) g[y][x] = -1;
  }
  return g;
}
for (const set of grids) set.forEach(clearFringe);
const [idle, walk, bite] = grids;
const p = SM.assemble(
  [
    // The engine keeps at most 5 frames a pose and has no idle of its own: idle goes in as `celebrate`, moved below.
    ...walk.map((grid) => ({ grid, pose: 'move' })),
    ...bite.map((grid) => ({ grid, pose: 'attack' })),
    { grid: bite[3], pose: 'damage' },
    ...idle.map((grid) => ({ grid, pose: 'celebrate' })),
  ],
  palette,
  hero,
);
const pose = (n) => p.poses.find((x) => x.name === n);
const idleFrames = pose('celebrate').frames;
pose('idle').frames = idleFrames.slice();
pose('rest').frames = idleFrames.slice(0, 1);
// The roar (level up): the wide-open BITE 1, then standing.
pose('celebrate').frames = [pose('attack').frames[0], idleFrames[0]];
pose('attack').open = 1;
pose('celebrate').fps = 4;
pose('idle').fps = 4;
pose('move').fps = 8;
const titles = { juvenile: 'Drifter Raptor 2: Juvenile', adult: 'Drifter Raptor 3: Adult' };
for (const stage of ['juvenile', 'adult']) {
  const out = { name: titles[stage], ...p, bodyRadius: 14, updatedAt: STAMP, seedVersion: VERSION };
  fs.writeFileSync(path.join(SEEDS, `raptor-${stage}.json`), JSON.stringify(out));
  fs.writeFileSync(path.join(HERE, `raptor-${stage}.json`), JSON.stringify(out));
}
console.log('palette', p.palette.slice(-3).join(' '), 'mouth', p.mouth.join(','), 'poses', p.poses.map((x) => `${x.name}:${x.frames.length}`).join(' '));
