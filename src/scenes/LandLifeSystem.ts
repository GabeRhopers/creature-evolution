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
  fighterStep,
  hostilesFor,
  type FighterMode,
  crittersFor,
  kindsFor,
  walkSpans,
  type AirSpot,
  type CritterState,
  type LandLifeConfig,
  type WalkSpan,
} from '../systems/landLife';
import { critterKey, makeLandLifeArt } from '../systems/landCritterArt';
import type { CritterKind } from '../systems/landLife';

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
  /** A fighter hits the player (share of max health) from x. */
  hurt(share: number, fromX: number, name: string): void;
  popup(text: string, x: number, y: number, color: string): void;
  /** The player stands on land (fighters only charge then). */
  onLand(): boolean;
  /** The summit was already reached this run (its flag shows gold and gives nothing again). */
  summitDone: () => boolean;
  /** A find picked up (a gem or the summit): XP share of a level, a message. */
  found(xpShare: number, x: number, y: number, text: string, big: boolean): void;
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
  /** Fighters: health in bites, mood, its timer, time until it can hit again. */
  hp: number;
  mode: FighterMode;
  mt: number;
  hitCd: number;
}

export class LandLifeSystem {
  readonly cfg: LandLifeConfig;
  readonly critters: Critter[] = [];
  readonly spots: AirSpot[];
  private spotImgs: Phaser.GameObjects.Image[] = [];
  /** Gems and summit flags on the islands (the Trench Mountain). */
  readonly finds: Array<{ x: number; y: number; img: Phaser.GameObjects.Image; summit: boolean; taken: boolean }> = [];
  private puff = 0;
  private clock = 0;

