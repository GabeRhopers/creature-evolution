// Boss arena art (generated pixel art, Endesga 32 colors, drawn 1 texture pixel per art pixel and shown at WORLD_PX):
// the small cave entrance on the seabed, and the closed cave the fight happens in (a separate screen below the world).
import Phaser from 'phaser';

type RGB = [number, number, number];
const hex = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const C = {
  outline: hex('#181425'),
  dark: hex('#262b44'),
  rock: hex('#3a4466'),
  rockLight: hex('#5a6988'),
  moss: hex('#3e8948'),
  mossLight: hex('#63c74d'),
  waterTop: hex('#124e89'),
  waterDeep: hex('#193c3e'),
  glow: hex('#2ce8f5'),
  air: hex('#c0cbdc'),
  airLight: hex('#ffffff'),
  sand: hex('#b86f50'),
  sandDark: hex('#733e39'),
  coral: hex('#e43b44'),
  coral2: hex('#f77622'),
  light: hex('#0099db'),
};

/** Each boss cave's own look (Dec 2): the Coral Cave, the Lava Grotto (The Kraken), the Orca Hall (Old Orca). */
export type ArenaTheme = 'coral' | 'lava' | 'kelp';
const THEMES: Record<ArenaTheme, { dark: RGB; rock: RGB; outline: RGB; waterTop: RGB; waterDeep: RGB; glow: RGB; sand: RGB; sandDark: RGB }> = {
  coral: { dark: C.dark, rock: C.rock, outline: C.outline, waterTop: C.waterTop, waterDeep: C.waterDeep, glow: C.glow, sand: C.sand, sandDark: C.sandDark },
  lava: { dark: hex('#2b1a22'), rock: hex('#4a2a2e'), outline: hex('#140b10'), waterTop: hex('#3b2a3c'), waterDeep: hex('#2a1620'), glow: hex('#f77622'), sand: hex('#3e2731'), sandDark: hex('#1e1218') },
  kelp: { dark: hex('#1d3328'), rock: hex('#2f4a3a'), outline: hex('#0e1a14'), waterTop: hex('#1e6f6a'), waterDeep: hex('#163f3a'), glow: hex('#9cdb43'), sand: hex('#8a7a55'), sandDark: hex('#5a4d36') },
};

/** A tiny repeatable noise (so every run draws the same cave). */
function rnd(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasFor(scene: Phaser.Scene, key: string, w: number, h: number) {
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(w, h);
  const put = (x: number, y: number, c: RGB, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (Math.floor(y) * w + Math.floor(x)) * 4;
    img.data[i] = c[0];
    img.data[i + 1] = c[1];
    img.data[i + 2] = c[2];
    img.data[i + 3] = a;
  };
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : img.data[(y * w + x) * 4 + 3]);
  const done = () => {
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    (tex as unknown as { setSmoothPixelArt?: (v: boolean) => void }).setSmoothPixelArt?.(true);
  };
  return { put, get, done, img };
}

/** The cave entrance: a small mossy rock on the seabed with a dark arched hole (w x h art px, bottom = the ground). */
export function makeCaveEntrance(scene: Phaser.Scene, key: string, w = 56, h = 34): void {
  if (scene.textures.exists(key)) return;
  const { put, get, done } = canvasFor(scene, key, w, h);
  const r = rnd(7);
  const cx = w / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x - cx) / (w / 2 - 1), v = (h - 1 - y) / (h - 2);
      if (u * u + v * v * 1.05 > 1) continue;                     // a rounded rock
      const shade = v > 0.82 ? (r() < 0.6 ? C.moss : C.mossLight) : u < -0.2 || r() < 0.08 ? C.rock : C.rockLight;
      put(x, y, shade);
    }
  // The hole: an arch, black inside with a faint glow at the back.
  const hw = w * 0.22, hh = h * 0.62;
  for (let y = h - 1; y > h - 1 - hh; y--)
    for (let x = Math.floor(cx - hw); x <= cx + hw; x++) {
      const u = (x - cx) / hw, v = (h - 1 - y) / hh;
      if (u * u + Math.max(0, v - 0.45) ** 2 * 3.5 > 1) continue;
      put(x, y, v < 0.35 && Math.abs(u) < 0.45 ? C.waterTop : C.outline);
    }
  // Outline around the rock.
  const edge: Array<[number, number]> = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (!get(x, y) && (get(x + 1, y) || get(x - 1, y) || get(x, y + 1) || get(x, y - 1))) edge.push([x, y]);
  for (const [x, y] of edge) put(x, y, C.outline);
  done();
}

/**
 * The boss arena (w x h art px): rock walls all round, open water inside (`wall` px from the edges, rough), stalactites,
 * a sandy floor with coral, an air pocket in the ceiling at `airAt` (share of the width), and the EXIT tunnel through the
 * left wall (`exitTop`..`exitBottom` art rows), bright with daylight from outside.
 */
