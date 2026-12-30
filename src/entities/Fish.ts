import Phaser from 'phaser';
import { BALANCE, type Species } from '../data';
import { ATLAS } from '../assets';
import { formAt, clampLevel, xpToNext, type Form } from '../systems/growth';
import { MAX_LEVEL, type StageDef } from '../data';
import { NO_MODS, type PerkMods } from '../systems/perks';

/** What a controller (keyboard, touch or AI brain) asks the fish to do this frame. */
export interface SwimIntent {
  /** Desired swim direction. Need not be normalized. null = no input (coast). */
  dirX: number;
  dirY: number;
  /** 0..1 how hard to swim (touch distance, stick tilt). */
  strength: number;
  sprint: boolean;
}

export const NO_INTENT: SwimIntent = { dirX: 0, dirY: 0, strength: 0, sprint: false };

// Kenney fish art: 128x128 frame, the fish body fits a circle of ~36px radius
// around the frame center. Scaling the sprite by size/artRadius makes the
// visible fish match the physics circle. Species can override this with `art`
// (e.g. the long crocodile frames).
/** A multi-frame bite (Sprite Studio attack pose) plays over this long. */
const BITE_SEQ_SECONDS = 0.36;
const DEFAULT_ART_RADIUS = 36;

/**
 * A swimming creature. Shared by the player and every AI fish:
 * only the controller that produces the SwimIntent differs.
 *
 * Movement model (side view, no gravity):
 *  - The fish has a heading and can only turn at turnSpeed rad/s.
 *  - Thrust accelerates it along its heading, not instantly toward the input.
 *  - Drag bleeds speed every frame, so it coasts and glides (momentum).
 *  - Sprint raises max speed and acceleration and drains stamina.
 */
export class Fish extends Phaser.Physics.Arcade.Sprite {
  species: Species;
  level = 1;
  size = 1;
  /** True while a camouflaged animal (species.camo) sits still: faded, and hidden from fish farther away. */
  camouflaged = false;
  hp = 1;
  maxHp = 1;
  heading = 0;
  stamina: number;
  isSprinting = false;
  exhausted = false;
  /** XP collected toward the next level. */
  xp = 0;
  /** Difficulty multiplier on swim speed (AI only; player stays 1). */
  speedMul = 1;
  /** Where you are: big bodies swim slower among the kelp (region twist; 1 elsewhere). */
  envSpeed = 1;
  /** Velocity asked for this frame, before collisions (how hard you hit something head-on). */
  lastVx = 0;
  lastVy = 0;
  /** Seconds left stunned (no steering or thrust). */
  stunTimer = 0;
  /** Seconds left in an active Dash. */
  dashTimer = 0;
  /** Seconds until Dash can be used again. */
  dashCooldown = 0;
  /** Seconds until the next bite is allowed. */
  biteCooldown = 0;
  /** Walking speed on land, set by GameScene each frame out of the water (-1 = in the water: use the body's velocity). */
  landSpeed = -1;
  /** Seconds since this fish last took damage (drives regen). */
  sinceHurt = 99;
  /** Seconds of post-hit invulnerability left (player only). */
  invulnTimer = 0;
  /** Speed at the end of last frame (before collisions changed it): used for ram checks. */
  lastSpeed = 0;
  private baseTint = 0xffffff;
  /** A rare stronger one (spawn factor eliteChance): golden tint. */
  elite = false;

