import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { BALANCE, HEROES, SPECIES, heroStages } from '../src/data';
import { decodeFrame, poseMap, type StudioProject } from '../src/skins';

const seed = (stage: string) => JSON.parse(fs.readFileSync(`public/studio/seeds/hammerhead-${stage}.json`, 'utf8')) as StudioProject;

describe('the Great Hammerhead (Dec 28, Rhopers\' strips)', () => {
  it('is the eighth hero, with Dart, Electric Pulse and Feeding Frenzy', () => {
    expect(HEROES.map((h) => h.id).at(-1)).toBe('hammerhead');
    expect(SPECIES.hammerhead.displayName).toBe('Great Hammerhead');
    const st = heroStages('hammerhead');
    expect(st.map((s) => s.skin)).toEqual(['hammerhead-hatchling', 'hammerhead-juvenile', 'hammerhead-adult']);
    expect(st.map((s) => s.ability)).toEqual(['dart', 'shock', 'frenzy']);
  });
  it('Electric Pulse is a wider, longer-stunning Tail Slam with less damage', () => {
    const { shock, slam } = BALANCE.abilities;
    expect(shock.label).toBe('SHOCK');
    expect(shock.radiusMul).toBeGreaterThan(slam.radiusMul);
    expect(shock.stunSeconds).toBeGreaterThan(slam.stunSeconds);
    expect(shock.damageMul).toBeLessThan(slam.damageMul);
  });
  it('the hatchling is still in its egg, the free shark has the electric special and the juvenile the hatch', () => {
    const h = seed('hatchling'), j = seed('juvenile'), a = seed('adult');
    const white = h.palette.indexOf('#ffffff');
    for (const pose of h.poses) for (const f of pose.frames) expect(decodeFrame(f, h.w * h.h).includes(white)).toBe(true);
    for (const p of [j, a]) {
      const m = poseMap(p);
      expect(m.swim).toHaveLength(5);
      expect(m.idle).toHaveLength(5);
      expect(m.special).toHaveLength(5);
      expect(m.biteOpen).toBe(1);
    }
    expect(poseMap(j).hatch).toHaveLength(5);
    expect(poseMap(a).hatch).toHaveLength(0);
    expect(poseMap(h).special).toHaveLength(0);
  });
});
