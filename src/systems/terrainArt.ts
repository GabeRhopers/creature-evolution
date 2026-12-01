// Pixel art for the terrain: the ground (sand dunes, rocky ridges, seamounts), islands built
// from blocks (palms, mangrove bushes and roots, icebergs, volcanoes, cave rock), and coral garden pieces. Same rules as worldTextures:
// 1 texture pixel per art pixel, Endesga 32 colors, seeded so it is the same every run.
import type Phaser from 'phaser';
import { add, bayer, C, canvas, hash01, px, rng } from './worldTextures';
import type { Terrain } from './terrain';
import type { RegionId, Regions } from './regions';
import { TILE, type IslandStyle, type TileIsland } from './tileIslands';

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Ground colors per region: sand (top, body, speckle), rock (outline, top, body, deep), and moss on tops. */
const GROUND: Record<RegionId, { sand: string; sandDark: string; speck: string; speck2: string; outline: string; rockTop: string; rock: string; rockDeep: string; moss: string[] }> = {
  coral: { sand: C.sand, sandDark: C.sandDark, speck: C.clay, speck2: C.brown, outline: C.navy, rockTop: C.stone, rock: C.grey, rockDeep: C.slate, moss: [C.leaf, C.pinkLight] },
  swamp: { sand: C.clay, sandDark: C.brown, speck: C.bark, speck2: C.leafDark, outline: C.ink, rockTop: C.leaf, rock: C.bark, rockDeep: C.ink, moss: [C.leafDark, C.leaf] },
  volcano: { sand: C.slate, sandDark: C.navy, speck: C.grey, speck2: C.orange, outline: C.ink, rockTop: C.grey, rock: C.slate, rockDeep: C.navy, moss: [C.orange, C.gold] },
  sargasso: { sand: C.sand, sandDark: C.sandDark, speck: C.bone, speck2: C.gold, outline: C.navy, rockTop: C.stone, rock: C.grey, rockDeep: C.slate, moss: [C.gold, C.coral] },
  trench: { sand: C.slate, sandDark: C.navy, speck: C.grey, speck2: C.cyan, outline: C.ink, rockTop: C.grey, rock: C.navy, rockDeep: C.ink, moss: [C.cyan, C.plum] },
  kelp: { sand: C.sandDark, sandDark: C.clay, speck: C.brown, speck2: C.plum, outline: C.ink, rockTop: C.stone, rock: C.grey, rockDeep: C.slate, moss: [C.pink, C.leaf] },
  ice: { sand: C.white, sandDark: C.mist, speck: C.stone, speck2: C.cyan, outline: C.slate, rockTop: C.white, rock: C.mist, rockDeep: C.stone, moss: [C.cyan, C.white] },
};

/** Widest ground image, in art pixels (iPads can't load very wide textures). */
const CHUNK = 1024;

/**
 * The ground as a row of images (chunks of `CHUNK` art pixels): `P` world px per art pixel, from just
 * above the highest point down to the bottom of the world. Colors follow the region (sand, mud or
 * snow; grey, mossy or icy rock), blending across region borders. Returns the top edge and the chunks.
 */
