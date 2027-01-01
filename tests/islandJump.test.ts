// Getting onto the islands (Jan 1, 2027): a flight simulation over the real islands with the real swim and air numbers.
// A sea hero swims up toward an island holding sprint, breaks the surface, leaps and must end up standing on it, for every
// hero size (hatchling to late adult), every island side, near and far, straight up or up and toward the island.
import { describe, expect, it } from 'vitest';
import balance from '../src/data/balance.json';
import species from '../src/data/species.json';
import { TileIslands, type IslandDef, type IslandShape } from '../src/systems/tileIslands';
import { islandJump, ledgeGrabAt, nearestSide, type IslandAssist } from '../src/systems/islandJump';

const S = balance.world.surfaceY;
const W = balance.world.width;
const L = balance.land as typeof balance.land & { assist: IslandAssist; seaHop: boolean };
const islands = new TileIslands(balance.terrain.islands as IslandDef[], balance.terrain.islandShapes as Record<string, IslandShape>, W, S);
const DT = 1 / 60;

type Sp = { maxSpeed: number; sprintMultiplier: number; accel: number; drag: number; baseSize: number; turnSpeed: number };
const SP = species as unknown as Record<string, Sp>;

/** One try: returns how it ended ('land' = standing on an island). `assist` off = the rules before Jan 1. */
type LandHero = { gravity: number; walkSpeed: number; airSpeedMax: number; swimSpeedMul: number };
const HEROES = balance.heroes as unknown as Record<string, { land?: LandHero }>;

