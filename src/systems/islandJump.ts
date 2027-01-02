// Getting onto the islands (Jan 1, 2027; Rhopers: "going into the islands is very hard"). Pure (tests/islandJump.test.ts).
//
// Before, a sea hero's leap out of the water was a fixed throw: its upward speed x 1.25, at most `land.maxJumpSpeed`
// (560), under `land.gravity` (1300): about 120 px up at best, and only when it came up almost straight. A bigger body
// starts the leap deeper (its feet are lower when its head breaks the surface), so an adult's feet barely reached the
// waterline and no island's first step (one block, 32 px, above the water) was in reach even with the ledge grab; a
// diagonal approach (up and toward the island, what everyone does) threw it lower still. The island jump aims the leap
// instead: next to an island, the hero is thrown just high enough to clear the nearest step and far enough to land on it.

import { TILE, type TileIslands } from './tileIslands';

export interface IslandAssist {
  /** How far (px, from the body's side to the island's side) an island still counts as "next to" you. */
  range: number;
  /** How high above the step the feet should rise (px). */
  clearance: number;
  /** Fastest throw, up or sideways (px/s). */
  maxSpeed: number;
  /** A sea hero must be rising at least this fast (px/s) and pushing up at least this much (dirY < -minUp). */
  minRise: number;
  minUp: number;
}

/** The body the jump moves: the middle of its feet and half its width (the same box `TileIslands.moveBox` moves). */
export interface JumpBody {
  x: number;
  feet: number;
  half: number;
  /** Box height above the feet (for the headroom check on the step). */
  height: number;
}

export interface IslandJump {
  vx: number;
  vy: number;
  /** Where it aims to stand, and the top of the step there. */
  x: number;
  top: number;
  /** balance.json index of the island. */
  island: number;
}

const wrap = (x: number, w: number) => ((x % w) + w) % w;
/** Signed shortest distance from a to b on the looping sea. */
export function dxWrap(a: number, b: number, w: number): number {
  const d = wrap(b - a, w);
  return d > w / 2 ? d - w : d;
}

/**
 * The nearest island side ahead (dir 1: to the right, -1: to the left, 0: either), within `range` px of the body's side.
 * Returns its side's world x, which way the island lies, and the gap.
 */
export function nearestSide(islands: TileIslands, x: number, half: number, dir: -1 | 0 | 1, range: number): { side: number; dir: 1 | -1; gap: number; index: number } | null {
  let best: { side: number; dir: 1 | -1; gap: number; index: number } | null = null;
  for (const isl of islands.list) {
    if (isl.above <= 0) continue;
    for (const d of dir ? [dir] : ([1, -1] as const)) {
      const side = d > 0 ? isl.left : isl.left + isl.width;
      const gap = d > 0 ? dxWrap(x + half, side, islands.worldW) : dxWrap(side, x - half, islands.worldW);
      // Touching the wall (a little negative) still counts; further "inside" means the hero is over or under the island.
      if (gap < -TILE * 0.75 || gap > range) continue;
      if (!best || gap < best.gap) best = { side, dir: d, gap, index: isl.index };
    }
  }
  return best;
}

/**
 * Plan a jump out of the water onto the island next to the hero, or null when none is near (the ordinary leap then).
 * `gravity` is what pulls it down in the air; `vxMax` caps its sideways speed there (land heroes have `airSpeedMax`).
 */
export function islandJump(islands: TileIslands, b: JumpBody, dir: -1 | 0 | 1, surfaceY: number, gravity: number, a: IslandAssist, vxMax = Infinity): IslandJump | null {
  const s = nearestSide(islands, b.x, b.half, dir, a.range);
  if (!s) return null;
  // Stand fully on the first step above the water: the box just inside the side, with a little margin. Some sides start
  // with a block at the waterline (a mangrove's roots, an iceberg's foot): then the next column in, up to 3 blocks in.
  let x = 0;
  let top: number | null = null;
  for (let k = 0; k < 4 && top === null; k++) {
    const cx = s.side + s.dir * (b.half + 6 + k * TILE);
    // The highest block top under that box (a step can be higher a block in).
    let t: number | null = null;
    for (let q = 0; q <= 4; q++) {
      const tq = islands.topAt(cx - b.half + (2 * b.half * q) / 4);
      if (tq !== null && (t === null || tq < t)) t = tq;
    }
    if (t === null || t > surfaceY - 4) continue;
    // Headroom on the step (no overhang over the landing spot).
    if (islands.boxHits(cx - b.half, t - b.height, cx + b.half, t - 0.5)) continue;
    x = cx;
    top = t;
  }
  if (top === null) return null;
  const dx = dxWrap(b.x, x, islands.worldW);
  // Up: feet just over the step. The air slows sideways moves a little (0.99 a frame), so plan on 85% of the throw.
  const rise = Math.max(a.clearance, b.feet - top + a.clearance);
  let vy = Math.sqrt(2 * gravity * rise);
  const vxCap = Math.min(a.maxSpeed, vxMax);
  // A wide gap with a capped sideways speed needs a longer flight: throw higher so the apex comes later.
  const tNeeded = Math.abs(dx) / (vxCap * 0.85);
  if (tNeeded > vy / gravity) vy = gravity * tNeeded;
  vy = Math.min(a.maxSpeed, vy);
  const t = vy / gravity;
  const vx = Math.max(-vxCap, Math.min(vxCap, dx / (t * 0.85)));
  return { vx, vy: -vy, x, top, island: s.index };
}

/**
 * Ledge grab (Nov 30): in the air, moving toward an island's side (or bumping it), if the top of the blocks just ahead is
 * no more than `grab` px above the feet, the hero is pulled up onto it. Returns where it then stands, or null.
 */
export function ledgeGrabAt(islands: TileIslands, x: number, feet: number, half: number, look: 1 | -1, surfaceY: number, grab: number): { x: number; feet: number } | null {
  const ax = x + look * (half + TILE * 0.5);
  const top = islands.topAt(ax);
  if (top === null || top > surfaceY) return null;
  if (feet < top - 2 || feet - top > grab) return null;
  // Stand fully on the top, clear of the wall.
  const nx = ax + look * Math.max(0, half - TILE * 0.5 + 2);
  if (islands.boxHits(nx - half, top - TILE, nx + half, top - 0.5) || !islands.standing(nx, top, half)) return null;
  return { x: nx, feet: top };
}