  setElite(on: boolean): void {
    this.elite = on;
    this.baseTint = on ? 0xffe27a : 0xffffff;
    this.setTint(this.baseTint);
  }
  /** Seconds left showing the bite / open-jaw frame. */
  private biteAnim = 0;
  private biteSeconds = BITE_SEQ_SECONDS;
  /** The bite timeline's look (GameScene drives it): jaws opening (wind-up), held open, snapping shut (recovery). */
  private jaw: { phase: 'open' | 'hold' | 'snap'; t: number; dur: number } | null = null;
  /** Hit-stop: seconds left frozen at the moment of impact, and the velocity to resume with. */
  private freezeT = 0;
  private frozenV: { x: number; y: number } | null = null;
  /** Speed multiplier while the jaws are held open (set by GameScene). */
  jawSpeed = 1;
  /** Body, rank and strength for the current level. */
  form!: Form;
  /** Perk effects (player only; AI fish keep 1.0 everywhere). */
  mods: PerkMods = { ...NO_MODS };
  /** True for the player: growth follows stages (capped size, level cap). */
  staged = false;
  /** Per-stage art geometry (overrides the species art). */
  private artOverride: StageDef['art'] | null = null;
  private celebrateAnim = 0;
  /** Seconds left of the `special` pose (the stage ability's animation) and of the one-time `hatch` pose. */
  private specialAnim = 0;
  private specialLen = 0;
  private hatchAnim = 0;
  private hatchLen = 0;
  /** Frames from a Sprite Studio drawing, replacing the species art (player only). */
  private skinFrames: NonNullable<NonNullable<Species['art']>['frames']> | null = null;
  private animClock = 0;
  private idleClock = 0;
  /** Set by GameScene while the player is digesting (lie flat). */
  digestPose = false;
  private sinceSprint = 99;

  constructor(scene: Phaser.Scene, x: number, y: number, species: Species, level = 1) {
    super(scene, x, y, ATLAS, species.sprite);
    this.species = species;
    this.stamina = BALANCE.stamina.max;
    scene.add.existing(this);
    scene.physics.add.existing(this);

    const body = this.body as Phaser.Physics.Arcade.Body;
    const r = this.artRadius;
    body.setCircle(r, this.frame.realWidth / 2 - r, this.frame.realHeight / 2 - r);
    body.setCollideWorldBounds(true);
    body.setAllowGravity(false);

    this.heading = Math.random() < 0.5 ? 0 : Math.PI;
    this.setLevel(level);
    this.hp = this.maxHp;
  }

  get artRadius(): number {
    return this.artOverride?.radius ?? this.species.art?.radius ?? DEFAULT_ART_RADIUS;
  }

  /** How strong the reef thinks this creature is (AI fish: equal to size). */
  get rank(): number {
    return this.form.rank;
  }

  /** Switch to staged growth (the player). */
  enableStages(): void {
    this.staged = true;
    this.setLevel(this.level);
  }

  get stage(): StageDef | null {
    return this.form.stage;
  }

  get atMaxLevel(): boolean {
    return this.staged && this.level >= MAX_LEVEL;
  }

  /** Use another stage's art geometry: re-fits the body circle and scale. */
  setArt(art: StageDef['art'] | null): void {
    this.artOverride = art;
    const r = this.artRadius;
    this.arcadeBody.setCircle(r, this.frame.realWidth / 2 - r, this.frame.realHeight / 2 - r);
    this.setScale(this.size / r);
  }

  /** Show the open-jaw frame briefly (species with animation frames). */
  /** Show the bite: over `seconds` when given (a delayed bite: the jaws snap shut when the damage lands), else quickly. */
  playBite(seconds?: number): void {
    this.biteSeconds = seconds ?? (this.skinFrames?.biteSeq && this.skinFrames.biteSeq.length > 1 ? BITE_SEQ_SECONDS : 0.25);
    this.biteAnim = this.biteSeconds;
  }

  /** Bite timeline look: open the jaws over `seconds` (the wind-up). */
  openJaw(seconds: number): void {
    this.jaw = { phase: 'open', t: 0, dur: Math.max(0.01, seconds) };
  }
  /** Keep the jaws wide open (holding the bite). */
  holdJaw(): void {
    this.jaw = { phase: 'hold', t: 0, dur: 1 };
  }
  /** Snap the jaws shut and recover over `seconds`. */
  snapJaw(seconds: number): void {
    this.jaw = { phase: 'snap', t: 0, dur: Math.max(0.01, seconds) };
  }
  /** Stop the bite look (interrupted). */
  cancelJaw(): void {
    this.jaw = null;
    this.jawSpeed = 1;
  }
  get jawPhase(): 'open' | 'hold' | 'snap' | null {
    return this.jaw?.phase ?? null;
  }

