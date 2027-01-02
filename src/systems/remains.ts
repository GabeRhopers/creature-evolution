/**
 * What a creature leaves behind when it dies (GameScene.spawnSkeleton). Pure, so it can be tested.
 *
 * - `skeleton`: its pixel look has a `dead` pose (a drawn pixel skeleton), shown at the look's own scale.
 * - `body`: it sinks belly-up, greyed out, in its current frame. For the player, upright animals, heroes with a
 *   `rest` frame, and every creature wearing a pixel look that has no `dead` pose (the man o' war is a jelly with
 *   no bones; also the vampire squid, green turtle and sea otter).
 * - `atlasBone`: only a fish still drawn with the old atlas art gets the atlas fish skeleton. That bone is a
 *   128 px smooth drawing; at a pixel look's scale it came out huge and not pixel art (Jan 2, 2027).
 */
export type Remains = 'skeleton' | 'body' | 'atlasBone';

export interface RemainsInfo {
  deadFrame?: string;
  /** Wears a studio pixel look (its texture is not the shared atlas). */
  pixelLook: boolean;
  rest: boolean;
  player: boolean;
  upright: boolean;
}

export function deathRemainsOf(i: RemainsInfo): Remains {
  if (i.deadFrame) return 'skeleton';
  if (i.rest || i.player || i.upright || i.pixelLook) return 'body';
  return 'atlasBone';
}
