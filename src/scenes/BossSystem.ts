import Phaser from 'phaser';
import { Brain, type AIWorld, type Creature } from '../ai/Brain';
import { BALANCE, getSpecies } from '../data';
import { Fish, NO_INTENT, type SwimIntent } from '../entities/Fish';
import { bossPhase, ringColor, type ArenaLayout, type BossDef, type BossMode } from '../systems/bosses';

/**
 * Bosses (balance.json "bosses"): the Electric Eel, The Kraken (Lava Grotto) and Old Orca (Orca Hall) share these moves,
 * with their own labels and ring colors. The first is the Electric Eel in the Coral Cave (entrance in the Coral Sea, level 15):
 * a guardian in its own arena, a separate screen below the world (GameScene asks before you enter and before you leave;
 * it appears when you come in) that fights with telegraphed moves. Pure rules live in
 * src/systems/bosses.ts; GameScene owns creatures, damage and saving, and calls in through `BossHost`.
 *
 *   hunt  -> charge (crackles, can't move)       -> shock ring around it
 *   hunt  -> rise (swims up to the air hole)      -> gulp (still, takes double damage, can't shock)
 *   below half health: while gulping it leaps and shocks anyone near the air hole.
 *   its own move (def.special, Dec 2):
 *     ink    (The Kraken): a dark cloud where it stands, and it darts away inside it for a moment
 *     breach (Old Orca):   up (over you) -> aim (a ring marks the spot) -> slam (crashes down there, hits in the ring)
 */
export interface BossHost {
  scene: Phaser.Scene;
  world: AIWorld;
  player: Fish;
  playerCreature: Creature;
  creatures: Creature[];
  dead: boolean;
  surfaceY: number;
  /** Where a boss's arena is (open water, air pocket, its starting spot). */
  layout(d: BossDef): ArenaLayout;
  /** Build the boss fish (look, art) and add it to the world. */
  addCreature(fish: Fish, c: Creature): void;
  /** Damage the player (share of max health, stun seconds), from `by`. */
  hurtPlayer(by: Creature, hpFraction: number, stunSeconds: number, label: string): void;
  bossBar(name: string | null, ratio: number, weak: boolean): void;
  banner(title: string, line: string): void;
  popup(text: string, x: number, y: number, color: string): void;
  sfx(kind: 'zap' | 'warn' | 'gulp' | 'roar'): void;
  /** Already beaten in this run. */
  beaten(id: string): boolean;
  /** The boss arena the player is in (its boss id), or null. */
  arena(): string | null;
  defeated(id: string, c: Creature): void;
}

/** The boss's brain: hunts like a guardian, but its moves (from BossSystem) take over its swimming. */
class BossBrain extends Brain {
  mode: BossMode = 'hunt';
  air = { x: 0, y: 0 };
  /** Where its own move takes it ('up': over the player; 'ink': away from the player). */
  goal = { x: 0, y: 0 };
  think(dt: number): SwimIntent {
    if (this.mode === 'charge' || this.mode === 'gulp' || this.mode === 'aim' || this.mode === 'slam') return NO_INTENT;
    if (this.mode === 'up' || this.mode === 'ink') return { dirX: this.goal.x - this.fish.x, dirY: this.goal.y - this.fish.y, strength: 1, sprint: true };
    if (this.mode === 'rise') return { dirX: this.air.x - this.fish.x, dirY: this.air.y - this.fish.y, strength: 1, sprint: true };
    return this.guardIntent(dt);
  }
}

interface Active {
  def: BossDef;
  c: Creature;
  brain: BossBrain;
  mode: BossMode;
  t: number;
  shockIn: number;
  breathIn: number;
  specialIn: number;
  /** breach: where it will land, and where it started the crash. */
  target: { x: number; y: number };
  from: { x: number; y: number };
  leaped: boolean;
  introduced: boolean;
  ring: Phaser.GameObjects.Graphics;
}

export class BossSystem {
  private active: Active | null = null;
  private clouds: Phaser.GameObjects.Graphics[] = [];
  readonly defs: BossDef[] = (BALANCE.bosses.list as unknown as BossDef[]).slice();