  /** Hit-stop: freeze this creature (movement and animation) for a moment, then carry on with its velocity (knockback included). */
  freeze(seconds: number): void {
    if (seconds <= 0 || !this.arcadeBody) return;
    if (this.freezeT <= 0) this.frozenV = { x: this.arcadeBody.velocity.x, y: this.arcadeBody.velocity.y };
    this.freezeT = Math.max(this.freezeT, seconds);
    this.arcadeBody.setVelocity(0, 0);
  }
  get frozen(): boolean {
    return this.freezeT > 0;
  }
  /** Change the velocity a frozen creature resumes with (knockback applied during hit-stop). */
  setResumeVelocity(x: number, y: number): void {
    if (this.freezeT > 0) this.frozenV = { x, y };
    else this.arcadeBody.setVelocity(x, y);
  }

  /** Play the celebrate animation (level-up), if the art has one. */
  playCelebrate(): void {
    this.celebrateAnim = 1.1;
  }

  /** Play the `special` pose (the stage ability's animation) once, if the art has one. Returns whether it plays. */
  playSpecial(): boolean {
    const f = (this.skinFrames as { special?: string[] } | null)?.special;
    if (!f?.length) return false;
    this.specialLen = this.specialAnim = f.length / ((this.skinFrames?.fps as { special?: number } | undefined)?.special ?? 8);
    return true;
  }

  /** Play the `hatch` pose (breaking out of the egg) once, if the art has one. Returns whether it plays. */
  playHatch(): boolean {
    const f = (this.skinFrames as { hatch?: string[] } | null)?.hatch;
    if (!f?.length) return false;
    this.hatchLen = this.hatchAnim = f.length / ((this.skinFrames?.fps as { hatch?: number } | undefined)?.hatch ?? 6);
    return true;
  }

  /** Use frames from another texture (a Sprite Studio drawing). Same frame size as the original art. */
  applySkin(texture: string, frames: { swim: string[]; idle?: string[]; bite?: string; biteSeq?: string[]; biteOpen?: number; rest?: string; damage?: string; celebrate?: string[]; dead?: string; special?: string[]; hatch?: string[]; fps?: { idle?: number; swim?: number; celebrate?: number; special?: number; hatch?: number } }): void {
    if (!frames.swim.length) return;
    this.skinFrames = { ...frames, celebrate: frames.celebrate?.length ? frames.celebrate : undefined };
    this.specialAnim = 0;
    this.hatchAnim = 0;
    this.setTexture(texture, frames.swim[0]);
  }

  /** The skeleton frame of this fish's look, if it has one. */
  get deadFrame(): string | undefined {
    return this.skinFrames?.dead;
  }

  /** Back to the species' own art. */
  clearSkin(): void {
    if (!this.skinFrames) return;
    this.skinFrames = null;
    this.setTexture(ATLAS, this.species.sprite);
  }

  get arcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  get speed(): number {
    return this.arcadeBody.velocity.length();
  }

  get devourSize(): number {
    return this.size * this.form.devourRatio;
  }

  get xpNeeded(): number {
    return xpToNext(this.level);
  }

  /** Center of the mouth area in world space (just ahead of the head). */
  mouthPoint(): Phaser.Math.Vector2 {
    const reach = this.size * (this.artOverride?.mouthReach ?? this.species.art?.mouthReach ?? BALANCE.eating.mouthReach);
    return new Phaser.Math.Vector2(this.x + Math.cos(this.heading) * reach, this.y + Math.sin(this.heading) * reach);
  }

  /** Radius of the mouth area; `suction` widens it while actively swallowing. */
  mouthRadius(suction = false): number {
    const e = BALANCE.eating;
    return this.size * ((this.artOverride?.mouthRadius ?? this.species.art?.mouthRadius ?? e.mouthRadius) + (suction ? e.suctionBonus : 0));
  }

  /** Can this fish swallow something of the given body radius whole? */
  canSwallow(targetSize: number): boolean {
    return targetSize <= this.devourSize;
  }

  /** Add XP, level up as many times as earned. Returns levels gained. */
  addXp(amount: number): number {
    this.xp += amount;
    let gained = 0;
    if (this.atMaxLevel) {
      this.xp = Math.min(this.xp, this.xpNeeded);
      return 0;
    }
    while (this.xp >= this.xpNeeded && !this.atMaxLevel) {
      this.xp -= this.xpNeeded;
      gained++;
      this.setLevel(this.level + 1);
    }
    return gained;
  }

