/**
 * Who may eat whom (Jan 2, 2027: no more cannibalism). Pure, so it can be tested without Phaser; `Brain` uses it.
 *
 * A fish never hunts or swallows its own kind, even when starving, unless its species is marked `cannibal`
 * in species.json (only the giant octopus, which really eats other octopuses). Friends (the green turtle) are
 * never eaten. Otherwise the diet decides: a tier (`tier2`) or one species by id (the turtle eats the man o' war);
 * a desperate fish eats anything else it can catch.
 */
export interface DietSpecies {
  id: string;
  tier: number;
  diet: string[];
  friendly?: boolean;
  cannibal?: boolean;
}

/** True if `eater` and `prey` are the same species and that species leaves its own kind alone. */
export function sparesOwnKind(eater: DietSpecies, prey: DietSpecies): boolean {
  return eater.id === prey.id && !eater.cannibal;
}

/** May a fish of species `eater` hunt a fish of species `prey`? */
export function mayEat(eater: DietSpecies, prey: DietSpecies, desperate = false): boolean {
  if (prey.friendly) return false;
  if (sparesOwnKind(eater, prey)) return false;
  if (desperate) return true;
  return eater.diet.includes(`tier${prey.tier}`) || eater.diet.includes(prey.id);
}
