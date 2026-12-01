// Life on the islands and air under the sea (Rhopers, Nov 30, for the Drifter Raptor). Rules in src/systems/landLife.ts,
// art in src/systems/landCritterArt.ts, numbers in balance.json "landLife".
//  - Critters (chicken, lizard, beach crab, penguin) walk the flat tops of islands above the water and run from a hunter that
//    comes close. A hero out of the water bites one with EAT (`biteAt`, called when the jaws snap): it is eaten at once (XP, food
//    in the stomach, a little health) and comes back after `respawnSeconds`, off screen.
//  - Air spots: rising bubbles under the water, about one every `air.spacing` px. A land hero breathing in one refills its breath
//    (`airAt`). They are drawn only for land heroes.
import Phaser from 'phaser';
import { BALANCE } from '../data';
import { TILE, type TileIsland } from '../systems/tileIslands';
import {
  airSpotAt,
  airSpots,
  critterStep,
  crittersFor,
  kindsFor,
  walkSpans,
  type AirSpot,
  type CritterState,
  type LandLifeConfig,
  type WalkSpan,
} from '../systems/landLife';
import { critterKey, makeLandLifeArt } from '../systems/landCritterArt';

export interface LandLifeHost {
  scene: Phaser.Scene;
  islands: TileIsland[];
  surfaceY: number;
  seabedTop: number;
  worldWidth: number;
  isSolid(x: number, y: number, r: number): boolean;
  /** The hunter (the player) and whether it is out of the water. */
  player(): { x: number; y: number; size: number };
  /** Air spots are shown and used only for land heroes. */
  landHero(): boolean;
  /** Eaten: XP share of a level, where. */
  eat(xpShare: number, x: number, y: number, name: string): void;
  /** Rising bubbles (the game's pooled bubble burst). */
  bubbles(x: number, y: number, size: number): void;
}

/** World px per art px for critters (big enough to spot on an iPad). */
const SCALE = 4;
/** Beyond this distance from the player a critter is not drawn or moved. */
const ACTIVE_RANGE = 1600;

interface Critter {
  kind: string;
  span: WalkSpan;
  s: CritterState;
  img: Phaser.GameObjects.Image;
  /** Seconds until it comes back after being eaten (0 = here). */
  gone: number;
  anim: number;
}

export class LandLifeSystem {
  readonly cfg: LandLifeConfig;
  readonly critters: Critter[] = [];
  readonly spots: AirSpot[];
  private spotImgs: Phaser.GameObjects.Image[] = [];
  private puff = 0;
  private clock = 0;

