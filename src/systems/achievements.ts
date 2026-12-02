// Achievements (Rhopers, Nov 30): things worth celebrating, earned once per player and shown in the Nest.
// Pure: GameScene builds a RunFacts snapshot each second and asks which achievements it satisfies (`earned`);
// the menu keeps what each player has (profile.achievements: id -> time earned) and shows a banner for new ones.

export interface RunFacts {
  hero: string;
  level: number;
  plankton: number;
  fish: number;
  kills: number;
  /** Seconds played this run. */
  runTime: number;
  /** Level of the last Checkpoint Crab beaten (0 = none). */
  crabLevel: number;
  bossesBeaten: string[];
  /** Region ids visited this run. */
  regions: string[];
  /** Deepest depth band reached this run: 'shallows' | 'reef' | 'deep'. */
  deepest: string;
  /** Stood on an island this run. */
  landed: boolean;
  /** Rested in the Nest this run. */
  nested: boolean;
  /** Saw a night through this run. */
  night: boolean;
  /** Is the hero a land hero. */
  landHero: boolean;
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  /** Small pixel-ish symbol shown on the badge (plain text, no emoji). */
  icon: string;
  test: (f: RunFacts) => boolean;
}

const DEPTH = ['shallows', 'reef', 'deep'];
const deeper = (f: RunFacts, band: string) => DEPTH.indexOf(f.deepest) >= DEPTH.indexOf(band);

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_fish', name: 'First Gulp', desc: 'Swallow your first fish.', icon: '1', test: (f) => f.fish >= 1 },
  { id: 'plankton_100', name: 'Plankton Party', desc: 'Eat 100 bits of plankton in one run.', icon: 'P', test: (f) => f.plankton >= 100 },
  { id: 'fish_50', name: 'Big Appetite', desc: 'Swallow 50 fish in one run.', icon: 'F', test: (f) => f.fish >= 50 },
  { id: 'kills_10', name: 'Top of the Bite', desc: 'Defeat 10 creatures in one run.', icon: 'K', test: (f) => f.kills >= 10 },
  { id: 'level_5', name: 'Growing Up', desc: 'Reach level 5.', icon: '5', test: (f) => f.level >= 5 },
  { id: 'level_10', name: 'Juvenile', desc: 'Reach level 10.', icon: '10', test: (f) => f.level >= 10 },
  { id: 'level_20', name: 'Tide Rider', desc: 'Reach level 20.', icon: '20', test: (f) => f.level >= 20 },
  { id: 'level_30', name: 'Full Grown', desc: 'Reach level 30, the adult stage.', icon: '30', test: (f) => f.level >= 30 },
  { id: 'level_50', name: 'Legend of the Sea', desc: 'Reach level 50.', icon: 'L', test: (f) => f.level >= 50 },
  { id: 'crab', name: 'Crab Cracker', desc: 'Beat a Checkpoint Crab.', icon: 'C', test: (f) => f.crabLevel >= 10 },
  { id: 'eel', name: 'Shock Proof', desc: 'Beat the Electric Eel in the Coral Cave.', icon: 'E', test: (f) => f.bossesBeaten.includes('electric_eel') },
  { id: 'kraken', name: 'Ink Proof', desc: 'Beat The Kraken in the Lava Grotto.', icon: 'K', test: (f) => f.bossesBeaten.includes('kraken') },
  { id: 'orca', name: 'Thick Skin', desc: 'Beat Old Orca in the Orca Hall.', icon: 'O', test: (f) => f.bossesBeaten.includes('old_orca') },
  { id: 'summit', name: 'King of the Mountain', desc: 'Reach the top of the Trench Mountain.', icon: 'M', test: (f) => f.bossesBeaten.includes('summit') },
  { id: 'reef', name: 'Into the Reef', desc: 'Swim down into the Reef.', icon: 'R', test: (f) => deeper(f, 'reef') },
  { id: 'deep', name: 'The Deep', desc: 'Swim down into the Deep.', icon: 'D', test: (f) => deeper(f, 'deep') },
  { id: 'swamp', name: 'Through the Roots', desc: 'Reach the Mangrove Swamp.', icon: 'S', test: (f) => f.regions.includes('swamp') },
  { id: 'explorer', name: 'Explorer', desc: 'Visit all seven regions in one run.', icon: '7', test: (f) => f.regions.length >= 7 },
  { id: 'land', name: 'Dry Feet', desc: 'Stand on an island.', icon: 'I', test: (f) => f.landed },
  { id: 'nest', name: 'Home Sweet Nest', desc: 'Rest in the Nest.', icon: 'N', test: (f) => f.nested },
  { id: 'night', name: 'Night Swimmer', desc: 'Make it through a night.', icon: 'M', test: (f) => f.night },
  { id: 'ten_minutes', name: 'Survivor', desc: 'Play one run for 10 minutes.', icon: 'T', test: (f) => f.runTime >= 600 },
  { id: 'raptor', name: 'Land and Sea', desc: 'Play a run with a land creature.', icon: 'A', test: (f) => f.landHero },
];

/** The ids of every achievement these facts satisfy. */
export function earned(f: RunFacts): string[] {
  return ACHIEVEMENTS.filter((a) => {
    try {
      return a.test(f);
    } catch {
      return false;
    }
  }).map((a) => a.id);
}

/** Keep only known ids with a sane time (the saved list, checked). */
export function sanitizeAchievements(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, t] of Object.entries(raw as Record<string, unknown>))
    if (ACHIEVEMENTS.some((a) => a.id === id) && typeof t === 'number' && Number.isFinite(t) && t > 0) out[id] = t;
  return out;
}