  constructor(private host: LandLifeHost) {
    this.cfg = BALANCE.landLife as unknown as LandLifeConfig;
    const scene = host.scene;
    makeLandLifeArt(scene);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const isl of host.islands) {
      let k = 0;
      for (const span of walkSpans(isl, TILE)) {
        const kinds = kindsFor(span.style, this.cfg);
        if (!kinds.length) continue;
        // The mountain has many short steps: goats on every other one is plenty.
        if (span.style === 'mountain' && k++ % 2 === 1) continue;
        const n = crittersFor(span, this.cfg, TILE);
        for (let i = 0; i < n; i++) {
          // Take turns through the kinds that live here, so every island shows a mix (chickens first on sand).
          const kind = kinds[(this.critters.length + i) % kinds.length];
          const x = span.x0 + ((i + 0.5) / n) * (span.x1 - span.x0);
          const img = scene.add.image(x, span.y, critterKey(kind, 0)).setOrigin(0.5, 1).setScale(SCALE).setDepth(9);
          img.name = 'critter';
          this.critters.push(this.make(kind, span, x, img, rand));
        }
      }
    }
    // Fighters: one on every other long enough run.
    let turn = 0;
    for (const isl of host.islands) {
      // Never on the Home Island: a new land hero starts there (and the Nest is there).
      if (isl.shape === 'home') continue;
      for (const span of walkSpans(isl, TILE)) {
        const kinds = hostilesFor(span, this.cfg, TILE);
        if (!kinds.length || turn++ % 2 === 1) continue;
        const kind = kinds[0];
        const x = span.x0 + (span.x1 - span.x0) * 0.7;
        const img = scene.add.image(x, span.y, critterKey(kind, 0)).setOrigin(0.5, 1).setScale(SCALE).setDepth(9);
        img.name = 'critter';
        this.critters.push(this.make(kind, span, x, img, rand));
      }
    }
    for (const isl of host.islands) {
      for (const g of isl.gems ?? []) {
        const x = isl.left + g.c * TILE + TILE / 2, y = isl.top + g.r * TILE + TILE / 2;
        const img = scene.add.image(x, y, 'mt_gem').setScale(SCALE).setDepth(9);
        img.name = 'gem';
        scene.tweens.add({ targets: img, y: y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.finds.push({ x, y, img, summit: false, taken: false });
      }
      if (isl.summit) {
        const x = isl.left + isl.summit.c * TILE + TILE / 2, y = isl.top + (isl.summit.r + 1) * TILE;
        const img = scene.add.image(x, y, 'mt_flag').setOrigin(0.1, 1).setScale(SCALE).setDepth(9);
        img.name = 'summit';
        this.finds.push({ x, y: y - 30, img, summit: true, taken: false });
      }
    }
    this.spots = airSpots(host.worldWidth, host.surfaceY, host.seabedTop, this.cfg.air, host.isSolid);
    for (const sp of this.spots) {
      const img = scene.add.image(sp.x, sp.y, 'air_bubble').setScale(SCALE * 1.6).setDepth(-12).setAlpha(0.85).setVisible(false);
      img.name = 'air-spot';
      this.spotImgs.push(img);
    }
  }

  private make(kind: string, span: WalkSpan, x: number, img: Phaser.GameObjects.Image, rand: () => number): Critter {
    return {
      kind, span, img, gone: 0, anim: rand(), hp: this.cfg.kinds[kind].hp ?? 1, mode: 'idle', mt: 0, hitCd: 0,
      s: { x, dir: rand() < 0.5 ? -1 : 1, t: rand() * 2, moving: false, fleeing: false },
    };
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
          c.hp = this.cfg.kinds[c.kind].hp ?? 1;
          c.mode = 'idle';
          c.img.setVisible(true);
        }
        continue;
      }
      c.img.setVisible(near);
      if (!near) continue;
      const kind = this.cfg.kinds[c.kind];
      if (kind.hostile) {
        this.fight(c, kind, p, dt, rand);
        continue;
      }
      c.s = critterStep(c.s, c.span, kind, this.cfg, { x: p.x, y: p.y }, dt, rand);
      c.anim += dt * (c.s.fleeing ? 10 : 5);
      const frame = c.s.moving ? Math.floor(c.anim) % 2 : 0;
      // A fleeing chicken flaps: little hops.
      const hop = c.s.fleeing && c.kind === 'chicken' ? Math.abs(Math.sin(c.anim * 1.6)) * 6 : 0;
      c.img.setTexture(critterKey(c.kind, frame)).setPosition(c.s.x, c.span.y - hop).setFlipX(c.s.dir < 0);
    }
    // Finds: picked up by touching them (any hero that gets up there).
    const fc = this.cfg.finds;
    for (const f of this.finds) {
      if (f.taken || Math.abs(f.x - p.x) > fc.pickRadius + p.size || Math.abs(f.y - p.y) > fc.pickRadius + p.size) continue;
      f.taken = true;
      if (f.summit) {
        f.img.setTint(0xfee761);
        if (this.host.summitDone()) continue;
        this.host.found(fc.summitXpShare, f.x, f.y, 'SUMMIT!', true);
      } else {
        f.img.setVisible(false);
        const got = this.finds.filter((k) => !k.summit && k.taken).length;
        const all = this.finds.filter((k) => !k.summit).length;
        this.host.found(fc.gemXpShare, f.x, f.y, `Gem ${got}/${all}`, false);
      }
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

  /** A fighter: wanders when calm, snorts then charges a player on its run, hurts it on contact, then backs off. */
  private fight(c: Critter, kind: CritterKind, p: { x: number; y: number; size: number }, dt: number, rand: () => number): void {
    const onLand = this.host.onLand();
    c.hitCd -= dt;
    const was = c.mode;
    const step = fighterStep(c.mode, c.mt, c.s.x, c.span, kind, { x: p.x, y: p.y, onLand }, dt);
    c.mode = step.mode;
    c.mt = step.t;
    if (step.dir) c.s.dir = step.dir;
    if (c.mode === 'windup' && was !== 'windup') this.host.popup('!', c.s.x, c.span.y - 60, '#ff5c5c');
    if (c.mode === 'idle') {
      // Calm: wander like the others (never flees).
      c.s = critterStep(c.s, c.span, kind, { ...this.cfg, fleeRadius: 0 }, null, dt, rand);
    } else {
      const lo = c.span.x0 + kind.radius;
      const hi = Math.max(lo, c.span.x1 - kind.radius);
      c.s.x = Phaser.Math.Clamp(c.s.x + step.move, lo, hi);
      c.s.moving = c.mode === 'charge';
    }
    // Contact while charging (or standing in its face): a hit, then it backs off.
    const touching = onLand && Math.abs(p.x - c.s.x) < kind.radius + p.size * 0.7 && Math.abs(p.y - (c.span.y - kind.radius)) < 50;
    if (touching && c.hitCd <= 0 && (c.mode === 'charge' || c.mode === 'windup')) {
      c.hitCd = 1.4;
      c.mode = 'rest';
      c.mt = 1.2;
      this.host.hurt(kind.damage ?? 0.1, c.s.x, kind.name);
    }
    c.anim += dt * (c.mode === 'charge' ? 12 : 5);
    const frame = c.s.moving ? Math.floor(c.anim) % 2 : 0;
    const shake = c.mode === 'windup' ? Math.sin(c.anim * 40) * 2 : 0;
    c.img.setTexture(critterKey(c.kind, frame)).setPosition(c.s.x + shake, c.span.y).setFlipX(c.s.dir < 0);
    c.img.setTint(c.hitCd > 1.1 ? 0xffffff : c.mode === 'charge' ? 0xffb0b0 : 0xffffff);
  }

  /**
   * The jaws snap at `mouth` with `reach` (`damage` = bites' worth, 2 for a pounce): the nearest critter there is eaten; a
   * fighter loses health first and is eaten when beaten. Returns true if it hit something.
   */
  /** Is a land animal within reach of the jaws? (No bite: one-hand auto bites ask first, Dec 5.) */
  inReach(mx: number, my: number, reach: number): boolean {
    return this.nearestAt(mx, my, reach) !== null;
  }

  private nearestAt(mx: number, my: number, reach: number): Critter | null {
    let best: Critter | null = null;
    let bd = Infinity;
    for (const c of this.critters) {
      if (c.gone > 0 || !c.img.visible) continue;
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
    return best;
  }

  biteAt(mx: number, my: number, reach: number, damage = 1): boolean {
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
    if (kind.hostile) {
      best.hp -= damage;
      if (best.hp > 0) {
        // Hurt: knocked back along its run, stunned for a moment.
        const dir = best.s.x >= mx ? 1 : -1;
        best.s.x = Phaser.Math.Clamp(best.s.x + dir * 40, best.span.x0 + kind.radius, best.span.x1 - kind.radius);
        best.mode = 'rest';
        best.mt = 0.8;
        best.hitCd = Math.max(best.hitCd, 0.8);
        best.img.setTint(0xff5c5c);
        this.host.popup(`${kind.name}: ${best.hp} left`, best.s.x, best.span.y - 60, '#feae34');
        return true;
      }
    }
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
