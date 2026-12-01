// Testing options (Dec 1, Options > Testing): start a new run at a chosen level and place, open every region, never die, and
// show the developer buttons (GROW +1, TUNE) without the ?dev=1 link. Kept on the device (`ce.test`), for every player. Runs
// played with any of them on do not count toward records.

export interface TestSettings {
  /** Level a new run starts at (1 = normal). */
  startLevel: number;
  /** Region id a new run starts in ('' = the normal start). */
  region: string;
  /** Every gate between regions starts open. */
  openAll: boolean;
  /** Dying puts you back at full health instead. */
  noDeath: boolean;
  /** Show the GROW +1 and TUNE buttons in game. */
  devButtons: boolean;
}

const KEY = 'ce.test';
export const TEST_LEVELS = [1, 5, 10, 15, 20, 25, 30, 40, 50, 60];
const OFF: TestSettings = { startLevel: 1, region: '', openAll: false, noDeath: false, devButtons: false };

export function sanitizeTest(raw: unknown): TestSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TestSettings>;
  const lvl = Math.round(Number(r.startLevel));
  return {
    startLevel: Number.isFinite(lvl) ? Math.min(99, Math.max(1, lvl)) : 1,
    region: typeof r.region === 'string' ? r.region.slice(0, 20) : '',
    openAll: r.openAll === true,
    noDeath: r.noDeath === true,
    devButtons: r.devButtons === true,
  };
}

export function readTest(): TestSettings {
  try {
    return sanitizeTest(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return { ...OFF };
  }
}

export function writeTest(t: TestSettings): void {
  try {
    const s = sanitizeTest(t);
    if (testActive(s)) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: testing options last for this page only */
  }
}

/** Anything switched on? */
export function testActive(t: TestSettings = readTest()): boolean {
  return t.startLevel > 1 || !!t.region || t.openAll || t.noDeath || t.devButtons;
}

/** One line for the Options list: "Off" or what is on. */
export function testSummary(t: TestSettings, regionName: (id: string) => string): string {
  if (!testActive(t)) return 'Off. Start at any level or place to test';
  const parts: string[] = [];
  if (t.startLevel > 1) parts.push(`level ${t.startLevel}`);
  if (t.region) parts.push(regionName(t.region));
  if (t.openAll) parts.push('all regions open');
  if (t.noDeath) parts.push("can't die");
  if (t.devButtons) parts.push('dev buttons');
  return 'On: ' + parts.join(', ');
}
