import { describe, expect, it } from 'vitest';
import { COACH_DONE_TEXT, COACH_STEPS, hookedHint, newCoach, stepCoach, type CoachFacts } from '../src/systems/coach';

const F = (o: Partial<CoachFacts> = {}): CoachFacts => ({ moved: 0, plankton: 0, fish: 0, bites: 0, level: 1, stomach: 0, hunted: false, touch: true, pad: false, ...o });

describe('first minutes coach', () => {
  it('teaches one thing at a time, in order, for touch screens', () => {
    const s = newCoach(false);
    expect(stepCoach(s, F(), 0.25).text).toBe('Use the joystick on the left to swim');
    expect(stepCoach(s, F({ moved: 500 }), 0.25).text).toMatch(/glowing dots/);
    expect(stepCoach(s, F({ moved: 500, plankton: 5 }), 0.25).text).toMatch(/GREEN ring.*tap EAT/);
    expect(stepCoach(s, F({ moved: 500, plankton: 5, fish: 1 }), 0.25).text).toMatch(/ORANGE ring.*hold EAT.*let go/);
    expect(stepCoach(s, F({ moved: 500, plankton: 5, fish: 1, bites: 1 }), 0.25).text).toMatch(/level up/);
    const end = stepCoach(s, F({ moved: 500, plankton: 5, fish: 1, bites: 1, level: 2 }), 0.25);
    expect(end).toEqual({ text: COACH_DONE_TEXT, finished: true, tipSeen: null });
  });
  it('speaks the player\'s controls', () => {
    expect(stepCoach(newCoach(false), F({ touch: false }), 0).text).toMatch(/arrow keys/);
    expect(stepCoach(newCoach(false), F({ pad: true }), 0).text).toMatch(/left stick/);
    const s = newCoach(false);
    expect(stepCoach(s, F({ moved: 999, plankton: 9, touch: false }), 0).text).toMatch(/press Space/);
  });
  it('skips steps the player already did', () => {
    const s = newCoach(false);
    expect(stepCoach(s, F({ moved: 999, plankton: 9, fish: 2 }), 0.25).text).toMatch(/ORANGE/);
  });
  it('the done line shows for a few seconds, then nothing', () => {
    const s = newCoach(false);
    const all = F({ moved: 999, plankton: 9, fish: 2, bites: 3, level: 3 });
    expect(stepCoach(s, all, 0.25).finished).toBe(true);
    for (let i = 0; i < 20; i++) stepCoach(s, all, 0.25);
    expect(stepCoach(s, all, 0.25).text).toBe('');
  });
  it('players who finished see no steps, only each tip once, when it matters', () => {
    const s = newCoach(true);
    expect(stepCoach(s, F(), 0.25).text).toBe('');
    const r = stepCoach(s, F({ stomach: 0.95 }), 0.25);
    expect(r.text).toMatch(/stomach is full/);
    expect(r.tipSeen).toBe('stomach');
    for (let i = 0; i < 30; i++) stepCoach(s, F({ stomach: 0.95 }), 0.25);
    expect(stepCoach(s, F({ stomach: 0.95 }), 0.25).text).toBe('');
    expect(stepCoach(s, F({ hunted: true }), 0.25).text).toMatch(/hunting you/);
  });
  // Beta step 3 (Dec 11): a brand-new player who picks a land hero starts on an island, with no plankton there.
  it('land heroes learn to walk, eat a small animal and level up (no plankton step)', () => {
    const s = newCoach(false);
    const L = (o: Partial<CoachFacts> = {}) => F({ land: true, ...o });
    expect(stepCoach(s, L(), 0.25).text).toMatch(/arrows on the left, up to jump/);
    expect(stepCoach(s, L({ moved: 500 }), 0.25).text).toBe('Walk up to a small animal and tap EAT to bite it');
    // eating an animal on land counts as a fish and a bite: straight to levelling up
    expect(stepCoach(s, L({ moved: 500, fish: 1, bites: 1 }), 0.25).text).toMatch(/level up/);
    expect(stepCoach(s, L({ moved: 500, fish: 1, bites: 1, level: 2 }), 0.25).finished).toBe(true);
  });
  it('land heroes: the words follow the controls', () => {
    const at = (o: Partial<CoachFacts>) => stepCoach(newCoach(false), F({ land: true, moved: 500, ...o }), 0).text;
    expect(at({ touch: false })).toBe('Walk up to a small animal and press Space to bite it');
    expect(at({ pad: true })).toBe('Walk up to a small animal and press A to bite it');
    expect(at({ oneHand: true })).toBe('Walk up to a small animal and you bite it');
  });
  it('a land hero in the sea is told about its air once; the hunted tip fits where it is', () => {
    const s = newCoach(true);
    const r = stepCoach(s, F({ land: true, inWater: true }), 0.25);
    expect(r.tipSeen).toBe('air');
    expect(r.text).toMatch(/hold your breath/);
    expect(newCoach(true).tipsSeen).toEqual([]);
    expect(stepCoach(newCoach(true), F({ inWater: true }), 0.25).text).toBe(''); // sea creatures never see it
    expect(stepCoach(newCoach(true), F({ land: true, hunted: true }), 0.25).text).toMatch(/Run away/);
    expect(stepCoach(newCoach(true), F({ land: true, inWater: true, hunted: true }), 0.25).text).toMatch(/Swim away/);
  });
  it('hooked by the Fisher Ape: says how to get free, in the player\'s controls', () => {
    expect(hookedHint({ touch: false, pad: false })).toMatch(/Space to bite the line.*Shift to sprint/);
    expect(hookedHint({ touch: true, pad: false })).toMatch(/Tap EAT.*SPRINT/);
    expect(hookedHint({ touch: false, pad: true })).toMatch(/Press A/);
    // one hand has no EAT button: only sprinting frees you
    expect(hookedHint({ touch: true, pad: false, oneHand: true })).toMatch(/Slide far.*sprint free/);
    expect(hookedHint({ touch: true, pad: false, oneHand: true })).not.toMatch(/EAT/);
  });
  it('tips wait until the steps are done', () => {
    const s = newCoach(false, []);
    expect(stepCoach(s, F({ hunted: true }), 0.25).text).toBe(COACH_STEPS[0].text(F()));
  });
});

describe('the island tip (Jan 1, 2027)', () => {
  it('says how to jump onto an island, once, for the controls in use', async () => {
    const { islandHint } = await import('../src/systems/coach');
    expect(islandHint({ touch: true })).toContain('SPRINT');
    expect(islandHint({})).toContain('Shift');
    expect(islandHint({ pad: true })).toContain('sprint');
    expect(islandHint({ oneHand: true })).toContain('past the ring');
    expect(islandHint({ jumper: true, touch: true })).toContain('push up');
    const s = newCoach(true);
    const f = { moved: 0, plankton: 0, fish: 0, bites: 0, level: 5, stomach: 0, hunted: false, touch: true, pad: false, nearIsland: true };
    expect(stepCoach(s, f, 0.25).text).toBe(islandHint(f));
    expect(s.tipsSeen).toContain('island');
    // Seen once: not again after it fades.
    stepCoach(s, f, 10);
    expect(stepCoach(s, f, 0.25).text).toBe('');
  });
});
