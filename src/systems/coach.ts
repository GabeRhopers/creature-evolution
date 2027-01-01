// The first minutes (MVP step 2): a coach that teaches by doing. One short line at a time, near the top of the screen,
// that moves on as soon as the player has done it: swim, eat plankton, swallow a fish (green ring), bite a big one
// (orange ring), level up. After that, two tips appear once, only when they matter: a full stomach, and being hunted.
// Each player sees the steps once (settings.coachDone); "Show tips again" in Options brings them back.
// Pure: GameScene facts in, the line to show out (tests/coach.test.ts).

export interface CoachFacts {
  /** Pixels swum this run. */
  moved: number;
  plankton: number;
  fish: number;
  /** The player's bites this run. */
  bites: number;
  level: number;
  /** Stomach fullness 0..1. */
  stomach: number;
  hunted: boolean;
  /** Playing on a touch screen (else keyboard and mouse, or a controller). */
  touch: boolean;
  pad: boolean;
  /** One-hand controls (src/ui/oneHand.ts): slide anywhere to swim, eating is automatic. */
  oneHand?: boolean;
  /** A land hero (walks on islands; the touch control is a D-pad). */
  land?: boolean;
  /** The player is in the water now (a land hero holding its breath). */
  inWater?: boolean;
  /** At the surface next to an island it can jump onto (Jan 1, 2027). */
  nearIsland?: boolean;
  /** The hero jumps out of the water with a push up, no sprint (the land heroes, the Elder Croc too). */
  jumper?: boolean;
}

export interface CoachStep {
  id: string;
  text: (f: CoachFacts) => string;
  done: (f: CoachFacts) => boolean;
}

const eat = (f: CoachFacts) => (f.pad ? 'press A' : f.touch ? 'tap EAT' : 'press Space');
const bite = (f: CoachFacts) => (f.pad ? 'press A to bite it' : f.touch ? 'tap EAT to bite it' : 'press Space to bite it');
const hold = (f: CoachFacts) => (f.pad ? 'hold A' : f.touch ? 'hold EAT' : 'hold Space');
export const COACH_STEPS: CoachStep[] = [
  { id: 'swim', text: (f) => (f.land ? (f.pad ? 'Walk with the left stick, up to jump' : f.oneHand ? 'Put your thumb anywhere: slide sideways to walk, up to jump' : f.touch ? 'Walk with the arrows on the left, up to jump' : 'Walk with the arrow keys, up to jump') : f.pad ? 'Swim with the left stick' : f.oneHand ? 'Put your thumb anywhere and slide to swim' : f.touch ? 'Use the joystick on the left to swim' : 'Swim with the arrow keys or WASD'), done: (f) => f.moved >= 400 },
  // Land heroes start on an island with no plankton (beta step 3, Dec 11): they skip this step.
  { id: 'plankton', text: () => 'Swim through the glowing dots to eat plankton', done: (f) => !!f.land || f.plankton >= 5 },
  // On land, eating a small animal counts as a fish (LandLifeSystem -> host.eat) and is a bite, so it also skips 'bite'.
  { id: 'swallow', text: (f) => (f.land ? (f.oneHand ? 'Walk up to a small animal and you bite it' : `Walk up to a small animal and ${bite(f)}`) : f.oneHand ? 'A GREEN ring means you can swallow it: get close and you eat it' : `A GREEN ring means you can swallow it: swim close and ${eat(f)}`), done: (f) => f.fish >= 1 },
  // Bites (Nov 27): pressing opens the jaws, letting go snaps them shut; holding longer bites harder.
  { id: 'bite', text: (f) => (f.oneHand ? 'An ORANGE ring means too big to swallow: go right up to it and you bite' : `An ORANGE ring means too big to swallow: ${hold(f)} to open wide, let go to bite`), done: (f) => f.bites >= 1 },
  { id: 'grow', text: () => 'Keep eating to fill the star bar and level up', done: (f) => f.level >= 2 },
];
/** Shown for a moment when the steps are done. */
export const COACH_DONE_TEXT = 'Nice! Keep growing. At level 10 the Checkpoint Crab waits';

/**
 * The line shown while the Fisher Ape's hook pulls the hero up (beta UX bundle, Dec 11): until now only "HOOKED!"
 * popped up, with no word on how to get free (EAT bites the line; sprinting for breakSprintSeconds also frees you;
 * one-hand play has no EAT button, so it says to slide far).
 */
