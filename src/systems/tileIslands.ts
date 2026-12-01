// Islands built from blocks (Rhopers, Nov 30). Pure (unit tested in tests/tileIslands.test.ts).
//
// The old islands were smooth shapes described three ways (drawing, underside line, a standing profile) and creatures kept
// finding ways up their sides. Now an island is a grid of square blocks (TILE world px) laid out from a small text template in
// balance.json: `#` is a block, `.` is open; rows above `water` stand above the surface, the rest is the underwater base.
// Blocks sit on one world grid (x and y multiples of TILE; balance world.surfaceY is a multiple of TILE). The SAME blocks are:
//   - solid for every swimmer underwater (`resolveCircle`: pushed out of the nearest exposed face),
//   - the ground and walls on land (`moveBox`: floors are block tops, sides are walls, nothing ever climbs a wall: going up
//     one block needs a jump),
//   - what is drawn (`terrainArt.makeTileIsland` paints one 8x8 art tile per block).

export const TILE = 32;

export type IslandStyle = 'sand' | 'mangrove' | 'iceberg' | 'volcano' | 'cave' | 'mountain';
export const ISLAND_STYLES: IslandStyle[] = ['sand', 'mangrove', 'iceberg', 'volcano', 'cave', 'mountain'];

/** One island in balance.json: its center x, which template and which look. */
export interface IslandDef {
  x: number;
  shape: string;
  style?: IslandStyle;
}
/** A template: rows of `#` (block) and `.` (open), all the same length; `water` = index of the first row under the surface. */
export interface IslandShape {
  rows: string[];
  water: number;
}

export interface TileIsland {
  /** Index in balance.json. */
  index: number;
  style: IslandStyle;
  shape: string;
  /** Center x as given (world). */
  x: number;
  /** World x of the left edge of column 0 and world y of the top of row 0. */
  left: number;
  top: number;
  cols: number;
  rows: number;
  /** Rows above the surface. */
  above: number;
  /** solid[r][c]. */
  solid: boolean[][];
  /** Semi-solid ledges ('=' in the template): stood on from above, open from below and the sides. */
  semi: boolean[][];
  /** Things to find ('*') and the summit flag ('^'), as (col, row) cells. */
  gems: Array<{ c: number; r: number }>;
  summit: { c: number; r: number } | null;
  /** World width (cols * TILE). */
  width: number;
}

const wrap = (x: number, w: number) => ((x % w) + w) % w;

/** Build one island from its template (a missing template gives a small 3x3 block, so a typo never breaks the sea). */
export function buildIsland(def: IslandDef, index: number, shapes: Record<string, IslandShape>, surfaceY: number): TileIsland {
  const sh = shapes[def.shape] ?? { rows: ['###', '###', '###'], water: 1 };
  const cols = Math.max(...sh.rows.map((r) => r.length));
  const solid = sh.rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] === '#'));
  const semi = sh.rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] === '='));
  const gems: Array<{ c: number; r: number }> = [];
  let summit: { c: number; r: number } | null = null;
  sh.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '*') gems.push({ c, r });
    if (ch === '^') summit = { c, r };
  }));
  const width = cols * TILE;
  // Snap to the block grid so blocks line up with the art pixels.
  const left = Math.round((def.x - width / 2) / TILE) * TILE;
  return {
    index,
    style: def.style ?? 'sand',
    shape: def.shape,
    x: def.x,
    left,
    top: surfaceY - sh.water * TILE,
    cols,
    rows: sh.rows.length,
    above: sh.water,
    solid,
    semi,
    gems,
    summit,
    width,
  };
}

export interface Push {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

/** Every island of the looping sea, with fast lookups by block. */
export class TileIslands {
  readonly list: TileIsland[];
  /** World x (wrapped) of each island's column 0, for quick finding. */
  constructor(defs: IslandDef[], shapes: Record<string, IslandShape>, readonly worldW: number, readonly surfaceY: number) {
    this.list = defs.map((d, i) => buildIsland(d, i, shapes, surfaceY));
  }

  /** The island and its (col, row) holding world point (x, y), if that block is solid. */
  private cell(x: number, y: number): { isl: TileIsland; c: number; r: number } | null {
    for (const isl of this.list) {
      const dx = wrap(x - isl.left, this.worldW);
      if (dx >= isl.width) continue;
      const c = Math.floor(dx / TILE);
      const r = Math.floor((y - isl.top) / TILE);
      if (r < 0 || r >= isl.rows) continue;
      if (isl.solid[r][c]) return { isl, c, r };
    }
    return null;
  }

  /** True if the world point is on a semi-solid ledge block. */
  semiAt(x: number, y: number): boolean {
    for (const isl of this.list) {
      const dx = wrap(x - isl.left, this.worldW);
      if (dx >= isl.width) continue;
      const r = Math.floor((y - isl.top) / TILE);
      if (r >= 0 && r < isl.rows && isl.semi[r][Math.floor(dx / TILE)]) return true;
    }
    return false;
  }