export function makeGround(scene: Phaser.Scene, prefix: string, t: Terrain, regions: Regions, worldH: number, P: number): { chunks: Array<{ key: string; x: number; y: number }> } {
  const totalCols = Math.ceil(t.width / P);
  const chunks: Array<{ key: string; x: number; y: number }> = [];
  const pals = Object.fromEntries(
    Object.entries(GROUND).map(([id, g]) => [id, Object.fromEntries(Object.entries(g).map(([k, v]) => [k, Array.isArray(v) ? v.map(hex) : hex(v)]))]),
  ) as Record<RegionId, Record<string, [number, number, number] & [number, number, number][]>>;
  for (let c0 = 0; c0 < totalCols; c0 += CHUNK) {
    const key = `${prefix}_${c0}`;
    const cols = Math.min(CHUNK, totalCols - c0);
    // Each chunk starts just above its own highest ground (most of the sea floor is low sand, so this keeps
    // the images small: a third of the memory of one shared top). Rows are aligned to 8 so dithers line up.
    let high = Infinity;
    for (let i = -1; i <= cols; i++) high = Math.min(high, t.groundAt((c0 + i) * P + P / 2));
    const top = Math.max(0, (Math.floor(high / P / 8) - 1) * 8);
    const rows = Math.ceil(worldH / P) - top;
    const sandLine = (t.seabedTop + 6) / P - top;
    chunks.push({ key, x: c0 * P, y: top * P });
    if (scene.textures.exists(key)) continue;
    const [c, g] = canvas(cols, rows);
    const img = g.createImageData(cols, rows);
    const r = rng(21 + c0);
    const tops = Float32Array.from({ length: cols + 2 }, (_, i) => Math.round(t.groundAt((c0 + i - 1) * P + P / 2) / P - top));
    const put = (x: number, y: number, rgb: [number, number, number]) => {
      const i = (y * cols + x) * 4;
      img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255;
    };
    for (let x = 0; x < cols; x++) {
      const wx = (c0 + x) * P + P / 2;
      const gy = Math.max(0, tops[x + 1]);
      const kind = t.kindAt(wx);
      const rock = kind !== 'sand';
      for (let y = gy; y < rows; y++) {
        const pal = pals[regions.lookAt(wx, c0 + x, y).id];
        const d = y - gy;
        // Exposed side faces of steep rock: the neighbor column starts lower.
        const side = rock && (y < tops[x] || y < tops[x + 2]);
        if (!rock || y > sandLine) {
          // Sand (mud, snow): light top, dithered into the darker shade, speckles.
          const sd = rock ? y - sandLine : d;
          let p = sd < 2 ? pal.sand : sd < 8 ? (bayer(x, y) < (8 - sd) / 8 ? pal.sand : pal.sandDark) : pal.sandDark;
          if (sd >= 3 && r() < 0.05) p = pal.speck;
          if (sd >= 9 && r() < 0.008) p = pal.speck2;
          put(x, y, p);
          continue;
        }
        if (d === 0 || side) { put(x, y, pal.outline); continue; }
        // Rock: a light top, then flat bands that darken toward the seabed, with short dithered blends.
        const band = (a: number, b: number) => (d - a) / (b - a);
        let p: [number, number, number];
        if (d <= 2) p = pal.rockTop;
        else if (d < 36) p = pal.rock;
        else if (d < 48) p = bayer(x, y) < band(36, 48) ? pal.rockDeep : pal.rock;
        else p = pal.rockDeep;
        // Strata: short dark ledges.
        if (d > 6 && (y + (x >> 4) * 7) % 29 === 0 && ((x >> 2) & 3) !== 0) p = d < 42 ? pal.rockDeep : pal.outline;
        if (d > 3 && r() < 0.012) p = d < 42 ? pal.rockDeep : pal.outline;
        // Moss, tiny coral or frost on the tops of seamounts.
        if (kind === 'seamount' && d <= 3 && r() < 0.18) {
          const moss = pal.moss as unknown as Array<[number, number, number]>;
          p = r() < 0.6 ? moss[0] : moss[1];
        }
        put(x, y, p);
      }
    }
    g.putImageData(img, 0, 0);
    add(scene, key, c);
  }
  return { chunks };
}


/** A soft, dithered shadow below an island (ink, faded by the caller's alpha). */
export function makeShadow(scene: Phaser.Scene, key: string, w: number, h: number): void {
  if (scene.textures.exists(key)) return;
  const [c, g] = canvas(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = Math.abs(x - w / 2) / (w / 2);
      const fade = (1 - y / h) * (1 - u * u);
      if (bayer(x, y) < fade) px(g, x, y, C.ink);
    }
  add(scene, key, c);
}