  constructor(private host: BossHost) {}

  /** The boss being fought (or waiting in its cave), if any. */
  get current(): Creature | null {
    return this.active?.c ?? null;
  }
  /** True while the boss gulps air: bites do `breath.damageMul` x damage. */
  get weak(): boolean {
    return this.active?.mode === 'gulp';
  }
  damageMulAgainst(c: Creature): number {
    return this.active && this.active.c === c && this.weak ? this.active.def.breath.damageMul : 1;
  }

  update(dt: number, level: number): void {
    const h = this.host;
    if (!this.active) {
      if (h.dead) return;
      // It waits in its arena: it appears when the player enters.
      const id = h.arena();
      const d = this.defs.find((b) => b.id === id);
      if (d && level >= d.level && !h.beaten(d.id)) this.spawn(d);
      return;
    }
    const a = this.active;
    const f = a.c.fish;
    if (!f.active) {
      this.clear();
      return;
    }
    const p = h.player;
    const engaged = !h.dead && h.arena() === a.def.id;
    if (engaged && !a.introduced) {
      a.introduced = true;
      h.banner(a.def.name.toUpperCase(), getSpecies(a.def.species).intro ?? '');
      h.sfx('roar');
    }
    h.bossBar(engaged ? a.def.name : null, f.hp / f.maxHp, a.mode === 'gulp');
    if (!engaged) {
      // You left the cave: it calms down, heals slowly and waits.
      if (a.mode !== 'hunt') this.setMode(a, 'hunt');
      f.hp = Math.min(f.maxHp, f.hp + f.maxHp * a.def.regenPerSecond * dt);
      a.ring.clear();
      return;
    }
    a.t += dt;
    const phase2 = bossPhase(f.hp / f.maxHp, a.def) === 2;
    switch (a.mode) {
      case 'hunt': {
        a.shockIn -= dt;
        a.breathIn -= dt;
        a.specialIn -= dt;
        const sp = a.def.special;
        if (a.breathIn <= 0) this.setMode(a, 'rise');
        else if (sp && a.specialIn <= 0) {
          a.specialIn = sp.every * (phase2 ? 0.75 : 1);
          if (sp.kind === 'ink') {
            this.inkCloud(f.x, f.y, sp.radius, sp.duration ?? 4);
            // Dart away from the player, inside the cloud.
            const ax = f.x - p.x, ay = f.y - p.y, n = Math.hypot(ax, ay) || 1;
            a.brain.goal = { x: f.x + (ax / n) * sp.radius * 0.8, y: f.y + (ay / n) * sp.radius * 0.5 };
            this.setMode(a, 'ink');
          } else {
            a.brain.goal = { x: p.x, y: a.brain.air.y + f.size };
            this.setMode(a, 'up');
          }
          h.sfx('warn');
          h.popup(sp.label, f.x, f.y - f.size * 1.5, '#fee761');
        }
        else if (a.shockIn <= 0 && Phaser.Math.Distance.Between(f.x, f.y, p.x, p.y) < a.def.shock.radius * 1.6) {
          this.setMode(a, 'charge');
          f.playCelebrate(); // the crackling frames
          h.sfx('warn');
        }
        break;
      }
      case 'ink':
        if (a.t > 1.2) this.setMode(a, 'hunt');
        break;
      case 'up':
        a.brain.goal.x = p.x; // it follows you along the top
        if (f.y < a.brain.goal.y + f.size || a.t > 3) {
          a.target = { x: p.x, y: p.y };
          this.setMode(a, 'aim');
        }
        break;
      case 'aim': {
        const sp = a.def.special!;
        this.drawMark(a, a.t / (sp.telegraph ?? 1));
        if (a.t >= (sp.telegraph ?? 1)) {
          a.from = { x: f.x, y: f.y };
          f.playCelebrate();
          this.setMode(a, 'slam');
        }
        break;
      }
      case 'slam': {
        const sp = a.def.special!;
        const k = Math.min(1, a.t / 0.35);
        f.arcadeBody.reset(a.from.x + (a.target.x - a.from.x) * k, a.from.y + (a.target.y - a.from.y) * k * k);
        if (k >= 1) {
          this.zap(a, a.target.x, a.target.y, sp.radius, sp.hpFraction ?? 0.12, sp.stunSeconds ?? 0.5, sp.label);
          a.shockIn = Math.max(a.shockIn, 1.5);
          this.setMode(a, 'hunt');
        }
        break;
      }
      case 'charge':
        this.drawRing(a, a.t / a.def.shock.telegraph);
        if (a.t >= a.def.shock.telegraph) {
          this.zap(a, f.x, f.y, a.def.shock.radius, a.def.shock.hpFraction, a.def.shock.stunSeconds, a.def.moveText ?? 'ZAP!');
          a.shockIn = a.def.shock.every * (phase2 ? 0.7 : 1);
          this.setMode(a, 'hunt');
        }
        break;
      case 'rise':
        if (f.y < a.brain.air.y + f.size || a.t > a.def.breath.riseLimit) {
          this.setMode(a, 'gulp');
          a.leaped = false;
          h.sfx('gulp');
          h.popup(a.def.weakText ?? 'GULP! Bite it now!', f.x, f.y - f.size * 1.5, '#fee761');
        }
        break;
      case 'gulp':
        if (phase2 && !a.leaped && a.t > a.def.breath.gulp * 0.5) {
          // Like a real eel leaping at a threat at the surface: it shocks anyone near the air hole.
          a.leaped = true;
          f.playCelebrate();
          this.zap(a, a.brain.air.x, a.brain.air.y, a.def.leap.radius, a.def.leap.hpFraction, a.def.shock.stunSeconds, a.def.leapText ?? 'LEAP SHOCK!');
        }
        if (a.t >= a.def.breath.gulp) {
          a.breathIn = a.def.breath.every * (phase2 ? 0.8 : 1);
          this.setMode(a, 'hunt');
        }
        break;
    }
    if (a.mode !== 'charge' && a.mode !== 'aim') a.ring.clear();
  }