  /** True if a semi-solid ledge's top lies in the box's bottom strip [x0, x1) at row top `y` (feet height). */
  private semiTopHits(x0: number, x1: number, y: number): boolean {
    if (y % TILE !== 0) return false;
    for (let x = Math.floor(x0 / TILE) * TILE; x < x1; x += TILE) {
      const cx = Math.max(x0, Math.min(x1 - 0.01, x + TILE / 2));
      if (this.semiAt(cx, y + TILE / 2)) return true;
    }
    return false;
  }

  /** True if the world point is inside a block. */
  solidAt(x: number, y: number): boolean {
    return this.cell(x, y) !== null;
  }

  /** The island whose columns cover x (if any). */
  islandAt(x: number): TileIsland | null {
    for (const isl of this.list) if (wrap(x - isl.left, this.worldW) < isl.width) return isl;
    return null;
  }

  /** Top of the highest block in the column at x (where you stand on it), or null. */
  topAt(x: number): number | null {
    // Islands can overlap (the Trench roof slabs, the mountain on them): the highest top wins.
    let best: number | null = null;
    for (const isl of this.list) {
      const dx = wrap(x - isl.left, this.worldW);
      if (dx >= isl.width) continue;
      const c = Math.floor(dx / TILE);
      for (let r = 0; r < isl.rows; r++)
        if (isl.solid[r][c]) {
          const t = isl.top + r * TILE;
          if (best === null || t < best) best = t;
          break;
        }
    }
    return best;
  }

  /** Bottom of the lowest block in the column at x (the island's underside there), or -Infinity. */
  bottomAt(x: number): number {
    const isl = this.islandAt(x);
    if (!isl) return -Infinity;
    const c = Math.floor(wrap(x - isl.left, this.worldW) / TILE);
    for (let r = isl.rows - 1; r >= 0; r--) if (isl.solid[r][c]) return isl.top + (r + 1) * TILE;
    return -Infinity;
  }

  /** True if any block overlaps the box [x0, x1) x [y0, y1) (world px). */
  boxHits(x0: number, y0: number, x1: number, y1: number): boolean {
    for (let y = Math.floor(y0 / TILE) * TILE; y < y1; y += TILE)
      for (let x = Math.floor(x0 / TILE) * TILE; x < x1; x += TILE) {
        const cx = Math.max(x0, Math.min(x1 - 0.01, x + TILE / 2));
        const cy = Math.max(y0, Math.min(y1 - 0.01, y + TILE / 2));
        if (this.solidAt(cx, cy)) return true;
      }
    return false;
  }

  /** True if a circle overlaps any block. */
  overlapsCircle(x: number, y: number, r: number): boolean {
    return this.solidAt(x, y) || this.pushOnce(x, y, r) !== null;
  }

  /**
   * Push a circle out of the blocks (up to a few passes for corners). Only exposed faces push: a corner between two blocks
   * side by side is a flat face, so sliding along an island never catches on a seam. Null when it touches nothing.
   */
  resolveCircle(x: number, y: number, r: number): Push | null {
    let out: Push | null = null;
    for (let k = 0; k < 4; k++) {
      const p = this.pushOnce(x, y, r);
      if (!p) break;
      x = p.x;
      y = p.y;
      out = { x, y, nx: p.nx, ny: p.ny };
    }
    return out;
  }