/** Coral garden pieces. Origin at the base. */
export const CORAL_KINDS = ['brain', 'branch', 'fan', 'anemone', 'sponge'] as const;
export type CoralKind = (typeof CORAL_KINDS)[number];

export function makeCoral(scene: Phaser.Scene, key: string, kind: CoralKind, seed: number): void {
  if (scene.textures.exists(key)) return;
  const r = rng(seed);
  const size: Record<CoralKind, [number, number]> = { brain: [14, 9], branch: [17, 18], fan: [18, 20], anemone: [12, 11], sponge: [11, 15] };
  const [w, h] = size[kind];
  const [c, g] = canvas(w, h);
  const dot = (x: number, y: number, col: string) => { if (x >= 0 && x < w && y >= 0 && y < h) px(g, Math.round(x), Math.round(y), col); };
  if (kind === 'brain') {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = (x - (w - 1) / 2) / (w / 2), v = (h - 1 - y) / h;
        if (u * u + v * v * 1.1 > 1) continue;
        const edge = u * u + v * v * 1.1 > 0.75;
        const groove = Math.sin(x * 1.3 + Math.sin(y * 1.7) * 2) > 0.55;
        dot(x, y, edge ? C.pink : groove ? C.pink : y < h * 0.35 ? C.peach : C.pinkLight);
      }
  } else if (kind === 'branch') {
    const branch = (x: number, y: number, ang: number, len: number, depth: number) => {
      for (let k = 0; k < len; k++) {
        x += Math.cos(ang); y -= Math.sin(ang);
        dot(x, y, C.coral); dot(x + 1, y, C.clay);
      }
      dot(x, y, C.coralLight);
      if (depth > 0) {
        branch(x, y, ang + 0.5 + r() * 0.3, len * 0.7, depth - 1);
        branch(x, y, ang - 0.5 - r() * 0.3, len * 0.7, depth - 1);
      }
    };
    branch(w / 2, h - 1, Math.PI / 2, 6, 2);
  } else if (kind === 'fan') {
    const cx = w / 2, base = h - 1;
    for (let a = 0.25; a <= Math.PI - 0.25; a += 0.18)
      for (let k = 2; k < h - 2; k++) dot(cx + Math.cos(a) * k * 0.95, base - Math.sin(a) * k, k > h - 5 ? C.pinkLight : C.pink);
    for (let k = 4; k < h - 2; k += 3)
      for (let a = 0.25; a <= Math.PI - 0.25; a += 0.05) dot(cx + Math.cos(a) * k * 0.95, base - Math.sin(a) * k, C.plum);
    for (let y = base; y > base - 3; y--) dot(cx, y, C.plum);
  } else if (kind === 'anemone') {
    for (let x = 2; x < w - 2; x++) { dot(x, h - 1, C.red); dot(x, h - 2, C.red); dot(x, h - 3, x % 2 ? C.red : C.pink); }
    for (let i = 0; i < 7; i++) {
      const x0 = 2 + (i * (w - 4)) / 6;
      const lean = (i - 3) * 0.35;
      for (let k = 0; k < 6 + (i % 2); k++) dot(x0 + lean * k * 0.4, h - 4 - k, k > 4 ? C.white : C.pinkLight);
    }
  } else {
    for (const [x0, th] of [[1, h - 3], [5, h - 1], [8, h - 6]] as Array<[number, number]>) {
      for (let y = h - 1; y > h - 1 - th; y--) { dot(x0, y, C.gold); dot(x0 + 1, y, C.gold); dot(x0 + 2, y, C.orange); }
      dot(x0 + 1, h - th, C.orange); dot(x0, h - th, C.yellow);
    }
  }
  add(scene, key, c);
}


// ---------------------------------------------------------------- islands built from blocks

