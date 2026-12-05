import { describe, expect, it, beforeEach } from 'vitest';
import { isTap, oneHandOn, readOneHand, writeOneHand } from '../src/ui/oneHand';

// Node has no localStorage: a tiny stand-in.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

describe('one-hand controls', () => {
  beforeEach(() => localStorage.clear());
  it('auto: on for a touch screen held upright only', () => {
    expect(oneHandOn(true, 390, 844, 'auto')).toBe(true);
    expect(oneHandOn(true, 844, 390, 'auto')).toBe(false);
    expect(oneHandOn(false, 390, 844, 'auto')).toBe(false);
  });
  it('on and off override the screen, never without touch', () => {
    expect(oneHandOn(true, 844, 390, 'on')).toBe(true);
    expect(oneHandOn(true, 390, 844, 'off')).toBe(false);
    expect(oneHandOn(false, 390, 844, 'on')).toBe(false);
  });
  it('the setting is kept, auto by default', () => {
    expect(readOneHand()).toBe('auto');
    writeOneHand('on');
    expect(readOneHand()).toBe('on');
    writeOneHand('auto');
    expect(readOneHand()).toBe('auto');
  });
  it('a quick, still touch is a tap; a slide or a hold is not', () => {
    expect(isTap(120, 4)).toBe(true);
    expect(isTap(120, 40)).toBe(false);
    expect(isTap(600, 2)).toBe(false);
  });
});
