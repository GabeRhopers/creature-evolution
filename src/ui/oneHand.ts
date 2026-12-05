/**
 * One-hand controls (Dec 5, beta): for a phone held in one hand (research: keep everything in the thumb's reach, fewer
 * controls; Hungry Shark steers by sliding a thumb from anywhere).
 *   - steer: put the thumb down ANYWHERE and slide (the stick appears under it)
 *   - eat: automatic when something is in reach (green ring swallows, orange ring bites)
 *   - sprint: slide past the edge of the stick
 *   - stage ability: a quick tap without sliding
 * Setting (Options > One-hand controls): 'auto' (default: on while a touch screen is held upright), 'on' or 'off'.
 */
export type OneHandMode = 'auto' | 'on' | 'off';
const KEY = 'ce.onehand';

export function readOneHand(): OneHandMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'on' || v === 'off' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function writeOneHand(m: OneHandMode): void {
  try {
    if (m === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
  } catch {
    /* private mode: stays auto */
  }
}

/** Is one-hand play on right now? (`auto`: a touch screen held upright.) */
export function oneHandOn(touch: boolean, width: number, height: number, mode: OneHandMode = readOneHand()): boolean {
  if (!touch || mode === 'off') return false;
  return mode === 'on' || height > width;
}

/** How far past the stick's edge a thumb goes before it sprints (as a multiple of the radius). */
export const SPRINT_PAST = 1.35;
/** A tap: down and up within this many ms, moving less than TAP_SLOP screen px. */
export const TAP_MS = 260;
export const TAP_SLOP = 14;

/** Decide a released touch was a tap (stage ability) rather than a slide. */
export function isTap(ms: number, moved: number): boolean {
  return ms <= TAP_MS && moved <= TAP_SLOP;
}

/** Which thumb plays one-handed (Options): 'left' mirrors the ability button to the left side. */
export type OneHandSide = 'right' | 'left';
const SIDE_KEY = 'ce.onehandside';

export function readOneHandSide(): OneHandSide {
  try {
    return localStorage.getItem(SIDE_KEY) === 'left' ? 'left' : 'right';
  } catch {
    return 'right';
  }
}

export function writeOneHandSide(s: OneHandSide): void {
  try {
    if (s === 'left') localStorage.setItem(SIDE_KEY, 'left');
    else localStorage.removeItem(SIDE_KEY);
  } catch {
    /* private mode */
  }
}