/** Colors of one island style: above the water, under it, the cap on exposed tops, the outline and decoration. */
const ISLAND_LOOK: Record<IslandStyle, { body: string[]; wet: string[]; cap: string[]; wetCap: string[]; edge: string; speck: string }> = {
  sand: { body: [C.sand, C.sandDark], wet: [C.sandDark, C.clay, C.brown], cap: [C.leafLight, C.leaf], wetCap: [C.sand, C.sandDark], edge: C.brown, speck: C.peach },
  mangrove: { body: [C.brown, C.bark], wet: [C.bark, C.brown, C.ink], cap: [C.leaf, C.leafDark], wetCap: [C.brown, C.bark], edge: C.ink, speck: C.clay },
  iceberg: { body: [C.white, C.mist], wet: [C.mist, C.stone, C.grey], cap: [C.white, C.white], wetCap: [C.mist, C.stone], edge: C.stone, speck: C.cyan },
  volcano: { body: [C.slate, C.navy], wet: [C.navy, C.ink, C.ink], cap: [C.grey, C.slate], wetCap: [C.slate, C.navy], edge: C.ink, speck: C.orange },
  cave: { body: [C.grey, C.slate], wet: [C.slate, C.navy, C.ink], cap: [C.leafDark, C.grey], wetCap: [C.grey, C.slate], edge: C.ink, speck: C.slate },
  mountain: { body: [C.grey, C.slate], wet: [C.slate, C.navy, C.ink], cap: [C.white, C.mist], wetCap: [C.grey, C.slate], edge: C.ink, speck: C.stone },
};

/** Where an island drawing goes: its top-left in world px (the drawing reaches above and below the blocks for decoration). */
export interface IslandArt {
  key: string;
  x: number;
  y: number;
}

/**
 * Paint an island block by block (8x8 art px per block at P = 4): body colors by style and depth, a cap on every exposed top
 * (grass, snow, mud), an outline on exposed sides, specks; then palms (sand), bushes and hanging roots (mangrove), a glowing
 * crater floor (volcano). What is drawn is exactly the blocks the game collides with.
 */