  heal(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  get biteDamage(): number {
    return this.species.baseBite * Math.pow(this.form.power, BALANCE.growth.biteExponent) * this.mods.bite;
  }

  get stunned(): boolean {
    return this.stunTimer > 0;
  }

  get dashing(): boolean {
    return this.dashTimer > 0;
  }

  /** Below 30% HP: slow, tilted, and attracts predators. */
  get wounded(): boolean {
    return this.hp < this.maxHp * BALANCE.combat.woundedBelow;
  }

  /** Normal top speed right now (no sprint), used as the ramming reference. */
  get cruiseSpeed(): number {
    return this.species.maxSpeed * this.speedFactor * this.speedMul * this.envSpeed;
  }

  /** Bigger bodies swim a bit faster in absolute terms but turn more slowly. */
  get speedFactor(): number {
    return Math.pow(this.size / this.species.baseSize, BALANCE.growth.speedExponent) * this.mods.speed;
  }
  get turnFactor(): number {
    return Math.pow(this.size / this.species.baseSize, BALANCE.growth.turnExponent) * this.mods.turn;
  }

  stun(seconds: number): void {
    this.stunTimer = Math.max(this.stunTimer, seconds);
  }

  get invulnerable(): boolean {
    return this.invulnTimer > 0;
  }

  /** Damage after this species' armor (thick hide). */
  armored(amount: number): number {
    return amount * (1 - (this.species.armor ?? 0)) * this.mods.damageTaken;
  }

  /**
   * Apply damage (armor already applied by the caller via `armored`).
   * Returns true if this hit killed the fish. Big hits stun (critical wound)
   * unless `critStun` is false.
   */
  takeDamage(amount: number, critStun = true): boolean {
    const c = BALANCE.combat;
    this.hp = Math.max(0, this.hp - amount);
    this.sinceHurt = 0;
    if (critStun && amount >= this.maxHp * c.critFraction) this.stun(c.critStunSeconds);
    // Hit flash.
    this.setTint(0xff7070);
    this.scene.time.delayedCall(120, () => this.active && this.setTint(this.baseTint));
    return this.hp <= 0;
  }

  /** Lunge forward. Returns false if on cooldown, stunned or out of stamina. */
  tryDash(): boolean {
    const d = BALANCE.combat.dash;
    if (this.dashCooldown > 0 || this.stunned || this.stamina < d.staminaCost) return false;
    this.stamina -= d.staminaCost;
    this.dashTimer = d.durationSeconds;
    this.dashCooldown = d.cooldownSeconds * this.mods.cooldown;
    const v = this.cruiseSpeed * d.speedMul;
    this.arcadeBody.setVelocity(Math.cos(this.heading) * v, Math.sin(this.heading) * v);
    return true;
  }

  /** Reset combat state (used when an AI fish respawns). */
  resetCombat(): void {
    this.hp = this.maxHp;
    this.stunTimer = 0;
    this.dashTimer = 0;
    this.sinceHurt = 99;
    this.setTint(this.baseTint);
  }

  setLevel(level: number): void {
    const hpRatio = this.maxHp > 1 ? this.hp / this.maxHp : 1;
    this.level = this.staged ? clampLevel(level) : Math.max(1, level);
    this.form = formAt(this.species, this.level, this.staged);
    this.size = this.form.size;
    this.maxHp = Math.round(this.species.baseHP * Math.pow(this.form.power, BALANCE.growth.hpExponent));
    this.hp = Math.max(1, Math.round(this.maxHp * hpRatio));
    this.setScale(this.size / this.artRadius);
  }

  /** Advance swimming physics by dt seconds. */
  swim(intent: SwimIntent, dt: number): void {
    const sp = this.species;
    const st = BALANCE.stamina;
    const body = this.arcadeBody;
    // Hit-stop: hold still (no physics, no animation) until it ends, then resume with the saved velocity.
    if (this.freezeT > 0) {
      this.freezeT -= dt;
      if (this.freezeT > 0) {
        body.setVelocity(0, 0);
        return;
      }
      if (this.frozenV) body.setVelocity(this.frozenV.x, this.frozenV.y);
      this.frozenV = null;
    }

    this.tickTimers(dt);
    const c = BALANCE.combat;

    const len = Math.hypot(intent.dirX, intent.dirY);
    const thrust = len > 0.0001 && !this.stunned ? Phaser.Math.Clamp(intent.strength, 0, 1) : 0;

    // Animated species settle to horizontal when idle, so the idle pose and
    // the mouth both face sideways.
    if (thrust === 0 && sp.art?.frames?.idle && body.velocity.length() < this.cruiseSpeed * 0.12) {
      const side = Math.cos(this.heading) < 0 ? Math.PI : 0;
      this.heading = Phaser.Math.Angle.RotateTo(this.heading, side, sp.turnSpeed * 0.5 * dt);
    }

    // Turning: rotate heading toward the requested direction at a limited rate.
    if (thrust > 0) {
      const target = Math.atan2(intent.dirY, intent.dirX);
      const maxTurn = sp.turnSpeed * this.turnFactor * dt;
      this.heading = Phaser.Math.Angle.RotateTo(this.heading, target, maxTurn);
    }

    // Stamina and sprint.
    if (this.exhausted && this.stamina >= st.exhaustedThreshold) this.exhausted = false;
    this.isSprinting = intent.sprint && thrust > 0 && !this.exhausted && this.stamina > 0;
    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - st.drainPerSecond * this.mods.stamina * dt);
      this.sinceSprint = 0;
      if (this.stamina <= 0) this.exhausted = true;
    } else {
      this.sinceSprint += dt;
      if (this.sinceSprint >= st.regenDelay) {
        this.stamina = Math.min(st.max, this.stamina + st.regenPerSecond * dt);
      }
    }