  /** The Kraken's ink: a dark, lumpy cloud above the fish that grows, stays a while, then fades. */
  private inkCloud(x: number, y: number, radius: number, seconds: number): void {
    const g = this.host.scene.add.graphics().setDepth(9);
    const blobs = 9;
    for (let i = 0; i < blobs; i++) {
      const ang = (i / blobs) * Math.PI * 2 + Math.random() * 0.5;
      const d = radius * (0.25 + Math.random() * 0.4);
      g.fillStyle(i % 2 ? 0x15101f : 0x231733, 0.88).fillCircle(Math.cos(ang) * d, Math.sin(ang) * d, radius * (0.45 + Math.random() * 0.2));
    }
    g.fillStyle(0x0d0a14, 0.92).fillCircle(0, 0, radius * 0.6);
    g.setPosition(x, y).setScale(0.2);
    this.clouds.push(g);
    const scene = this.host.scene;
    scene.tweens.add({ targets: g, scale: 1, duration: 450, ease: 'Cubic.easeOut' });
    scene.tweens.add({
      targets: g,
      alpha: 0,
      delay: seconds * 1000,
      duration: 900,
      onComplete: () => {
        this.clouds = this.clouds.filter((c) => c !== g);
        g.destroy();
      },
    });
  }

  /** Old Orca's landing spot: a ring on the target that tightens, and a line down from the orca. */
  private drawMark(a: Active, k: number): void {
    const sp = a.def.special!;
    const g = a.ring;
    g.clear();
    const flicker = Math.floor(a.t * 12) % 2 === 0;
    g.lineStyle(6, ringColor(a.def), flicker ? 0.9 : 0.5);
    g.strokeCircle(a.target.x, a.target.y, sp.radius * (1.4 - 0.4 * Math.min(1, k)));
    g.lineStyle(2, 0xffffff, 0.6);
    g.strokeCircle(a.target.x, a.target.y, sp.radius);
    g.lineStyle(3, ringColor(a.def), 0.4);
    g.lineBetween(a.c.fish.x, a.c.fish.y, a.target.x, a.target.y);
  }