export function makeTileIsland(scene: Phaser.Scene, key: string, isl: TileIsland, P: number, roots: number): IslandArt {
  const B = TILE / P; // art px per block
  const look = ISLAND_LOOK[isl.style] ?? ISLAND_LOOK.sand;
  const decoTop = isl.style === 'sand' ? 26 : isl.style === 'mangrove' ? 10 : 2;
  const decoBottom = isl.style === 'mangrove' || isl.style === 'sand' ? Math.round(roots / P) : 0;
  const w = isl.cols * B, h = isl.rows * B + decoTop + decoBottom;
  const [c, g] = canvas(w, h);
  const r = rng(500 + isl.index);
  const solid = (cc: number, rr: number) => cc >= 0 && cc < isl.cols && rr >= 0 && rr < isl.rows && isl.solid[rr][cc];
  // Irregular edges (Dec 1, Hollow Knight mood): the blocks are still what you collide with, but the drawing rounds the
  // outer corners, nibbles the sides (0-2 art px, in runs) and hangs little rock drips under wet overhangs. A fill pass
  // marks every painted pixel, then an outline pass draws the dark edge wherever a painted pixel meets the open.
  const mask = new Uint8Array(w * h);
  const fill = new Array<string>(w * h);
  const nib = (a: number, b: number) => { const v = hash01(Math.floor(a / 3) + isl.index * 131, b); return v < 0.45 ? 0 : v < 0.85 ? 1 : 2; };
  const R = 3, RB = 6; // corner radius (top, bottom), art px
  for (let rr = 0; rr < isl.rows; rr++)
    for (let cc = 0; cc < isl.cols; cc++) {
      if (!solid(cc, rr)) continue;
      const wet = rr >= isl.above;
      const openT = !solid(cc, rr - 1), openB = !solid(cc, rr + 1), openL = !solid(cc - 1, rr), openR = !solid(cc + 1, rr);
      const depth = wet ? (rr - isl.above) / Math.max(1, isl.rows - isl.above) : 0;
      for (let y = 0; y < B; y++)
        for (let x = 0; x < B; x++) {
          const ax = cc * B + x, ay = rr * B + y;
          // Carve: rounded outer corners, nibbled sides and bottoms (tops stay flat: that is where you stand).
          // Bottom corners round more (6 px) than top ones (3 px, where you stand).
          const Rc = y >= B / 2 ? RB : R;
          const cx = x < Rc ? Rc - x : x >= B - Rc ? x - (B - 1 - Rc) : 0;
          const cy = y < Rc ? Rc - y : y >= B - Rc ? y - (B - 1 - Rc) : 0;
          const cornerL = x < Rc && openL, cornerR = x >= B - Rc && openR, cornerT = y < Rc && openT, cornerB = y >= B - Rc && openB;
          if ((cornerL || cornerR) && (cornerT || cornerB) && cx * cx + cy * cy > Rc * Rc) continue;
          if (openL && x < nib(ay, 1)) continue;
          if (openR && B - 1 - x < nib(ay, 2)) continue;
          if (openB && rr > 0 && B - 1 - y < nib(ax, 3)) continue;
          let col: string;
          if (openT && y >= 1 && y <= 2) col = (wet ? look.wetCap : look.cap)[y === 1 ? 0 : 1];
          else {
            const pal = wet ? look.wet : look.body;
            const k = wet ? Math.min(pal.length - 1, Math.floor(depth * pal.length + (bayer(ax, ay) - 0.5))) : bayer(ax, ay) < 0.25 ? 1 : 0;
            col = pal[Math.max(0, k)];
            if (hash01(ax + isl.index * 977, ay) < 0.03) col = look.speck;
          }
          const i = (ay + decoTop) * w + ax;
          mask[i] = 1;
          fill[i] = col;
        }
      // Drips: little stalactites under wet overhangs (and icicles under icebergs).
      if (wet && openB && rr + 1 < isl.rows && hash01(cc * 7 + isl.index, rr) < 0.45) {
        const x0 = cc * B + 2 + Math.floor(hash01(cc, rr * 3 + isl.index) * (B - 4));
        const len = 3 + Math.floor(hash01(cc * 3, rr + isl.index) * 6);
        for (let k = 0; k < len; k++) {
          const half = k < len / 3 ? 1 : 0;
          for (let dx = -half; dx <= half; dx++) {
            const ax = x0 + dx, ay = (rr + 1) * B + k + decoTop;
            if (ax < 0 || ax >= w || ay >= h) continue;
            const i = ay * w + ax;
            if (mask[i]) continue;
            mask[i] = 1;
            fill[i] = look.wet[Math.min(look.wet.length - 1, 1)];
          }
        }
      }
    }
  // Fillets: under the water, the inside corners of the steps on an island's underside are filled with a curve, so the
  // stairs read as one rough rock (a few art px into open water; nothing you can stand on).
  const F = 5;
  for (let rr = isl.above; rr < isl.rows; rr++)
    for (let cc = 0; cc < isl.cols; cc++) {
      if (solid(cc, rr) || !solid(cc, rr - 1)) continue;
      const depth = (rr - isl.above) / Math.max(1, isl.rows - isl.above);
      for (const side of [-1, 1]) {
        if (!solid(cc + side, rr)) continue;
        for (let y = 0; y < F; y++)
          for (let k = 0; k < F; k++) {
            if ((F - k) * (F - k) + (F - y) * (F - y) <= F * F) continue;
            const x = side < 0 ? k : B - 1 - k;
            const ax = cc * B + x, ay = rr * B + y;
            const i = (ay + decoTop) * w + ax;
            if (mask[i]) continue;
            mask[i] = 1;
            fill[i] = look.wet[Math.min(look.wet.length - 1, Math.floor(depth * look.wet.length))];
          }
      }
    }
  // Outline: a painted pixel next to the open (or the drawing's edge) is dark.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      const open = x === 0 || x === w - 1 || y === 0 || y === h - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w];
      px(g, x, y, open ? look.edge : fill[i]);
    }
  // Tops above the water (for decoration).
  const tops: Array<{ c: number; row: number }> = [];
  for (let cc = 0; cc < isl.cols; cc++)
    for (let rr = 0; rr < isl.rows; rr++)
      if (solid(cc, rr)) {
        if (rr < isl.above) tops.push({ c: cc, row: rr });
        break;
      }
  const topY = (t: { row: number }) => t.row * B + decoTop;
  if (isl.style === 'sand') {
    // Palms: one on every ~10 columns of high ground, trunks leaning a little.
    for (let i = 2; i < tops.length - 2; i += 9 + Math.floor(r() * 4)) {
      const t = tops[i];
      const bx = t.c * B + 4, by = topY(t);
      const lean = r() < 0.5 ? -1 : 1, tall = 16 + Math.floor(r() * 6);
      for (let k = 0; k < tall; k++) {
        const x = bx + Math.round(lean * (k * k) / (tall * 6));
        px(g, x, by - k, k % 3 === 0 ? C.bark : C.brown);
        px(g, x + 1, by - k, C.brown);
      }
      const hx = bx + Math.round(lean * tall / 6), hy = by - tall;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]] as const)
        for (let k = 1; k <= 6; k++) {
          const x = hx + dx * k, y = hy + dy * Math.round(k / 2) + (k > 3 ? k - 3 : 0);
          if (y >= 0) px(g, x, y, k > 4 ? C.leaf : C.leafLight);
        }
      px(g, hx, hy + 1, C.brown);
    }
  } else if (isl.style === 'mangrove') {
    // Bushy canopy on the tops.
    for (const t of tops) {
      if (r() < 0.35) continue;
      const x0 = t.c * B, y0 = topY(t);
      for (let x = 0; x < B; x++) {
        const hgt = 3 + Math.floor(hash01(x0 + x, isl.index) * 6);
        for (let y = 1; y <= hgt; y++) if (y0 - y >= 0) px(g, x0 + x, y0 - y, y === hgt ? C.leafLight : y > hgt - 2 ? C.leaf : C.leafDark);
      }
    }
  } else if (isl.style === 'volcano') {
    // Glowing lava in the crater: tops lower than both neighbors' tops.
    for (let i = 1; i < tops.length - 1; i++) {
      const t = tops[i];
      if (t.row <= tops[i - 1].row && t.row <= tops[i + 1].row) continue;
      for (let x = 0; x < B; x++) {
        px(g, t.c * B + x, topY(t), x % 3 ? C.coralLight : C.yellow);
        px(g, t.c * B + x, topY(t) + 1, C.orange);
      }
    }
  }
  // Roots hanging under sand and mangrove islands (a hiding place).
  if (decoBottom > 0) {
    for (let cc = 1; cc < isl.cols - 1; cc++) {
      let bottom = -1;
      for (let rr = isl.rows - 1; rr >= 0; rr--) if (solid(cc, rr)) { bottom = rr; break; }
      if (bottom < isl.above) continue;
      for (let s = 0; s < 3; s++) {
        if (r() < (isl.style === 'mangrove' ? 0.2 : 0.55)) continue;
        const x = cc * B + 1 + Math.floor(r() * (B - 2));
        const len = Math.floor((isl.style === 'mangrove' ? 0.5 : 0.25) * decoBottom + r() * decoBottom * 0.5);
        const y0 = (bottom + 1) * B + decoTop;
        for (let k = 0; k < len && y0 + k < h; k++) px(g, x + (k % 7 === 6 ? 1 : 0), y0 + k, k > len - 3 ? C.clay : C.bark);
      }
    }
  }
  // Semi-solid ledges: wooden planks with a dark outline (stand on them; jump up through them).
  for (let rr = 0; rr < isl.rows; rr++)
    for (let cc = 0; cc < isl.cols; cc++) {
      if (!isl.semi?.[rr]?.[cc]) continue;
      const x0 = cc * B, y0 = rr * B + decoTop;
      const left = !isl.semi[rr][cc - 1], right = !isl.semi[rr][cc + 1];
      for (let x = 0; x < B; x++) {
        const end = (left && x === 0) || (right && x === B - 1);
        px(g, x0 + x, y0, C.ink);
        px(g, x0 + x, y0 + 1, end ? C.ink : x % 4 === 3 ? C.bark : C.clay);
        px(g, x0 + x, y0 + 2, end ? C.ink : C.brown);
        px(g, x0 + x, y0 + 3, C.ink);
      }
      // A little support under the plank's middle.
      if (cc % 2 === 0) for (let k = 4; k < 7; k++) px(g, x0 + 3, y0 + k, k === 6 ? C.ink : C.bark);
    }
  add(scene, key, c);
  return { key, x: isl.left, y: isl.top - decoTop * P };
}