    const sprintMul = this.isSprinting ? sp.sprintMultiplier : 1;
    const woundMul = this.wounded ? c.woundedSpeedMul : 1;
    // While dashing, the cap is the dash speed so the lunge is not clipped.
    const dashMul = this.dashing ? c.dash.speedMul : 1;
    const maxSpeed = sp.maxSpeed * this.speedFactor * Math.max(sprintMul * woundMul, dashMul) * this.speedMul * this.envSpeed * this.jawSpeed;
    const accel = sp.accel * this.speedFactor * (this.isSprinting ? 1.6 : 1) * this.speedMul;

    let vx = body.velocity.x;
    let vy = body.velocity.y;

    // Thrust along the heading. Swimming hard while still facing away from
    // the input (mid-turn) gives less push, which reads as a natural U-turn.
    if (thrust > 0) {
      const target = Math.atan2(intent.dirY, intent.dirX);
      const misalign = Math.abs(Phaser.Math.Angle.Wrap(target - this.heading));
      const alignFactor = Phaser.Math.Clamp(1 - misalign / Math.PI, 0.25, 1);
      vx += Math.cos(this.heading) * accel * thrust * alignFactor * dt;
      vy += Math.sin(this.heading) * accel * thrust * alignFactor * dt;
    }

    // Water drag, frame-rate independent.
    const dragK = Math.pow(sp.drag, dt * 60);
    vx *= dragK;
    vy *= dragK;

    // Soft speed cap: above max, bleed quickly instead of a hard clamp,
    // so ending a sprint glides down rather than snapping.
    const spd = Math.hypot(vx, vy);
    if (spd > maxSpeed) {
      const k = Phaser.Math.Linear(spd, maxSpeed, Math.min(1, 6 * dt)) / spd;
      vx *= k;
      vy *= k;
    }

    // Keep fish under the surface: gentle push down near the top.
    const surfaceY = BALANCE.world.surfaceY;
    if (this.y - this.size < surfaceY + 4) vy += BALANCE.surface.pushDown * dt;