  constructor(private host: LandLifeHost) {
    this.cfg = BALANCE.landLife as unknown as LandLifeConfig;
    const scene = host.scene;
    makeLandLifeArt(scene);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const isl of host.islands) {
      for (const span of walkSpans(isl, TILE)) {
        const kinds = kindsFor(span.style, this.cfg);
        if (!kinds.length) continue;
        const n = crittersFor(span, this.cfg, TILE);
        for (let i = 0; i < n; i++) {
          // Take turns through the kinds that live here, so every island shows a mix (chickens first on sand).
          const kind = kinds[(this.critters.length + i) % kinds.length];
          const x = span.x0 + ((i + 0.5) / n) * (span.x1 - span.x0);
          const img = scene.add.image(x, span.y, critterKey(kind, 0)).setOrigin(0.5, 1).setScale(SCALE).setDepth(9);
          img.name = 'critter';
          this.critters.push({ kind, span, img, gone: 0, anim: rand(), s: { x, dir: rand() < 0.5 ? -1 : 1, t: rand() * 2, moving: false, fleeing: false } });
        }
      }
    }
    this.spots = airSpots(host.worldWidth, host.surfaceY, host.seabedTop, this.cfg.air, host.isSolid);
    for (const sp of this.spots) {
      const img = scene.add.image(sp.x, sp.y, 'air_bubble').setScale(SCALE * 1.6).setDepth(-12).setAlpha(0.85).setVisible(false);
      img.name = 'air-spot';
      this.spotImgs.push(img);
    }
  }

  update(dt: number): void {
    this.clock += dt;
    const p = this.host.player();
    let seed = Math.floor(this.clock * 1000) % 2147483646 + 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const c of this.critters) {
      const near = Math.abs(c.s.x - p.x) < ACTIVE_RANGE && Math.abs(c.span.y - p.y) < ACTIVE_RANGE;
      if (c.gone > 0) {
        c.gone -= dt;
        // Comes back only out of sight.
        if (c.gone <= 0 && near && Math.abs(c.s.x - p.x) < 700) c.gone = 1;
        if (c.gone <= 0) {
          c.s.x = c.span.x0 + rand() * (c.span.x1 - c.span.x0);
          c.img.setVisible(true);
        }
        continue;
      }
      c.img.setVisible(near);
      if (!near) continue;
      const kind = this.cfg.kinds[c.kind];
      c.s = critterStep(c.s, c.span, kind, this.cfg, { x: p.x, y: p.y }, dt, rand);
      c.anim += dt * (c.s.fleeing ? 10 : 5);
      const frame = c.s.moving ? Math.floor(c.anim) % 2 : 0;
      // A fleeing chicken flaps: little hops.
      const hop = c.s.fleeing && c.kind === 'chicken' ? Math.abs(Math.sin(c.anim * 1.6)) * 6 : 0;
      c.img.setTexture(critterKey(c.kind, frame)).setPosition(c.s.x, c.span.y - hop).setFlipX(c.s.dir < 0);
    }
    // Air spots: drawn for land heroes near the player, puffing bubbles.
    const show = this.host.landHero();
    this.puff -= dt;
    const puffNow = this.puff <= 0;
    if (puffNow) this.puff = 0.45;
    this.spots.forEach((sp, i) => {
      const img = this.spotImgs[i];
      const near = show && Math.abs(sp.x - p.x) < 1400 && Math.abs(sp.y - p.y) < 1000;
      img.setVisible(near);
      if (!near) return;
      img.setScale(SCALE * (1.5 + Math.sin(this.clock * 3 + i) * 0.12));
      if (puffNow) this.host.bubbles(sp.x + (rand() - 0.5) * 30, sp.y - 20, 10);
    });
  }

  /** The jaws snap at `mouth` with `reach`: eat the nearest critter there. Returns true if one was eaten. */
  biteAt(mx: number, my: number, reach: number): boolean {
    let best: Critter | null = null;
    let bd = Infinity;
    for (const c of this.critters) {
      if (c.gone > 0 || !c.img.visible) continue;
      // Measured against the drawn body (a long lizard or a tall penguin), not just its center, so any critter the jaws
      // touch is eaten (Nov 30: some could not be eaten).
      const hw = c.img.displayWidth / 2;
      const top = c.img.y - c.img.displayHeight;
      const nx = Phaser.Math.Clamp(mx, c.img.x - hw, c.img.x + hw);
      const ny = Phaser.Math.Clamp(my, top, c.img.y);
      const d = Math.hypot(nx - mx, ny - my);
      if (d <= reach && d < bd) {
        bd = d;
        best = c;
      }
    }
    if (!best) return false;
    const kind = this.cfg.kinds[best.kind];
    best.gone = this.cfg.respawnSeconds;
    best.img.setVisible(false);
    this.host.eat(kind.xpShare, best.s.x, best.span.y - kind.radius, kind.name);
    return true;
  }

  /** The air spot a land hero's head is in (null if none). */
  airAt(x: number, y: number): AirSpot | null {
    return airSpotAt(this.spots, x, y, this.cfg.air.radius);
  }

  /** Critters you can see now (for tests). */
  visibleCritters(): number {
    return this.critters.filter((c) => c.gone <= 0 && c.img.visible).length;
  }
}