/**
 * The Nest (Nov 30): a big woven nest of twigs and grass on the Home Island, with a dark opening in front and a few eggs
 * peeking over the rim. w x h art px, origin at the bottom middle (it sits on the island's top).
 */
export function makeNest(scene: Phaser.Scene, key: string, w = 56, h = 30): void {
  if (scene.textures.exists(key)) return;
  const [c, g] = canvas(w, h);
  const r = rng(77);
  const cx = w / 2;
  // The bowl: a wide half-ellipse with a lumpy rim.
  for (let y = 6; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x - cx) / (w / 2), v = (y - 6) / (h - 6);
      const inside = u * u + (1 - v) * (1 - v) * 0.9 <= 1 && v >= 0;
      if (!inside) continue;
      const edge = u * u + (1 - v) * (1 - v) * 0.9 > 0.86 || y === h - 1;
      // Woven twigs: diagonal stripes in two browns, light straws mixed in.
      const weave = ((x + y * 2) >> 1) % 3;
      let col = edge ? C.bark : weave === 0 ? C.brown : weave === 1 ? C.clay : C.sandDark;
      if (hash01(x * 7, y * 13) < 0.07) col = C.bone;
      px(g, x, y, col);
    }
  // The opening: a dark rounded door at the front.
  const dw = 9, dh = 10;
  for (let y = h - dh; y < h; y++)
    for (let x = Math.round(cx - dw); x <= Math.round(cx + dw); x++) {
      const u = (x - cx) / dw, v = (h - y) / dh;
      if (u * u + (1 - v) * (1 - v) * 0 <= 1 && v <= Math.sqrt(Math.max(0, 1 - u * u)) * 1.05) px(g, x, y, u * u > 0.7 ? C.bark : C.ink);
    }
  // Eggs over the rim, and a few loose twigs sticking out.
  for (const [ex, col] of [[cx - 10, C.white], [cx - 3, C.bone], [cx + 6, C.white]] as const) {
    for (let y = 0; y < 8; y++)
      for (let x = -3; x <= 3; x++) if ((x * x) / 9 + ((y - 4) * (y - 4)) / 16 <= 1) px(g, Math.round(ex + x), y + 2, x === -3 || y === 0 ? C.mist : col);
  }
  for (let k = 0; k < 10; k++) {
    const x0 = Math.floor(r() * w), y0 = 6 + Math.floor(r() * 6), dir = r() < 0.5 ? -1 : 1;
    for (let t = 0; t < 4; t++) if (x0 + dir * t >= 0 && x0 + dir * t < w) px(g, x0 + dir * t, y0 - Math.floor(t / 2), C.brown);
  }
  add(scene, key, c);
}