    body.setVelocity(vx, vy);
    // Speed (and velocity) we asked for, before the next physics step's collisions change it.
    this.lastSpeed = Math.hypot(vx, vy);
    this.lastVx = vx;
    this.lastVy = vy;
    this.updateVisual(dt);
  }

  /** Out of the water there is no swimming: just turn the sprite to the heading and animate. */
  /** Cooldowns, stun, safety time and slow healing: they run in the water (`swim`) and out of it (`pose`). */
  private tickTimers(dt: number): void {
    const c = BALANCE.combat;
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.sinceHurt += dt;
    // Slow regeneration when out of combat for a while.
    if (this.sinceHurt > c.regenDelaySeconds && this.hp < this.maxHp) this.heal(this.maxHp * c.regenPerSecond * dt);
  }

  /**
   * Out of the water (walking, jumping): the timers still run (Nov 30 bug: on land the bite cooldown never ran out, so after
   * the first bite a land hero could never bite again), stamina comes back, hit-stop ends, then the look updates.
   */
  pose(dt: number): void {
    if (this.freezeT > 0) {
      this.freezeT -= dt;
      if (this.freezeT <= 0) this.frozenV = null;
    }
    this.tickTimers(dt);
    const st = BALANCE.stamina;
    this.isSprinting = false;
    this.sinceSprint += dt;
    if (this.sinceSprint >= st.regenDelay) this.stamina = Math.min(st.max, this.stamina + st.regenPerSecond * dt);
    if (this.exhausted && this.stamina >= st.exhaustedThreshold) this.exhausted = false;
    this.updateVisual(dt);
  }

  /** Point the sprite along the heading; flip so the fish is never upside down. */
  private updateVisual(dt: number): void {
    // Camouflage counts even off screen (other fish can't spot a still octopus).
    this.camouflaged = !!this.species.camo && this.arcadeBody.velocity.length() < BALANCE.ai.camoStillSpeed && !this.wounded;
    // Not drawn (far off screen, or the hidden player): skip the look; it is set again when it comes back into view.
    if (!this.visible) return;
    const facingLeft = Math.cos(this.heading) < 0;
    // Upright species (the crab) stay level and only mirror; everyone else points along the heading.
    const upright = !!this.species.upright;
    this.setFlipY(!upright && facingLeft);
    this.setFlipX(upright && facingLeft);
    // Wounded fish list toward belly-up; stunned fish wobble.
    let target = upright ? 0 : this.heading;
    if (this.wounded) target += (facingLeft ? -1 : 1) * 0.7;
    if (this.stunned) target += Math.sin(this.scene.time.now / 50) * 0.35;
    // Smooth the visual rotation a little more than the physics heading.
    this.rotation = Phaser.Math.Angle.RotateTo(this.rotation, target, 14 * dt);
    // Blink while invulnerable after a hit; wobble-fade while stunned.
    const blink = this.invulnerable && Math.floor(this.scene.time.now / 80) % 2 === 0;
    // See-through animals (jellyfish) keep their own alpha; camouflaged ones fade while they sit still.
    const base = (this.species.alpha ?? 1) * (this.camouflaged ? BALANCE.ai.camoAlpha : 1);
    this.setAlpha(blink ? 0.35 * base : this.stunned ? (0.75 + 0.25 * Math.sin(this.scene.time.now / 60)) * base : base);
    this.animate(dt);
  }

  /**
   * The bite frame for the jaw timeline. `open` = the widest-open frame (Sprite Studio's "jaws open" marker on the bite
   * pose; the last bite frame by default). Wind-up plays the frames up to it, holding shows it, the snap plays the frames
   * after it (none: the closed swim frame).
   */
  private jawFrame(seq: string[], openAt?: number): string | null {
    const j = this.jaw!;
    const open = Math.min(seq.length - 1, Math.max(0, openAt ?? seq.length - 1));
    if (j.phase === 'hold') return seq[open];
    const p = Math.min(0.999, j.t / j.dur);
    if (j.phase === 'open') return seq[Math.min(open, Math.floor(p * (open + 1)))];
    const after = seq.length - 1 - open;
    return after > 0 ? seq[open + 1 + Math.floor(p * after)] : null;
  }

  /** Frame animation for species that have it: swim, bite, idle, rest. */
  private animate(dt: number): void {
    const frames = this.skinFrames ?? this.species.art?.frames;
    if (!frames) return;
    const fps = this.skinFrames?.fps;
    this.biteAnim = Math.max(0, this.biteAnim - dt);
    this.celebrateAnim = Math.max(0, this.celebrateAnim - dt);
    this.specialAnim = Math.max(0, this.specialAnim - dt);
    this.hatchAnim = Math.max(0, this.hatchAnim - dt);
    const fx = frames as { special?: string[]; hatch?: string[] };
    let frame: string;
    // On land the body is moved by GameScene (no velocity): it tells us the walking speed in `landSpeed`.
    const speed = this.landSpeed >= 0 ? this.landSpeed : this.arcadeBody.velocity.length();
    const still = speed < this.cruiseSpeed * 0.12 && !this.stunned;
    const seq = frames.biteSeq && frames.biteSeq.length ? frames.biteSeq : frames.bite ? [frames.bite] : null;
    if (this.jaw) {
      this.jaw.t += dt;
      if (this.jaw.phase !== 'hold' && this.jaw.t >= this.jaw.dur) {
        // Opening ends held open (GameScene decides when to snap); snapping ends the bite.
        if (this.jaw.phase === 'open') this.jaw = { phase: 'hold', t: 0, dur: 1 };
        else this.jaw = null;
      }
    }
    const jawFrame = this.jaw && seq ? this.jawFrame(seq, (frames as { biteOpen?: number }).biteOpen) : null;
    if (this.hatchAnim > 0 && fx.hatch?.length) {
      // Breaking out of the egg: played once, start to end, over everything else.
      frame = fx.hatch[Math.min(fx.hatch.length - 1, Math.floor((1 - this.hatchAnim / this.hatchLen) * fx.hatch.length))];
    } else if (this.specialAnim > 0 && fx.special?.length) {
      frame = fx.special[Math.min(fx.special.length - 1, Math.floor((1 - this.specialAnim / this.specialLen) * fx.special.length))];
    } else if (jawFrame) {
      frame = jawFrame;
    } else if (this.jaw?.phase === 'snap') {
      // Jaws shut: the plain swim frame (closed mouth) for the rest of the recovery.
      frame = frames.swim[0];
    } else if (this.biteAnim > 0 && frames.biteSeq && frames.biteSeq.length > 1) {
      const k = Math.min(frames.biteSeq.length - 1, Math.floor((1 - this.biteAnim / this.biteSeconds) * frames.biteSeq.length));
      frame = frames.biteSeq[Math.max(0, k)];
    } else if (this.biteAnim > 0 && frames.bite) {
      frame = frames.bite;
    } else if (this.sinceHurt < 0.35 && frames.damage) {
      frame = frames.damage;
    } else if (this.celebrateAnim > 0 && frames.celebrate) {
      frame = frames.celebrate[Math.floor((1.1 - this.celebrateAnim) * (fps?.celebrate ?? 8)) % frames.celebrate.length];
    } else if (still && this.digestPose && frames.rest) {
      // Lying flat while digesting.
      frame = frames.rest;
    } else if (still && frames.idle) {
      // Gentle idle loop: tail sway + tongue flick, with a blink every few seconds.
      this.idleClock += dt;
      const blinkPhase = this.idleClock % 3.4;
      if (frames.blink && blinkPhase > 3.25) frame = frames.blink;
      else frame = frames.idle[Math.floor(this.idleClock * (fps?.idle ?? 1.6)) % frames.idle.length];
    } else if (still && frames.rest) {
      frame = frames.rest;
    } else {
      this.idleClock = 0;
      // Walking on land: the `walk` pose when the design has one; otherwise the swim frames.
      const walk = this.landSpeed >= 0 ? (frames as { walk?: string[] }).walk : undefined;
      const seq = walk?.length ? walk : frames.swim;
      const pfps = walk?.length ? (fps as { walk?: number } | undefined)?.walk : fps?.swim;
      // Paddle (or step) faster the faster we go. With a studio speed: that many frames per second at cruising speed, a
      // third of it when slow.
      this.animClock += pfps ? dt * pfps * (1 / 3 + (speed / this.cruiseSpeed) * (2 / 3)) : dt * (2 + (speed / this.cruiseSpeed) * 6);
      frame = seq[Math.floor(this.animClock) % seq.length];
    }
    if (this.frame.name !== frame) this.setFrame(frame, false, false);
  }
}