function tryJump(o: { hero: string; size: number; side: { side: number; dir: 1 | -1 }; gap: number; depth: number; aim: 'up' | 'diagonal'; assist: boolean }): string {
  const sp = SP[o.hero];
  const lh = HEROES[o.hero]?.land;
  const g = lh ? lh.gravity : L.gravity;
  const sf = Math.pow(o.size / sp.baseSize, balance.growth.speedExponent);
  const maxSpeed = sp.maxSpeed * sf * sp.sprintMultiplier * (lh ? lh.swimSpeedMul : 1);
  const accel = sp.accel * sf * 1.6;
  const turn = sp.turnSpeed * 0.9; // turnFactor shrinks a little with size
  const d = o.side.dir;
  // Coming up toward it: a diagonal swimmer starts as far out as it is deep, so it breaks the surface about `gap` from the
  // side (a player who swims under an island's lip has to back out first, as in the game).
  let x = o.side.side - d * (o.gap + o.size + (o.aim === 'diagonal' ? o.depth : 0));
  let y = S + o.depth;
  let vx = 0, vy = 0, heading = -Math.PI / 2;
  let jumpDir: 0 | 1 | -1 = 0, jumpCap = 0;
  const dirX = o.aim === 'up' ? 0 : d * Math.SQRT1_2, dirY = o.aim === 'up' ? -1 : -Math.SQRT1_2;
  const foot = o.size * 0.85;
  const half = Math.max(4, Math.min(o.size * 0.6, 32 * 0.9));
  const height = Math.min(foot * 2, 32 * 1.5);
  // In the water: turn, thrust, drag, soft cap, the surface push (Fish.swim); islands push out (resolveCircle).
  let t = 0;
  for (; t < 6; t += DT) {
    const target = Math.atan2(dirY, dirX);
    let diff = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
    diff = Math.max(-turn * DT, Math.min(turn * DT, diff));
    heading += diff;
    vx += Math.cos(heading) * accel * DT;
    vy += Math.sin(heading) * accel * DT;
    const k = Math.pow(sp.drag, DT * 60);
    vx *= k; vy *= k;
    const spd = Math.hypot(vx, vy);
    if (spd > maxSpeed) { const m = (spd + (maxSpeed - spd) * Math.min(1, 6 * DT)) / spd; vx *= m; vy *= m; }
    if (y - o.size < S + 4) vy += balance.surface.pushDown * DT;
    x += vx * DT; y += vy * DT;
    const push = islands.resolveCircle(x, y, o.size);
    if (push) { x = push.x; y = push.y; if (push.nx) vx = 0; if (push.ny) vy = Math.max(vy, 0); }
    if (y < S + o.size * 0.3) y = S + o.size * 0.3;
    // The leap (GameScene.checkLeap).
    if (o.assist && y - o.size <= S + 16 && dirY < -L.assist.minUp && vy < -L.assist.minRise) {
      const j = islandJump(islands, { x, feet: y + foot, half, height }, dirX > 0.2 ? 1 : dirX < -0.2 ? -1 : 0, S, g, L.assist);
      if (j) { vx = j.vx; vy = j.vy; jumpDir = Math.sign(j.vx) as 1 | -1; jumpCap = Math.abs(j.vx); break; }
    }
    // Out of range of any island: the ordinary leap (not what this test is about).
    if (o.assist && y - o.size <= S + 16 && !nearestSide(islands, x, half, 0, L.assist.range) && (vy < -L.jumpSpeed || lh)) return 'far';
    if (lh && y - o.size <= S + 8 && vy < 0) { vy = -(lh as LandHero & { exitJumpSpeed: number }).exitJumpSpeed; break; }
    if (!lh && y - o.size <= S + 16 && vy < -L.jumpSpeed) { vy = Math.max(-L.maxJumpSpeed, vy * 1.25); break; }
  }
  if (t >= 6) return 'no leap';
  // In the air (GameScene.updateOutOfWater): drag, steering toward the push, gravity, the block box, the ledge grab.
  let feet = y + foot;
  for (let a = 0; a < 4; a += DT) {
    vx *= Math.pow(0.99, DT * 60);
    if (Math.abs(dirX) > 0.3) { const want = Math.sign(dirX) * (lh ? lh.walkSpeed : L.crawlSpeed * 1.5); if (Math.sign(vx) !== Math.sign(want) || Math.abs(vx) < Math.abs(want)) vx += (want - vx) * Math.min(1, DT * 4); }
    // A land hero never drifts faster than airSpeedMax sideways, except on its island jump.
    if (lh) { const cap = Math.max(lh.airSpeedMax, a < 1.2 ? jumpCap : 0); vx = Math.max(-cap, Math.min(cap, vx)); }
    vy += g * DT;
    const m = islands.moveBox(x, feet, half, height, vx, vy, DT);
    x = m.x; feet = m.feet; vx = m.vx; vy = m.vy;
    // On the island jump, a bump against a lower step keeps the throw going once the feet clear it (GameScene.leapVx).
    if (a < 1.2 && jumpCap && m.bumped && vx === 0 && vy < 0) vx = jumpDir * jumpCap;
    if (m.landed) return 'land';
    // Which way to look for a ledge: the push, else the island jump's way (GameScene.leapDir), else where it drifts.
    const look = (Math.abs(dirX) > 0.3 ? Math.sign(dirX) : jumpDir || (vx < 0 ? -1 : 1)) as 1 | -1;
    if ((Math.abs(dirX) > 0.3 || m.bumped) && ledgeGrabAt(islands, x, feet, half, look, S, L.ledgeGrab)) return 'land';
    if (vy > 0 && feet - foot > S + 6) return 'water';
  }
  return 'stuck';
}

// Every island with a side at the waterline (not the mountain: it stands on the Trench roof, away from the sea's surface).
const sides = islands.list
  .filter((i) => i.shape !== 'mountain')
  .flatMap((i) => [
    { side: i.left, dir: 1 as const, name: `${i.shape}#${i.index} left` },
    { side: i.left + i.width, dir: -1 as const, name: `${i.shape}#${i.index} right` },
  ])
  // Two roof slabs of the Trench nearly touch the mountain's foot; a side whose neighbor blocks the water there is skipped.
  .filter((s) => islands.topAt(s.side - s.dir * 40) === null);
// Sea heroes differ only a little in speed; a fast and a slow one, plus the two who walk on land.
const heroes = ['mosa', 'hammerhead', 'raptor', 'elder_croc'];
const sizes = [15, 30, 50, 56];

function sweep(assist: boolean): { ok: number; all: number; fails: string[] } {
  let ok = 0, all = 0;
  const fails: string[] = [];
  for (const hero of heroes)
    for (const size of sizes)
      for (const side of sides)
        for (const gap of [10, 80, 180])
          for (const depth of [90, 260])
            for (const aim of ['up', 'diagonal'] as const) {
              const r = tryJump({ hero, size, side, gap, depth, aim, assist });
              if (r === 'far') continue;
              all++;
              if (r === 'land') ok++;
              else if (fails.length < 12) fails.push(`${hero} size ${size} ${side.name} gap ${gap} depth ${depth} ${aim}: ${r}`);
            }
  return { ok, all, fails };
}

