// Life on the islands and air under the sea (Rhopers, Nov 30, for the Drifter Raptor). Pure rules, no Phaser:
//   - `walkSpans`: the flat runs of block tops above the water where land critters walk,
//   - `critterStep`: a critter wanders along its run and runs away from a hunter that comes close,
//   - `airSpots`: places under the water where bubbles rise, so a land hero can catch its breath.
// The system that draws and plays them is src/scenes/LandLifeSystem.ts; numbers live in balance.json "landLife".
import type { TileIsland } from './tileIslands';

export interface CritterKind {
  /** Display name for popups. */
  name: string;
  /** Share of a level's XP that eating one gives (so it stays worth it as the hero grows). */
  xpShare: number;
  /** Walk and flee speeds (px/s). */
  speed: number;
  fleeSpeed: number;
  /** Half its body size in world px (for reach). */
  radius: number;
  /** Island looks it lives on. */
  styles: string[];
}

export interface LandLifeConfig {
  kinds: Record<string, CritterKind>;
  /** Critters per walk span, by span length in blocks: one per `blocksPerCritter`, at most `maxPerSpan`. */
  blocksPerCritter: number;
  maxPerSpan: number;
  /** A run shorter than this (blocks) gets nobody. */
  minSpanBlocks: number;
  /** A hunter closer than this (px) makes them run. */
  fleeRadius: number;
  /** An eaten critter comes back after this many seconds (when off screen). */
  respawnSeconds: number;
  air: {
    /** One spot about every `spacing` px across the sea. */
    spacing: number;
    /** Depth range as a share of the water (0 = surface, 1 = seabed top). */
    depthMin: number;
    depthMax: number;
    /** Breathing in reach of a spot (px from its center). */
    radius: number;
    /** Breath refilled per second inside it (seconds of breath per second). */
    refillPerSecond: number;
  };
}

/** A flat run of block tops above the water: from x0 to x1 (world px), feet at y. */
export interface WalkSpan {
  island: number;
  style: string;
  x0: number;
  x1: number;
  y: number;
}

/** Flat runs of exposed block tops above the water on one island. */
export function walkSpans(isl: TileIsland, tile: number): WalkSpan[] {
  const tops: number[] = [];
  for (let c = 0; c < isl.cols; c++) {
    let top = -1;
    for (let r = 0; r < isl.rows; r++) if (isl.solid[r]?.[c]) { top = r; break; }
    // Only tops above the water count (row index below `above`).
    tops.push(top >= 0 && top < isl.above ? top : -1);
  }
  const spans: WalkSpan[] = [];
  let c = 0;
  while (c < isl.cols) {
    if (tops[c] < 0) { c++; continue; }
    const r = tops[c];
    let e = c;
    while (e + 1 < isl.cols && tops[e + 1] === r) e++;
    spans.push({ island: isl.index, style: isl.style, x0: isl.left + c * tile, x1: isl.left + (e + 1) * tile, y: isl.top + r * tile });
    c = e + 1;
  }
  return spans;
}

/** How many critters a span gets. */
export function crittersFor(span: WalkSpan, cfg: LandLifeConfig, tile: number): number {
  const blocks = Math.round((span.x1 - span.x0) / tile);
  if (blocks < cfg.minSpanBlocks) return 0;
  return Math.min(cfg.maxPerSpan, Math.max(1, Math.floor(blocks / cfg.blocksPerCritter)));
}

/** Which kinds live on a style (in config order). */
export function kindsFor(style: string, cfg: LandLifeConfig): string[] {
  return Object.keys(cfg.kinds).filter((k) => cfg.kinds[k].styles.includes(style));
}

export interface CritterState {
  x: number;
  /** +1 walking right, -1 left. */
  dir: number;
  /** Seconds left of the current walk or pause. */
  t: number;
  moving: boolean;
  fleeing: boolean;
}

/**
 * One step: wander (walk a while, pause a while) inside the span; if a hunter is within `fleeRadius` and about level with
 * the span, run away from it (turning at the span's ends, since it never walks off). `rand` gives 0..1.
 */
export function critterStep(
  s: CritterState,
  span: WalkSpan,
  kind: CritterKind,
  cfg: LandLifeConfig,
  hunter: { x: number; y: number } | null,
  dt: number,
  rand: () => number,
): CritterState {
  const pad = kind.radius;
  const lo = span.x0 + pad;
  const hi = Math.max(lo, span.x1 - pad);
  let { x, dir, t, moving } = s;
  let fleeing = false;
  if (hunter && Math.abs(hunter.y - span.y) < cfg.fleeRadius && Math.abs(hunter.x - x) < cfg.fleeRadius) {
    fleeing = true;
    dir = hunter.x > x ? -1 : 1;
    // Cornered at an end: dash back past the hunter's side instead of standing still.
    if ((dir < 0 && x <= lo + 1) || (dir > 0 && x >= hi - 1)) dir = -dir;
    x += dir * kind.fleeSpeed * dt;
    moving = true;
  } else {
    t -= dt;
    if (t <= 0) {
      moving = !moving;
      t = moving ? 1 + rand() * 2.5 : 0.6 + rand() * 1.8;
      if (moving && rand() < 0.5) dir = -dir;
    }
    if (moving) x += dir * kind.speed * dt;
  }
  if (x < lo) { x = lo; dir = 1; }
  if (x > hi) { x = hi; dir = -1; }
  return { x, dir, t, moving, fleeing };
}

/** A spot of rising bubbles under the water. */
export interface AirSpot {
  x: number;
  y: number;
}

/**
 * Air spots across the sea: about one every `spacing` px, at depths stepping through depthMin..depthMax so some are near the
 * surface and some deep, moved up out of anything solid (dropped if there is no water there).
 */
export function airSpots(
  width: number,
  surfaceY: number,
  seabedTop: number,
  cfg: LandLifeConfig['air'],
  isSolid: (x: number, y: number, r: number) => boolean,
): AirSpot[] {
  const out: AirSpot[] = [];
  const water = seabedTop - surfaceY;
  const steps = [0, 0.5, 0.25, 0.75, 1];
  const n = Math.max(1, Math.floor(width / cfg.spacing));
  for (let i = 0; i < n; i++) {
    const x = Math.round((i + 0.5) * (width / n));
    const share = cfg.depthMin + (cfg.depthMax - cfg.depthMin) * steps[i % steps.length];
    let y = surfaceY + water * share;
    let tries = 0;
    while (isSolid(x, y, cfg.radius * 0.6) && tries < 40) { y -= 40; tries++; }
    if (y < surfaceY + 80 || isSolid(x, y, cfg.radius * 0.6)) continue;
    out.push({ x, y: Math.round(y) });
  }
  return out;
}

/** The nearest spot within `radius` of a point (null if none). */
export function airSpotAt(spots: AirSpot[], x: number, y: number, radius: number): AirSpot | null {
  let best: AirSpot | null = null;
  let bd = radius;
  for (const s of spots) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= bd) { bd = d; best = s; }
  }
  return best;
}