  private pushOnce(x: number, y: number, r: number): Push | null {
    let best: { depth: number; nx: number; ny: number } | null = null;
    const solid = (wx: number, wy: number) => this.solidAt(wx, wy);
    for (let by = Math.floor((y - r) / TILE) * TILE; by < y + r; by += TILE)
      for (let bx = Math.floor((x - r) / TILE) * TILE; bx < x + r; bx += TILE) {
        if (!solid(bx + TILE / 2, by + TILE / 2)) continue;
        const L = bx, R = bx + TILE, T = by, B = by + TILE;
        const openL = !solid(L - TILE / 2, T + TILE / 2), openR = !solid(R + TILE / 2, T + TILE / 2);
        const openT = !solid(L + TILE / 2, T - TILE / 2), openB = !solid(L + TILE / 2, B + TILE / 2);
        const qx = Math.max(L, Math.min(R, x)), qy = Math.max(T, Math.min(B, y));
        let cand: { depth: number; nx: number; ny: number } | null = null;
        if (qx === x && qy === y) {
          // Center inside the block: out through the nearest open face.
          const faces: Array<[boolean, number, number, number]> = [
            [openL, x - L + r, -1, 0],
            [openR, R - x + r, 1, 0],
            [openT, y - T + r, 0, -1],
            [openB, B - y + r, 0, 1],
          ];
          for (const [open, d, nx, ny] of faces) if (open && (!cand || d < cand.depth)) cand = { depth: d, nx, ny };
        } else {
          const dx = x - qx, dy = y - qy;
          const d = Math.hypot(dx, dy);
          if (d >= r) continue;
          const sideX = dx !== 0, sideY = dy !== 0;
          if (sideX && sideY) {
            // A corner: real only if both faces next to it are open; otherwise it is the flat face of the neighbor.
            const xOpen = dx < 0 ? openL : openR, yOpen = dy < 0 ? openT : openB;
            if (xOpen && yOpen) cand = { depth: r - d, nx: dx / d, ny: dy / d };
            else if (yOpen) cand = { depth: r - Math.abs(dy), nx: 0, ny: Math.sign(dy) };
            else if (xOpen) cand = { depth: r - Math.abs(dx), nx: Math.sign(dx), ny: 0 };
          } else if (sideX) {
            if (dx < 0 ? openL : openR) cand = { depth: r - Math.abs(dx), nx: Math.sign(dx), ny: 0 };
          } else if (dy < 0 ? openT : openB) cand = { depth: r - Math.abs(dy), nx: 0, ny: Math.sign(dy) };
        }
        if (cand && cand.depth > 0 && (!best || cand.depth > best.depth)) best = cand;
      }
    if (!best && this.solidAt(x, y)) {
      // Deep inside an island (spawned or teleported in): out the shortest way to open water, up, down or sideways.
      for (let k = 1; k < 64 && !best; k++)
        for (const [nx, ny] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
          const ox = x + nx * k * TILE, oy = y + ny * k * TILE;
          if (this.solidAt(ox, oy)) continue;
          // Distance from the center to that open cell's near face, plus the radius.
          const face = nx ? (nx > 0 ? Math.floor(ox / TILE) * TILE - x : x - (Math.floor(ox / TILE) + 1) * TILE) : ny > 0 ? Math.floor(oy / TILE) * TILE - y : y - (Math.floor(oy / TILE) + 1) * TILE;
          best = { depth: face + r, nx, ny };
          break;
        }
    }
    if (!best) return null;
    return { x: x + best.nx * (best.depth + 0.01), y: y + best.ny * (best.depth + 0.01), nx: best.nx, ny: best.ny };
  }

  /**
   * Move a box (feet at y, `half` wide each side, `height` tall above the feet) by (vx, vy) * dt on land or in the air.
   * Sideways first, then up/down, in steps of at most a quarter block. Walls stop sideways moves completely (no climbing,
   * no step-up); falling onto a block top lands; jumping into a block's underside stops the rise.
   */
  moveBox(x: number, feet: number, half: number, height: number, vx: number, vy: number, dt: number, drop = false): { x: number; feet: number; vx: number; vy: number; landed: boolean; bumped: boolean } {
    const steps = Math.max(1, Math.min(24, Math.ceil((Math.max(Math.abs(vx), Math.abs(vy)) * dt) / (TILE / 4))));
    const h = dt / steps;
    let landed = false, bumped = false;
    for (let k = 0; k < steps; k++) {
      if (vx !== 0) {
        const nx = x + vx * h;
        // The box's sides, from just above the feet (the floor it stands on is not a wall) to its head.
        if (this.boxHits(nx - half, feet - height, nx + half, feet - 0.5)) {
          // Stop flush against the wall.
          const wall = vx > 0 ? Math.floor((nx + half) / TILE) * TILE - half - 0.01 : Math.ceil((nx - half) / TILE) * TILE + half + 0.01;
          x = Math.abs(wall - x) < TILE ? wall : x;
          vx = 0;
          bumped = true;
        } else x = nx;
      }
      if (vy !== 0) {
        const ny = feet + vy * h;
        if (vy > 0) {
          // Feet crossing a block top: land on it.
          const row = Math.floor(ny / TILE) * TILE;
          // Semi-solid ledges only catch feet coming down onto them (and not while dropping through).
          if (row >= feet - 0.01 && (this.boxHits(x - half, row, x + half, row + 1) || (!drop && this.semiTopHits(x - half, x + half, row)))) {
            feet = row;
            vy = 0;
            landed = true;
            break;
          }
          feet = ny;
        } else {
          const head = ny - height;
          if (this.boxHits(x - half, head, x + half, head + 1)) {
            feet = (Math.floor(head / TILE) + 1) * TILE + height + 0.01;
            vy = 0;
            bumped = true;
          } else feet = ny;
        }
      }
    }
    return { x, feet, vx, vy, landed, bumped };
  }

  /** True when the box stands on a block (something solid just under its feet). */
  standing(x: number, feet: number, half: number, drop = false): boolean {
    return this.boxHits(x - half, feet + 0.5, x + half, feet + 2) || (!drop && this.onSemi(x, feet, half));
  }

  /** True when the feet rest on a semi-solid ledge. */
  onSemi(x: number, feet: number, half: number): boolean {
    const row = Math.round(feet / TILE) * TILE;
    return Math.abs(row - feet) < 1 && this.semiTopHits(x - half, x + half, row);
  }
}