describe('getting onto the islands (Jan 1, 2027)', () => {
  it('the rules before were the problem: most leaps next to an island never got onto it, almost none for a grown creature', () => {
    const before = sweep(false);
    // Measured Jan 1: well under half. Kept as a record of what the fix is for.
    expect(before.ok / before.all).toBeLessThan(0.5);
    let adults = 0, adultOk = 0;
    for (const hero of heroes) for (const side of sides.slice(0, 8)) for (const aim of ['up', 'diagonal'] as const) {
      adults++;
      if (tryJump({ hero, size: 50, side, gap: 80, depth: 260, aim, assist: false }) === 'land') adultOk++;
    }
    expect(adultOk / adults).toBeLessThan(0.2);
  }, 60000);

  it('now every sea hero, at every size, gets onto every island from beside it (straight up or up and toward it)', () => {
    const after = sweep(true);
    expect(`${after.all - after.ok} of ${after.all} failed`).toBe(`0 of ${after.all} failed`);
    expect(after.fails).toEqual([]);
    expect(after.ok).toBe(after.all);
    expect(after.all).toBeGreaterThan(1000);
  }, 60000);

  it('finds the nearest island side within range, in the direction you push (either side when you push straight up)', () => {
    const home = islands.list.find((i) => i.shape === 'home')!;
    expect(nearestSide(islands, home.left - 100, 10, 1, L.assist.range)?.side).toBe(home.left);
    expect(nearestSide(islands, home.left - 100, 10, 0, L.assist.range)?.dir).toBe(1);
    // Pushing away from it: no island that way within range.
    expect(nearestSide(islands, home.left - 100, 10, -1, L.assist.range)).toBeNull();
    // Too far: the ordinary leap.
    expect(nearestSide(islands, home.left - L.assist.range - 60, 10, 1, L.assist.range)).toBeNull();
    const right = home.left + home.width;
    expect(nearestSide(islands, right + 60, 10, -1, L.assist.range)?.side).toBe(right);
  });

  it('aims just over the first step and never faster than maxSpeed', () => {
    const home = islands.list.find((i) => i.shape === 'home')!;
    const j = islandJump(islands, { x: home.left - 60, feet: S + 90, half: 28, height: 48 }, 1, S, L.gravity, L.assist)!;
    expect(j).not.toBeNull();
    expect(j.top).toBe(S - 32); // the Home Island's edge step is one block above the water
    expect(j.vy).toBeLessThan(0);
    expect(j.vx).toBeGreaterThan(0);
    expect(Math.hypot(j.vx, j.vy)).toBeLessThanOrEqual(L.assist.maxSpeed * Math.SQRT2 + 1);
    // Apex: feet about clearance over the step.
    const apexFeet = S + 90 - (j.vy * j.vy) / (2 * L.gravity);
    expect(apexFeet).toBeLessThan(j.top);
    expect(apexFeet).toBeGreaterThan(j.top - L.assist.clearance - 40);
    // Open sea: nothing to aim at.
    expect(islandJump(islands, { x: 4500, feet: S + 60, half: 20, height: 40 }, 1, S, L.gravity, L.assist)).toBeNull();
  });

  it('a land hero is thrown by its own gravity, and its sideways speed is not capped during the island jump', () => {
    const home = islands.list.find((i) => i.shape === 'home')!;
    const raptor = HEROES.raptor.land!;
    const j = islandJump(islands, { x: home.left - 200, feet: S + 100, half: 28, height: 48 }, 1, S, raptor.gravity, L.assist)!;
    expect(j.vy).toBeLessThan(0);
    // Its apex is about clearance over the step under its own (stronger) gravity.
    expect(S + 100 - (j.vy * j.vy) / (2 * raptor.gravity)).toBeLessThan(j.top);
    expect(Math.abs(j.vx)).toBeGreaterThan(raptor.airSpeedMax);
  });
});