export function makeArena(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  wall: number,
  airAt: number,
  exitTop: number,
  exitBottom: number,
  theme: ArenaTheme = 'coral',
): void {
  if (scene.textures.exists(key)) return;
  const { put, done } = canvasFor(scene, key, w, h);
  const T = THEMES[theme];
  const r = rnd(42);
  const top = wall, bottom = h - wall, left = wall, right = w - wall;
  const wob = (i: number, k: number) => Math.round(2.2 * Math.sin(i / 5 + k) + 1.4 * Math.sin(i / 2.3 + k * 3));
  const water = (x: number, y: number): boolean => {
    if (y < top + wob(x, 1) || y > bottom + wob(x, 2) || x < left + wob(y, 3) || x > right + wob(y, 4)) {
      // the air pocket: a dome cut up into the ceiling
      const ax = w * airAt, ar = wall * 0.75;
      if (y < top + 2 && y > top - ar && (x - ax) ** 2 + ((y - top) * 1.4) ** 2 < ar * ar) return true;
      // the EXIT tunnel through the left wall
      if (x <= left + 3 && y >= exitTop + wob(x, 5) * 0.5 && y <= exitBottom + wob(x, 6) * 0.5) return true;
      return false;
    }
    return true;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (water(x, y)) {
        const t = (y - top) / (bottom - top);
        const k = Math.max(0, Math.min(1, t));
        const dither = ((x + y) & 1) * 0.08;
        const c: RGB = k + dither < 0.5 ? T.waterTop : T.waterDeep;
        // air pocket and tunnel light
        if (y < top - 1) put(x, y, y < top - 6 ? C.airLight : C.air);
        else if (x < left) put(x, y, x < left - wall * 0.6 ? C.light : (x + y) & 1 ? C.light : T.waterTop);
        else put(x, y, c);
      } else {
        const speck = r();
        put(x, y, speck < 0.06 ? T.outline : speck < 0.22 ? T.rock : T.dark);
      }
    }
  // Rock edge outline, stalactites, glowing crystals.
  for (let x = left - 4; x < right + 4; x += 1) {
    if (r() < 0.12) {
      const len = 4 + Math.floor(r() * 10);
      for (let d = 0; d < len; d++) {
        const half = Math.max(0, Math.floor((len - d) / 4));
        for (let s = -half; s <= half; s++) put(x + s, top + wob(x, 1) + d, d === len - 1 ? T.outline : T.rock);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const side = r();
    const x = side < 0.5 ? Math.floor(r() * w) : r() < 0.5 ? Math.floor(r() * (left - 4)) : right + 4 + Math.floor(r() * (w - right - 6));
    const y = side < 0.5 ? (r() < 0.5 ? Math.floor(r() * (top - 4)) : bottom + 4 + Math.floor(r() * (h - bottom - 6))) : Math.floor(r() * h);
    put(x, y, T.glow);
    put(x + 1, y, T.glow);
    put(x, y - 1, C.air);
  }
  // Sandy floor with pebbles, coral clumps and weed.
  for (let x = left - 6; x < right + 6; x++) {
    const g = bottom + wob(x, 2);
    for (let d = 0; d < 6; d++) put(x, g - d, d < 2 ? T.sandDark : r() < 0.1 ? T.sandDark : T.sand);
    if (r() < 0.05) {
      const ht = 4 + Math.floor(r() * 8), col = r() < 0.5 ? C.coral : C.coral2;
      for (let d = 0; d < ht; d++) put(x + Math.round(Math.sin(d / 2) * 1.2), g - 6 - d, col);
    } else if (r() < 0.05) {
      const ht = 6 + Math.floor(r() * 12);
      for (let d = 0; d < ht; d++) put(x + Math.round(Math.sin(d / 3 + x) * 1.5), g - 6 - d, d % 3 ? C.moss : C.mossLight);
    }
  }
  if (theme === 'lava') {
    // Lava cracks in the floor and glowing vents with heat shimmer rising.
    for (let x = left; x < right; x++) {
      const g = bottom + wob(x, 2);
      if (r() < 0.25) put(x, g - 1, r() < 0.5 ? hex('#feae34') : hex('#f77622'));
      if (r() < 0.025) {
        const ht = 8 + Math.floor(r() * 10);
        for (let d = 0; d < ht; d++) for (let s2 = -2 + Math.floor(d / 4); s2 <= 2 - Math.floor(d / 4); s2++) put(x + s2, g - 6 - d, T.rock);
        for (let d = 0; d < 26; d += 3) put(x + Math.round(Math.sin(d / 3) * 2), g - 8 - ht - d, hex('#feae34'), 160 - d * 5);
      }
    }
    for (let i = 0; i < 30; i++) put(left + Math.floor(r() * (right - left)), top + 6 + Math.floor(r() * (bottom - top - 12)), hex('#f77622'), 120);
  } else if (theme === 'kelp') {
    // Tall kelp from floor to near the ceiling, and light shafts slanting down from above.
    for (let x = left; x < right; x += 2) {
      if (((x * 13) % 37) > 3) continue;
      const g = bottom + wob(x, 2), ht = Math.floor((bottom - top) * (0.55 + r() * 0.35));
      for (let d = 0; d < ht; d++) {
        const xx = x + Math.round(Math.sin(d / 7 + x) * 2);
        put(xx, g - 6 - d, d % 9 < 6 ? hex('#3e8948') : hex('#265c42'));
        if (d % 12 === 5) for (let k = 1; k < 5; k++) put(xx + k, g - 6 - d - k, hex('#63c74d'));
      }
    }
    for (let s3 = 0; s3 < 5; s3++) {
      const sx = left + ((s3 + 0.5) / 5) * (right - left);
      for (let y = top; y < bottom - 4; y++)
        for (let k = 0; k < 5; k++) if (((y + k) & 3) === 0) put(Math.round(sx + k + (y - top) * 0.35), y, hex('#c0cbdc'), 40);
    }
  }
  done();
}
