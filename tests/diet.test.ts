import { describe, expect, it } from 'vitest';
import { SPECIES } from '../src/data';
import { mayEat, sparesOwnKind } from '../src/systems/diet';
import { deathRemainsOf } from '../src/systems/remains';

const all = Object.values(SPECIES);

describe('no cannibalism (Jan 2, 2027)', () => {
  it('only the giant octopus is a cannibal', () => {
    expect(all.filter((s) => s.cannibal).map((s) => s.id)).toEqual(['giant_octopus']);
  });

  it('no other species hunts its own kind, even when starving', () => {
    for (const s of all) {
      if (s.cannibal) continue;
      expect(mayEat(s, s, false), s.id).toBe(false);
      expect(mayEat(s, s, true), `${s.id} desperate`).toBe(false);
      expect(sparesOwnKind(s, s)).toBe(true);
    }
  });

  it('species whose diet covered their own tier used to eat each other; now they do not', () => {
    const were = all.filter((s) => s.diet.includes(`tier${s.tier}`)).map((s) => s.id);
    expect(were).toEqual(expect.arrayContaining(['barracuda', 'man_o_war', 'viperfish', 'gulper_eel', 'sea_lion', 'giant_octopus']));
    for (const id of were) expect(mayEat(SPECIES[id], SPECIES[id]), id).toBe(id === 'giant_octopus');
  });

  it('other diets are unchanged', () => {
    expect(mayEat(SPECIES.barracuda, SPECIES.mahi_mahi)).toBe(true); // tier3 eats tier3 of another species
    expect(mayEat(SPECIES.green_turtle, SPECIES.man_o_war)).toBe(true); // diet by species id
    expect(mayEat(SPECIES.great_white, SPECIES.green_turtle, true)).toBe(false); // friends are never eaten
    expect(mayEat(SPECIES.blue_tang, SPECIES.lanternfish)).toBe(false);
    expect(mayEat(SPECIES.blue_tang, SPECIES.lanternfish, true)).toBe(true); // desperate eats other kinds
  });
});

describe('death remains (Jan 2, 2027: the man o\' war bone)', () => {
  it('a pixel look with a dead pose leaves its own pixel skeleton', () => {
    expect(deathRemainsOf({ deadFrame: 'look_x_5', pixelLook: true, rest: false, player: false, upright: false })).toBe('skeleton');
  });
  it('a pixel look with no dead pose sinks as its own body, never the big atlas bone', () => {
    expect(deathRemainsOf({ pixelLook: true, rest: false, player: false, upright: false })).toBe('body');
  });
  it('only old atlas art gets the atlas bone', () => {
    expect(deathRemainsOf({ pixelLook: false, rest: false, player: false, upright: false })).toBe('atlasBone');
  });
  it('every species with a look either has a dead pose or sinks as its body', async () => {
    const fs = await import('node:fs');
    const missing: string[] = [];
    for (const s of all) {
      if (!s.look) continue;
      const p = JSON.parse(fs.readFileSync(`public/studio/seeds/${s.look}.json`, 'utf8'));
      const dead = p.poses.some((x: { name: string; frames: string[] }) => x.name.toLowerCase() === 'dead' && x.frames.some((f) => /[^.]/.test(f)));
      const kind = deathRemainsOf({ deadFrame: dead ? 'd' : undefined, pixelLook: true, rest: false, player: false, upright: !!s.upright });
      expect(kind, s.id).not.toBe('atlasBone');
      if (!dead) missing.push(s.id);
    }
    expect(missing).toEqual(expect.arrayContaining(['man_o_war']));
  });
});
