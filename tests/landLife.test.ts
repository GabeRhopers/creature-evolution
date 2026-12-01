import { describe, expect, it } from 'vitest';
import { airSpotAt, airSpots, critterStep, crittersFor, fighterStep, hostilesFor, kindsFor, walkSpans, type LandLifeConfig } from '../src/systems/landLife';
import { buildIsland, TILE } from '../src/systems/tileIslands';
import { BALANCE } from '../src/data';

const cfg = BALANCE.landLife as unknown as LandLifeConfig;
const shapes = { t: { rows: ['..##......', '########..', '##########'], water: 2 } };
const isl = buildIsland({ x: 1000, shape: 't', style: 'sand' }, 0, shapes, 288);

describe('land life', () => {
  it('finds flat block tops above the water', () => {
    const spans = walkSpans(isl, TILE);
    expect(spans.length).toBe(3);
    // Columns 0-1 and 4-7 top at row 1; columns 2-3 top at row 0; columns 8-9 are under water (row 2): none.
    const ys = spans.map((s) => s.y);
    expect(Math.min(...ys)).toBe(isl.top);
    expect(spans.every((s) => s.x1 > s.x0)).toBe(true);
  });
  it('gives critters to long enough runs only, and kinds by style', () => {
    expect(crittersFor({ island: 0, style: 'sand', x0: 0, x1: TILE * 2, y: 0 }, cfg, TILE)).toBe(0);
    expect(crittersFor({ island: 0, style: 'sand', x0: 0, x1: TILE * 40, y: 0 }, cfg, TILE)).toBe(cfg.maxPerSpan);
    expect(kindsFor('iceberg', cfg)).toEqual(['penguin']);
    expect(kindsFor('sand', cfg)).toContain('chicken');
  });
  it('runs from a hunter and never leaves its run', () => {
    const span = { island: 0, style: 'sand', x0: 0, x1: 400, y: 100 };
    const k = cfg.kinds.chicken;
    let s = { x: 200, dir: 1, t: 1, moving: false, fleeing: false };
    s = critterStep(s, span, k, cfg, { x: 150, y: 100 }, 0.1, () => 0.5);
    expect(s.fleeing).toBe(true);
    expect(s.x).toBeGreaterThan(200);
    for (let i = 0; i < 200; i++) s = critterStep(s, span, k, cfg, { x: 150, y: 100 }, 0.1, () => 0.5);
    expect(s.x).toBeGreaterThanOrEqual(k.radius);
    expect(s.x).toBeLessThanOrEqual(400 - k.radius);
  });
  it('puts air spots in open water across the sea', () => {
    const spots = airSpots(15000, 288, 5900, cfg.air, (x, y) => y > 5000);
    expect(spots.length).toBe(10);
    expect(spots.every((s) => s.y < 5000 && s.y > 288)).toBe(true);
    expect(airSpotAt(spots, spots[0].x + 10, spots[0].y, cfg.air.radius)).toBe(spots[0]);
    expect(airSpotAt(spots, spots[0].x + 500, spots[0].y, cfg.air.radius)).toBeNull();
  });
});

describe('land fighters', () => {
  const span = { island: 0, style: 'sand', x0: 0, x1: TILE * 12, y: 100 };
  const boar = cfg.kinds.boar;
  it('live only on long runs of their style', () => {
    expect(hostilesFor(span, cfg, TILE)).toContain('boar');
    expect(hostilesFor({ ...span, x1: TILE * 3 }, cfg, TILE)).toEqual([]);
    expect(kindsFor('sand', cfg)).not.toContain('boar');
  });
  it('snorts, then charges a hunter on its run, then rests', () => {
    let st = fighterStep('idle', 0, 200, span, boar, { x: 100, y: 100, onLand: true }, 0.1);
    expect(st.mode).toBe('windup');
    st = fighterStep(st.mode, 0, 200, span, boar, { x: 100, y: 100, onLand: true }, 1);
    expect(st.mode).toBe('charge');
    st = fighterStep('charge', 1, 200, span, boar, { x: 100, y: 100, onLand: true }, 0.1);
    expect(st.move).toBeLessThan(0);
    // A hunter in the water is left alone.
    expect(fighterStep('idle', 0, 200, span, boar, { x: 100, y: 100, onLand: false }, 0.1).mode).toBe('idle');
  });
});
