import { describe, expect, it } from 'vitest';
import balance from '../src/data/balance.json';
import { buildIsland, TILE, TileIslands, type IslandDef, type IslandShape } from '../src/systems/tileIslands';
import { Terrain, type TerrainConfig } from '../src/systems/terrain';

const W = balance.world.width;
const S = balance.world.surfaceY;
// Blocks sit on a world grid of TILE px, so the surface is a multiple of TILE.
if (S % TILE) throw new Error('surfaceY must be a multiple of TILE');
const shapes = balance.terrain.islandShapes as Record<string, IslandShape>;
// A test island: 6 blocks wide, a step on the right (2 above water on the left, 1 on the right), 3 below.
const TEST: Record<string, IslandShape> = {
  step: { water: 2, rows: ['###...', '######', '######', '######', '.####.'] },
};
const isl = new TileIslands([{ x: 1000, shape: 'step' }], TEST, W, S);
const I = isl.list[0];

describe('islands built from blocks (Nov 30)', () => {
  it('builds the grid from the template, snapped to the block grid, with the waterline row at the surface', () => {
    expect(I.cols).toBe(6);
    expect(I.rows).toBe(5);
    expect(I.left % TILE).toBe(0);
    expect(I.top).toBe(S - 2 * TILE);
    expect(isl.topAt(I.left + 10)).toBe(S - 2 * TILE);
    expect(isl.topAt(I.left + 5 * TILE + 10)).toBe(S - TILE);
    expect(isl.bottomAt(I.left + 10)).toBe(S + 2 * TILE); // the corner block of the last row is open
    expect(isl.bottomAt(I.left + 2 * TILE + 10)).toBe(S + 3 * TILE);
    expect(isl.topAt(I.left - 10)).toBeNull();
    // A typo in the shape name gives a small block, never a crash.
    expect(buildIsland({ x: 0, shape: 'nope' }, 0, TEST, S).cols).toBe(3);
  });

  it('underwater, blocks push swimmers straight out of their faces (no ramp to slide up)', () => {
    // From below the underside: straight down.
    const under = isl.resolveCircle(I.left + 3 * TILE + 5, S + 3 * TILE + 5, 20)!;
    expect(under.ny).toBe(1);
    expect(under.nx).toBe(0);
    // Along the underside across a seam between two blocks: still straight down.
    const seam = isl.resolveCircle(I.left + 2 * TILE, S + 3 * TILE + 8, 20)!;
    expect([seam.nx, seam.ny]).toEqual([0, 1]);
    // Into the side just under the surface: straight back, never up onto the island.
    const side = isl.resolveCircle(I.left - 10, S + 20, 20)!;
    expect(side.nx).toBe(-1);
    expect(side.ny).toBe(0);
    expect(side.y).toBe(S + 20);
    expect(isl.resolveCircle(I.left - 40, S + 20, 20)).toBeNull();
  });

  it('on land, a wall one block high stops a walker (no climbing), falling lands on top, a hop goes up a block', () => {
    const half = 10, h = 30;
    // Standing on the right part (1 block above water), walking left into the 2-high part: stopped.
    const lowTop = S - TILE;
    let m = isl.moveBox(I.left + 4 * TILE + 16, lowTop, half, h, -200, 0, 1);
    expect(m.feet).toBe(lowTop);
    expect(m.bumped).toBe(true);
    expect(m.x - half).toBeGreaterThanOrEqual(I.left + 3 * TILE - 0.1);
    // Falling from above onto the high part: lands exactly on its top.
    m = isl.moveBox(I.left + TILE, S - 6 * TILE, half, h, 0, 600, 1);
    expect(m.landed).toBe(true);
    expect(m.feet).toBe(S - 2 * TILE);
    expect(isl.standing(m.x, m.feet, half)).toBe(true);
    // A hop up and left from the low part, then falling, lands on the higher block.
    let x = I.left + 3 * TILE + 20, feet = lowTop, vx = -120, vy = -420;
    let landed = false;
    for (let k = 0; k < 120 && !landed; k++) {
      vy += 1300 / 60;
      vx = -120; // holding left (air control)
      const r = isl.moveBox(x, feet, half, h, vx, vy, 1 / 60);
      x = r.x; feet = r.feet; vx = r.vx; vy = r.vy; landed = r.landed;
    }
    expect(landed).toBe(true);
    expect(feet).toBe(S - 2 * TILE);
    // Jumping up under a block: the head stops at its underside.
    const roof = new TileIslands([{ x: 1000, shape: 'r' }], { r: { water: 3, rows: ['######', '......', '......', '######'] } }, W, S);
    const R = roof.list[0];
    const b = roof.moveBox(R.left + 3 * TILE, S, half, h, 0, -500, 0.5);
    expect(b.bumped).toBe(true);
    expect(b.feet - h).toBeGreaterThanOrEqual(R.top + TILE - 0.1);
  });

  it('every shipped template is a tidy grid that fits in the sky', () => {
    for (const [name, sh] of Object.entries(shapes)) {
      const n = sh.rows[0].length;
      // '=' semi-solid ledges, '*' gems and '^' the summit flag are allowed too (the Trench Mountain).
      expect(sh.rows.every((r) => r.length === n && /^[#.=*^]+$/.test(r)), name).toBe(true);
      expect(sh.water, name).toBeGreaterThanOrEqual(1);
      expect(sh.water, name).toBeLessThan(sh.rows.length);
      // Above the water it fits in the sky, which reaches `skyAbove` past the top of the world.
      expect(sh.water * TILE, name).toBeLessThanOrEqual(S + balance.world.skyAbove - 16);
    }
    for (const d of balance.terrain.islands as IslandDef[]) expect(shapes[d.shape], d.shape).toBeDefined();
  });

  it('the Terrain uses the blocks: solid, pushed out, and the ceiling is the island underside', () => {
    const t = new Terrain(balance.terrain as unknown as TerrainConfig, W, S, balance.world.height - balance.world.seabedDepth);
    const home = t.islands.list.find((i) => i.shape === 'home')!;
    const mid = home.left + home.width / 2;
    expect(t.isSolid(mid, S + TILE, 5)).toBe(true);
    expect(t.ceilAt(mid)).toBe(t.islands.bottomAt(mid));
    const hit = t.resolve(mid, t.ceilAt(mid) + 5, 20)!;
    expect(hit.ny).toBe(1);
    expect(t.isSolid(hit.x, hit.y, 19)).toBe(false);
  });
});

describe('semi-solid ledges (Dec 1, the Trench Mountain)', () => {
  // A ledge '=' two blocks wide, 2 rows above a floor.
  const shapes2 = { s: { rows: ['..==..', '......', '######', '######'], water: 3 } };
  const isls = new TileIslands([{ x: 1000, shape: 's' }], shapes2, 100000, 288);
  const isl = isls.list[0];
  const ledgeTop = isl.top;
  const lx = isl.left + TILE * 2.5;
  it('catches feet coming down onto it', () => {
    const m = isls.moveBox(lx, ledgeTop - 40, 8, 30, 0, 400, 0.2);
    expect(m.landed).toBe(true);
    expect(m.feet).toBe(ledgeTop);
    expect(isls.standing(lx, ledgeTop, 8)).toBe(true);
  });
  it('lets a jump pass up through it, and dropping goes through', () => {
    const up = isls.moveBox(lx, ledgeTop + TILE * 2, 8, 30, 0, -500, 0.2);
    expect(up.bumped).toBe(false);
    expect(up.feet).toBeLessThan(ledgeTop);
    const down = isls.moveBox(lx, ledgeTop, 8, 30, 0, 400, 0.1, true);
    expect(down.landed).toBe(false);
    expect(isls.standing(lx, ledgeTop, 8, true)).toBe(false);
  });
  it('is not a wall and not solid under water', () => {
    expect(isls.moveBox(isl.left, ledgeTop, 8, 30, 300, 0, 0.2).bumped).toBe(false);
    expect(isls.solidAt(lx, ledgeTop + 10)).toBe(false);
  });
});
