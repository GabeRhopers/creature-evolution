// The Elder Croc, new look (Dec 1): two sheets from Rhopers, each one row of 4 frames on white, facing left:
// elder_swim_sheet.jpg (swimming with bubbles: glide, jaws wide open, tail up with a splash, glide) and elder_walk_sheet.jpg
// (4 walking frames). Built with the Sprite Studio skin engine like the raptor: bubbles and splashes cleared, closed-in white
// pockets cleared, frames found and turned right, colors mapped to Endesga 32 plus three signature greens measured on the
// sheets, placed on the `elder_croc` framework (100x56) with the snout fixed.
// Poses: move = swim 1, 3, 4 (its swim), walk = WALK 1-4 (on land, `SkinFrames.walk`), attack = swim 1 + swim 2 with "jaws
// open" on swim 2, damage = walk 2, celebrate = swim 2 + walk 4, idle and rest = walk 4. Same drawing for all three stages
// (the hatchling is made by tools/heroes/egg_hatchling.py elder_croc).
// Run through convert_elder2.py, which decodes the JPEGs:   python3 tools/elder/convert_elder2.py
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as SM from '../../public/studio/skinmaker.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SEEDS = path.join(HERE, '../../public/studio/seeds');
const hero = { w: 100, h: 56, framework: 'elder_croc', bodyRadius: 14, pixelScale: 2, mouthRadius: 0.7 };
const STAMP = '2026-11-21T12:00:00.000Z';
const VERSION = 4; // the old Elder Croc shipped as 3
const SIGNATURE = (process.env.SIGNATURE ?? '#668c78,#516e5c,#436658').split(',');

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
const all = ['swim', 'walk'].map(frames);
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
const [swim, walk] = grids;
const p = SM.assemble(
  [
    { grid: swim[0], pose: 'move' },
    { grid: swim[2], pose: 'move' },
    { grid: swim[3], pose: 'move' },
    { grid: swim[0], pose: 'attack' },
    { grid: swim[1], pose: 'attack' },
    { grid: walk[1], pose: 'damage' },
    ...walk.map((grid) => ({ grid, pose: 'celebrate' })),
  ],
  palette,
  hero,
);
const pose = (n) => p.poses.find((x) => x.name === n);
const walkFrames = pose('celebrate').frames;
p.poses.push({ name: 'walk', fps: 7, frames: walkFrames.slice() });
pose('idle').frames = [walkFrames[3]];
pose('rest').frames = [walkFrames[3]];
pose('celebrate').frames = [pose('attack').frames[1], walkFrames[3]];
pose('attack').open = 1;
pose('celebrate').fps = 4;
pose('idle').fps = 2;
pose('move').fps = 6;
const titles = { juvenile: 'Elder Croc 2: Juvenile', adult: 'Elder Croc 3: Adult' };
for (const stage of ['juvenile', 'adult']) {
  const out = { name: titles[stage], ...p, bodyRadius: 14, updatedAt: STAMP, seedVersion: VERSION };
  fs.writeFileSync(path.join(SEEDS, `elder_croc-${stage}.json`), JSON.stringify(out));
  fs.writeFileSync(path.join(HERE, `elder_croc-${stage}.json`), JSON.stringify(out));
}
console.log('palette', p.palette.slice(-3).join(' '), 'mouth', p.mouth.join(','), 'poses', p.poses.map((x) => `${x.name}:${x.frames.length}`).join(' '));