export function hookedHint(f: Pick<CoachFacts, 'touch' | 'pad' | 'oneHand'>): string {
  if (f.oneHand) return 'HOOKED! Slide far past the ring to sprint free';
  if (f.pad) return 'HOOKED! Press A to bite the line, or sprint free';
  if (f.touch) return 'HOOKED! Tap EAT to bite the line, or SPRINT free';
  return 'HOOKED! Press Space to bite the line, or Shift to sprint free';
}

export interface CoachTip {
  id: string;
  text: (f: CoachFacts) => string;
  when: (f: CoachFacts) => boolean;
}
export const COACH_TIPS: CoachTip[] = [
  { id: 'stomach', text: () => 'Your stomach is full: slow down and rest to digest', when: (f) => f.stomach >= 0.9 },
  { id: 'hunted', text: (f) => (f.land && !f.inWater ? 'Something is hunting you! Run away or jump to safety' : 'Something is hunting you! Swim away or hide in kelp'), when: (f) => f.hunted },
  // A land hero's first swim: its air runs out (beta step 3, Dec 11).
  { id: 'air', text: () => 'In the sea you hold your breath: get back on land or find bubbles before your air runs out', when: (f) => !!f.land && !!f.inWater },
  // Getting onto the islands (Jan 1, 2027): nothing said how. Shown once, the first time you swim up beside one.
  { id: 'island', text: (f) => islandHint(f), when: (f) => !!f.nearIsland },
];

/** How to jump onto an island from the water, for the controls in use. */
export function islandHint(f: Pick<CoachFacts, 'touch' | 'pad' | 'oneHand' | 'jumper'>): string {
  if (f.jumper) return f.oneHand ? 'Next to an island: slide up to jump onto it' : 'Next to an island: push up at the surface to jump onto it';
  if (f.oneHand) return 'Next to an island: slide up past the ring to jump onto it';
  if (f.pad) return 'Next to an island: hold sprint and swim up to jump onto it';
  if (f.touch) return 'Next to an island: hold SPRINT and swim up to jump onto it';
  return 'Next to an island: hold Shift and swim up to jump onto it';
}

export interface CoachState {
  /** Index of the current step (COACH_STEPS.length = all done). */
  step: number;
  /** Seconds left on the "done" line. */
  doneFor: number;
  tipsSeen: string[];
  /** The tip showing now and its seconds left. */
  tip: { id: string; left: number } | null;
}
export const TIP_SECONDS = 5;
export const DONE_SECONDS = 4;

export function newCoach(coachDone: boolean, tipsSeen: string[] = []): CoachState {
  return { step: coachDone ? COACH_STEPS.length : 0, doneFor: 0, tipsSeen: [...tipsSeen], tip: null };
}

/**
 * Advance the coach by `dt` seconds. Returns the line to show ('' = nothing) and what changed for saving.
 * Steps go in order but can complete together (eating a fish early skips ahead); tips wait for the steps.
 */
export function stepCoach(s: CoachState, f: CoachFacts, dt: number): { text: string; finished: boolean; tipSeen: string | null } {
  let finished = false;
  let tipSeen: string | null = null;
  if (s.step < COACH_STEPS.length) {
    while (s.step < COACH_STEPS.length && COACH_STEPS[s.step].done(f)) s.step++;
    if (s.step === COACH_STEPS.length) {
      finished = true;
      s.doneFor = DONE_SECONDS;
    } else return { text: COACH_STEPS[s.step].text(f), finished, tipSeen };
  }
  if (s.doneFor > 0) {
    s.doneFor -= dt;
    return { text: COACH_DONE_TEXT, finished, tipSeen };
  }
  if (s.tip) {
    s.tip.left -= dt;
    if (s.tip.left > 0) return { text: COACH_TIPS.find((t) => t.id === s.tip!.id)!.text(f), finished, tipSeen };
    s.tip = null;
  }
  const next = COACH_TIPS.find((t) => !s.tipsSeen.includes(t.id) && t.when(f));
  if (next) {
    s.tipsSeen.push(next.id);
    s.tip = { id: next.id, left: TIP_SECONDS };
    tipSeen = next.id;
    return { text: next.text(f), finished, tipSeen };
  }
  return { text: '', finished, tipSeen };
}