  private spawn(d: BossDef): void {
    const h = this.host;
    const sp = getSpecies(d.species);
    const L = h.layout(d);
    const f = new Fish(h.scene, L.boss.x, L.boss.y, sp, 1);
    let level = 1;
    while (level < 120 && f.size < h.player.size * d.sizeRatio) f.setLevel(++level);
    f.maxHp = Math.max(1, Math.round(h.player.biteDamage * (1 - (sp.armor ?? 0)) * d.hitsToDefeat));
    f.hp = f.maxHp;
    const home = new Phaser.Geom.Rectangle(L.inner.x + 120, L.inner.y + 80, L.inner.w - 240, L.inner.h - 160);
    const c: Creature = { fish: f, isPlayer: false, band: home, guardian: true, boss: d.id, guardRange: L.inner.w };
    const brain = new BossBrain(c, h.world);
    brain.air = { ...L.air };
    c.brain = brain;
    h.addCreature(f, c);
    const ring = h.scene.add.graphics().setDepth(7);
    this.active = {
      def: d, c, brain, mode: 'hunt', t: 0, shockIn: d.shock.every, breathIn: d.breath.every,
      specialIn: d.special?.every ?? 0, target: { x: 0, y: 0 }, from: { x: 0, y: 0 }, leaped: false, introduced: false, ring,
    };
  }

  private setMode(a: Active, m: BossMode): void {
    a.mode = m;
    a.brain.mode = m;
    a.t = 0;
  }

  /** The warning ring: grows to the shock's reach while it crackles. */
  private drawRing(a: Active, k: number): void {
    const f = a.c.fish;
    const g = a.ring;
    g.clear();
    const flicker = Math.floor(a.t * 12) % 2 === 0;
    g.lineStyle(6, ringColor(a.def), flicker ? 0.9 : 0.5);
    g.strokeCircle(f.x, f.y, a.def.shock.radius * Math.min(1, 0.35 + k * 0.65));
    g.lineStyle(2, 0xffffff, 0.6);
    g.strokeCircle(f.x, f.y, a.def.shock.radius);
  }

  /** A shock: a bright flash ring, and damage if the player is inside it. */
  private zap(a: Active, x: number, y: number, radius: number, hpFraction: number, stun: number, label: string): void {
    const h = this.host;
    const flash = h.scene.add.graphics().setDepth(7);
    flash.fillStyle(ringColor(a.def), 0.35).fillCircle(x, y, radius);
    flash.lineStyle(8, 0xffffff, 0.9).strokeCircle(x, y, radius);
    h.scene.tweens.add({ targets: flash, alpha: 0, duration: 380, onComplete: () => flash.destroy() });
    h.sfx('zap');
    const p = h.player;
    if (!h.dead && Phaser.Math.Distance.Between(x, y, p.x, p.y) < radius + p.size * 0.5) h.hurtPlayer(a.c, hpFraction, stun, label);
  }

  /** The player lost to it: it is back at full health and calm, for the next try. */
  healFull(): void {
    const a = this.active;
    if (!a) return;
    a.c.fish.hp = a.c.fish.maxHp;
    this.setMode(a, 'hunt');
    a.shockIn = a.def.shock.every;
    a.breathIn = a.def.breath.every;
    a.specialIn = a.def.special?.every ?? 0;
    a.ring.clear();
  }

  /** The boss died (GameScene.kill): reward and save happen in the host. */
  onKilled(c: Creature): void {
    if (!this.active || this.active.c !== c) return;
    const id = this.active.def.id;
    this.host.bossBar(null, 0, false);
    this.clear();
    this.host.defeated(id, c);
  }

  private clear(): void {
    this.active?.ring.destroy();
    for (const g of this.clouds) g.destroy();
    this.clouds = [];
    this.active = null;
    this.host.bossBar(null, 0, false);
  }
}
