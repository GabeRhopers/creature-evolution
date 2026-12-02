import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, earned, sanitizeAchievements, type RunFacts } from '../src/systems/achievements';

const base: RunFacts = { hero: 'crocodile', level: 1, plankton: 0, fish: 0, kills: 0, runTime: 0, crabLevel: 0, bossesBeaten: [], regions: ['coral'], deepest: 'shallows', landed: false, nested: false, night: false, landHero: false };

describe('achievements (Nov 30)', () => {
  it('a fresh run has none; each fact earns its own', () => {
    expect(earned(base)).toEqual([]);
    expect(earned({ ...base, fish: 1 })).toEqual(['first_fish']);
    expect(earned({ ...base, level: 12 })).toEqual(expect.arrayContaining(['level_5', 'level_10']));
    expect(earned({ ...base, deepest: 'deep' })).toEqual(expect.arrayContaining(['reef', 'deep']));
    expect(earned({ ...base, regions: ['coral', 'swamp', 'sargasso', 'volcano', 'trench', 'kelp', 'ice'] })).toEqual(expect.arrayContaining(['swamp', 'explorer']));
    expect(earned({ ...base, nested: true, landed: true, landHero: true })).toEqual(expect.arrayContaining(['nest', 'land', 'raptor']));
    expect(earned({ ...base, bossesBeaten: ['electric_eel'], crabLevel: 10 })).toEqual(expect.arrayContaining(['eel', 'crab']));
  });
  it('ids are unique and every achievement can be earned', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const all: RunFacts = { hero: 'raptor', level: 60, plankton: 500, fish: 80, kills: 30, runTime: 900, crabLevel: 50, bossesBeaten: ['electric_eel', 'kraken', 'old_orca', 'summit'], regions: ['coral', 'swamp', 'sargasso', 'volcano', 'trench', 'kelp', 'ice'], deepest: 'deep', landed: true, nested: true, night: true, landHero: true };
    expect(earned(all).length).toBe(ACHIEVEMENTS.length);
  });
  it('saved lists keep only known ids with a real time', () => {
    expect(sanitizeAchievements({ nest: 123, nope: 5, crab: 'x', reef: -1 })).toEqual({ nest: 123 });
    expect(sanitizeAchievements(null)).toEqual({});
  });
});
