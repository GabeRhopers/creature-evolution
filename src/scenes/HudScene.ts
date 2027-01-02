import { readTest } from '../ui/testSettings';
import { safeBottom } from '../ui/safeArea';
import Phaser from 'phaser';
import { Music } from '../audio/Music';
import { MUSIC_FILE } from '../assets';
import { feedbackNudgeShown, markFeedbackNudge, wantsFeedbackNudge } from '../ui/feedback';
import { readPlayLog } from '../ui/playLog';
import { saves } from '../save';
import { PERK_ICONS, perkIconCanvas } from '../ui/perkIcons';
import { BALANCE, legendLevel, tideOf } from '../data';
import type { GameScene } from './GameScene';

/** Bot runs (?bot) never get the coach. */
const GameSceneBot = () => new URLSearchParams(window.location.search).has('bot');
import { toggleTuningPanel } from '../ui/tuning';
import { Joystick } from '../ui/Joystick';
import { PAD, padHint, pads } from '../input/gamepad';
import { hookedHint, newCoach, stepCoach, type CoachState } from '../systems/coach';
import { coachProfile, updateCoachProfile } from '../ui/coachStore';
import { oneHandOn, readOneHandSide } from '../ui/oneHand';

/** Help line while a controller is in use. */

/** Compact bar layout (left edge after the icons, width). */
const BAR_X = 36;
const BAR_W = 150;
/** Seconds the help line stays on screen at the start of a run. */
const HINT_SECONDS = 25;

/** 8x8 pixel icons for the bars: heart (health), bolt (stamina), belly (stomach), star (growth). */
const ICONS: Record<string, { color: string; rows: string[] }> = {
  heart: { color: '#e43b44', rows: ['.XX..XX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...', '........'] },
  bolt: { color: '#2ce8f5', rows: ['....XX..', '...XX...', '..XX....', '.XXXXXX.', '....XX..', '...XX...', '..XX....', '.X......'] },
  belly: { color: '#63c74d', rows: ['..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..'] },
  star: { color: '#fee761', rows: ['...XX...', '...XX...', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '.XXXXXX.', '.XX..XX.', '........'] },
};
function hudIcon(scene: Phaser.Scene, name: string): string {
  const key = 'hud_icon_' + name;
  if (!scene.textures.exists(key)) {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const g = c.getContext('2d')!;
    const ic = ICONS[name];
    ic.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== 'X') return;
      g.fillStyle = ic.color;
      g.fillRect(x, y, 1, 1);
    }));
    scene.textures.addCanvas(key, c)?.setSmoothPixelArt(true);
  }
  return key;
}

/** Pixel font for labels, numbers and banners (loaded in index.html). */
const FONT = '"Pixelify Sans", "Courier New", monospace';
/** Plain font for longer help text, so it stays easy to read. */
const BODY = 'system-ui, sans-serif';
/** HUD colors (Endesga 32). */
const HUD = { ink: 0x181425, edge: 0x3a4466, hp: 0xe43b44, stamina: 0x2ce8f5, sprint: 0xfee761, tired: 0xf77622, food: 0x63c74d, digest: 0x2ce8f5, full: 0xf77622, xp: 0xfee761 };

/**
 * Screen-space overlay (not affected by the game camera's zoom):
 * stamina and XP bars, level readout, XP popups, level-up banner,
 * controls hint, and touch buttons (SPRINT, EAT, TUNE, GROW).
 */
export class HudScene extends Phaser.Scene {
  private game$!: GameScene;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpBack!: Phaser.GameObjects.Rectangle;
  private hurtFlash!: Phaser.GameObjects.Rectangle;
  private dashBtn!: Phaser.GameObjects.Arc;
  private dashLabel!: Phaser.GameObjects.Text;
  private dashCool!: Phaser.GameObjects.Graphics;
  private staminaFill!: Phaser.GameObjects.Rectangle;
  private stomachFill!: Phaser.GameObjects.Rectangle;
  private stomachBack!: Phaser.GameObjects.Rectangle;
  private bankFill!: Phaser.GameObjects.Rectangle;
  private music?: Phaser.Sound.BaseSound;
  private soundtrack?: Music;
  /** Developer buttons (TUNE, GROW) only with ?dev in the URL. */
  /** Developer buttons: the ?dev=1 link, or Options > Testing > Developer buttons. */
  private get dev(): boolean {
    return new URLSearchParams(window.location.search).has('dev') || readTest().devButtons;
  }
  musicOn = true;
  sfxOn = true;
  private joystick!: Joystick;
  private staminaBack!: Phaser.GameObjects.Rectangle;
  private xpFill!: Phaser.GameObjects.Rectangle;
  private info!: Phaser.GameObjects.Text;
  private levelBadge!: Phaser.GameObjects.Text;
  /** Time of day: the period's name and how far through it we are. */
  private clock!: Phaser.GameObjects.Text;
  private clockBar!: Phaser.GameObjects.Rectangle;
  private clockBack!: Phaser.GameObjects.Rectangle;
  private hint!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  /** A short line under the area banner (the region twist). */
  private bannerHint!: Phaser.GameObjects.Text;
  private sprintBtn!: Phaser.GameObjects.Arc;
  private sprintLabel!: Phaser.GameObjects.Text;
  private eatBtn!: Phaser.GameObjects.Arc;
  private eatLabel!: Phaser.GameObjects.Text;
  private gearBtn!: Phaser.GameObjects.Text;
  private devCheck = 0;
  private growBtn!: Phaser.GameObjects.Text;
  private popups: Phaser.GameObjects.Text[] = [];
  private status!: Phaser.GameObjects.Text;
  private menuBtn!: Phaser.GameObjects.Text;
  private deathAgain!: Phaser.GameObjects.Text;
  private deathHome!: Phaser.GameObjects.Text;
  private deathFeedback!: Phaser.GameObjects.Text;
  private deathLayer!: Phaser.GameObjects.Container;
  private deathTitle!: Phaser.GameObjects.Text;
  private deathStats!: Phaser.GameObjects.Text;
  private deathShade!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Hud');
  }

  create(): void {
    this.game$ = this.scene.get('Game') as GameScene;
    const style = { fontFamily: FONT, fontSize: '16px', color: '#ffffff', stroke: '#181425', strokeThickness: 4 };
    const small = { ...style, fontSize: '12px', color: '#c0cbdc', strokeThickness: 3 };

    // Red screen-edge flash when the player is hurt.
    this.hurtFlash = this.add.rectangle(0, 0, 10, 10, 0xff2020, 0).setOrigin(0, 0).setStrokeStyle(24, 0xff2020, 0.5).setAlpha(0);

    // Compact bars (Rhopers: keep the play screen minimal). A small pixel icon instead of a label;
    // the full numbers are in the pause menu (Start / MENU).
    this.add.rectangle(8, 6, BAR_X + BAR_W + 10 - 8, 66, HUD.ink, 0.4).setOrigin(0, 0).setStrokeStyle(2, HUD.edge, 0.6);
    const rows: Array<[string, number]> = [['heart', 12], ['bolt', 27], ['belly', 42], ['star', 57]];
    for (const [icon, y] of rows) this.add.image(16, y + 4, hudIcon(this, icon)).setOrigin(0, 0.5).setScale(1.5);
    const bar = (y: number) => this.add.rectangle(BAR_X, y, BAR_W, 8, HUD.ink, 0.9).setOrigin(0, 0).setStrokeStyle(2, HUD.edge, 1);
    this.hpBack = bar(12);
    this.hpFill = this.add.rectangle(BAR_X + 1, 13, BAR_W - 2, 6, HUD.hp).setOrigin(0, 0);
    this.staminaBack = bar(27);
    this.staminaFill = this.add.rectangle(BAR_X + 1, 28, BAR_W - 2, 6, HUD.stamina).setOrigin(0, 0);
    this.stomachBack = bar(42);
    this.stomachFill = this.add.rectangle(BAR_X + 1, 43, 0, 6, HUD.food).setOrigin(0, 0);
    // Markers: 75% (rest to digest) and 95% (full).
    this.add.rectangle(BAR_X + 1 + (BAR_W - 2) * 0.75, 41, 2, 10, 0xffffff, 0.8).setOrigin(0.5, 0);
    this.add.rectangle(BAR_X + 1 + (BAR_W - 2) * 0.95, 41, 2, 10, 0xff8a80, 0.8).setOrigin(0.5, 0);
    bar(57);
    // Banked XP (still in the stomach) shows as a pale segment after the real XP.
    this.bankFill = this.add.rectangle(BAR_X + 1, 58, 0, 6, HUD.xp, 0.35).setOrigin(0, 0);
    this.xpFill = this.add.rectangle(BAR_X + 1, 58, 0, 6, HUD.xp).setOrigin(0, 0);
    // Level badge under the bars.
    this.levelBadge = this.add.text(12, 76, '', { fontFamily: FONT, fontSize: '15px', color: '#fee761', stroke: '#181425', strokeThickness: 4 });

    // Full details (Tide, HP, bite, kills...) live in the pause menu now; kept here for tests and tools, hidden.
    this.info = this.add.text(16, 148, '', style).setVisible(false);
    this.clock = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', stroke: '#181425', strokeThickness: 4 }).setOrigin(1, 0);
    this.clockBack = this.add.rectangle(0, 0, 64, 4, HUD.ink, 0.7).setOrigin(1, 0);
    this.clockBar = this.add.rectangle(0, 0, 0, 4, 0xffffff).setOrigin(0, 0);
    this.coachText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '17px', color: '#ffffff', stroke: '#181425', strokeThickness: 5, align: 'center', backgroundColor: '#181425aa', padding: { x: 10, y: 6 } })
      .setOrigin(0.5, 0)
      .setAlpha(0)
      .setName('coach');
    // 14 px (was 12): readable on a phone (beta UX bundle, Dec 11).
    this.hint = this.add.text(16, 0, '', { fontFamily: BODY, fontSize: '14px', color: '#c0cbdc', stroke: '#181425', strokeThickness: 3 }).setAlpha(0.9);
    // Perk icons (16x16 pixel art) in a row under the info line.
    for (const id of Object.keys(PERK_ICONS)) {
      if (!this.textures.exists('perk_' + id)) this.textures.addCanvas('perk_' + id, perkIconCanvas(id, 1)!)?.setSmoothPixelArt(true);
    }
    this.banner = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '42px', fontStyle: 'bold', color: '#ffd166', stroke: '#0a2236', strokeThickness: 6 })
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerHint = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffffff', stroke: '#0a2236', strokeThickness: 4, align: 'center' })
      .setOrigin(0.5, 0)
      .setAlpha(0);

    this.crabArrow = this.add.graphics();
    this.crabLabel = this.add.text(0, 0, 'CRAB', { ...small, color: '#f6757a' }).setOrigin(0.5).setVisible(false);

    // Virtual joystick (left half of the screen on touch devices).
    this.joystick = new Joystick(
      this,
      (id) => this.game$.controller.uiPointers.add(id),
      (id) => this.game$.controller.uiPointers.delete(id),
      () => (this.game$.controller.uiDash = true), // one hand: a quick tap uses the stage ability
    );

    // Touch buttons. Each reserves its pointer so it does not steer the fish.
    [this.sprintBtn, this.sprintLabel] = this.makeHoldButton('SPRINT', 0xffffff, (down) => (this.game$.controller.uiSprint = down));
    [this.eatBtn, this.eatLabel] = this.makeHoldButton('EAT', 0xffa53a, (down) => (this.game$.controller.uiSwallow = down));
    [this.dashBtn, this.dashLabel] = this.makeHoldButton('DASH', 0x9fd3ff, (down) => {
      if (down) this.game$.controller.uiDash = true;
    });
    this.dashBtn.setRadius(36);
    this.dashCool = this.add.graphics();

    this.status = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#ff6b6b', stroke: '#0a2236', strokeThickness: 5 })
      .setOrigin(0.5, 0);

    this.gearBtn = this.makeTapButton('TUNE', () => toggleTuningPanel(this.game$.player.species));
    this.menuBtn = this.makeTapButton('II  MENU', () => window.dispatchEvent(new CustomEvent('ce:pause')));
    this.menuBtn.setFontSize(15).setPadding(14, 9, 14, 9);

    // "You were eaten" overlay.
    this.deathShade = this.add.rectangle(0, 0, 10, 10, 0x020c16, 0.72).setOrigin(0, 0);
    this.deathTitle = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '40px', fontStyle: 'bold', color: '#ff6b6b', stroke: '#0a2236', strokeThickness: 6, align: 'center' })
      .setOrigin(0.5);
    this.deathStats = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '18px', color: '#e6f6ff', align: 'center', lineSpacing: 8 })
      .setOrigin(0.5);
    const btnStyle = { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', padding: { x: 22, y: 12 } };
    this.deathAgain = this.add.text(0, 0, 'SWIM AGAIN', { ...btnStyle, color: '#1b1400', backgroundColor: '#ffd23f' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.deathHome = this.add.text(0, 0, 'HOME', { ...btnStyle, color: '#eaf6ff', backgroundColor: '#123a5a' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.deathAgain.on('pointerdown', () => this.deathLayer.visible && this.respawn());
    this.deathHome.on('pointerdown', () => {
      if (!this.deathLayer.visible) return;
      this.hideDeath();
      this.game$.goHome();
    });
    // Once, after a few runs: ask for feedback right here (the home screen and Options have it too). The menu does the
    // sharing (ce:feedback), inside this tap so the share sheet may open.
    this.deathFeedback = this.add
      .text(0, 0, 'TELL US HOW IT WENT', { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#0b1a2e', backgroundColor: '#ffa53a', padding: { x: 16, y: 10 } })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    this.deathFeedback.on('pointerdown', () => {
      if (!this.deathLayer.visible || !this.deathFeedback.visible) return;
      window.dispatchEvent(new CustomEvent('ce:feedback'));
      this.deathFeedback.setVisible(false);
    });
    this.deathLayer = this.add
      .container(0, 0, [this.deathShade, this.deathTitle, this.deathStats, this.deathAgain, this.deathHome, this.deathFeedback])
      .setVisible(false)
      .setDepth(100);
    this.input.keyboard?.on('keydown-R', () => this.deathLayer.visible && this.respawn());

    // Sound options (set from the home screen's Options panel, remembered per device).
    const o = saves.loadProfile().data.settings;
    this.musicOn = o.music;
    this.sfxOn = o.sfx;
    this.game$.sfx.setMuted(!this.sfxOn);

    // Soundtrack: the recorded track plus generated moods (region, time of day, depth, crab).
    this.soundtrack = new Music(this.sound, this.tweens);
    this.loadMusicFile();
    this.soundtrack.setEnabled(this.musicOn);
    this.growBtn = this.makeTapButton('DEV: GROW +1', () => this.game$.player.setLevel(this.game$.player.level + 1));
    this.gearBtn.setVisible(this.dev);
    this.growBtn.setVisible(this.dev);

    this.layout();
    this.scale.on('resize', () => this.layout());
  }

  /**
   * The recorded track (about 0.5 MB) is not part of the first load any more (beta step 3, Dec 11): the home screen
   * shows without it and it downloads in the background; Sunny Reef (the file's mood) is quiet until it arrives.
   * A failed download is fine: the game plays the generated moods only.
   */
  private loadMusicFile(): void {
    const attach = () => {
      if (!this.cache.audio.exists('music') || this.music) return;
      this.music = this.sound.add('music', { loop: true, volume: BALANCE.audio.musicVolume });
      this.soundtrack?.setFile(this.music);
    };
    if (this.cache.audio.exists('music')) return attach();
    this.load.audio('music', MUSIC_FILE);
    this.load.once('complete', attach);
    this.load.start();
  }

  // ------------------------------------------------------------ public API

  /** Floating "+XP" text at a world position. */
  popup(text: string, worldX: number, worldY: number, big: boolean, color?: string): void {
    const cam = this.game$.cameras.main;
    // World -> screen (the HUD camera is not zoomed or scrolled).
    const sx = (worldX - cam.worldView.x) * cam.zoom;
    const sy = (worldY - cam.worldView.y) * cam.zoom;
    let t = this.popups.find((p) => !p.active);
    if (!t) {
      t = this.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', color: '#fff', stroke: '#0a2236', strokeThickness: 4 }).setOrigin(0.5);
      this.popups.push(t);
    }
    t.setActive(true).setVisible(true).setText(text).setPosition(sx, sy).setAlpha(1)
      .setFontSize(big ? 24 : 14).setColor(color ?? (big ? '#ffd166' : '#d9ffc9'));
    this.tweens.add({
      targets: t,
      y: sy - (big ? 60 : 32),
      alpha: 0,
      duration: big ? 1100 : 700,
      ease: 'Cubic.easeOut',
      onComplete: () => t!.setActive(false).setVisible(false),
    });
  }

  /** Start (or resume) the music loop if music is on. Call from a user gesture. */
  startMusic(): void {
    if (!this.musicOn) return;
    const ctx = (this.sound as Phaser.Sound.WebAudioSoundManager).context;
    if (ctx && ctx.state !== 'running') void ctx.resume();
    // A tap or button press can come before this scene has built its soundtrack (still loading).
    this.soundtrack?.play(this.wantMood);
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    this.soundtrack?.setEnabled(on);
    if (on) this.startMusic();
  }

  /** The game asks for a mood (region, time of day, depth, crab), the Tide and whether you are hunted. */
  private wantMood = 'sunny';
  setMood(id: string, tide: number, hunted: boolean): void {
    if (!this.soundtrack) return;
    this.soundtrack.setTide(tide);
    if (id !== this.wantMood) {
      this.wantMood = id;
      if (this.musicOn) this.soundtrack.play(id);
    }
    this.soundtrack.setDanger(this.musicOn && hunted);
  }

  setSfxOn(on: boolean): void {
    this.sfxOn = on;
    this.game$.sfx.setMuted(!on);
  }

  /** Red edge flash + small shake when the player takes a hit. */
  hurt(): void {
    this.hurtFlash.setAlpha(1);
    this.tweens.killTweensOf(this.hurtFlash);
    this.tweens.add({ targets: this.hurtFlash, alpha: 0, duration: 450 });
  }

  showDeath(
    byName: string,
    byLevel: number,
    how: 'swallowed' | 'bitten' | 'starved' | 'dried' | 'drowned',
    stats: { plankton: number; fish: number; kills: number; maxLevel: number },
  ): void {
    this.deathTitle.setText(
      how === 'swallowed' ? `Finished off by a ${byName}!` : how === 'bitten' ? `Bitten to death by a ${byName}!` : how === 'dried' ? 'You dried out!' : how === 'drowned' ? 'You ran out of breath!' : 'You starved!',
    );
    this.deathStats.setText(
      `${how === 'starved' ? 'Keep your stomach from emptying.' : how === 'dried' ? 'Get back in the water before you dry out.' : how === 'drowned' ? 'Get back on land before your breath runs out.' : `It was level ${byLevel}.`}\nYou reached level ${stats.maxLevel}: swallowed ${stats.fish} fish, killed ${stats.kills}, ate ${stats.plankton} morsels.`,
    );
    const from = this.game$.stageRestartLevel;
    this.deathAgain.setText(from > 1 ? `SWIM AGAIN FROM LEVEL ${from}` : 'SWIM AGAIN');
    // With a controller, show which button does what.
    this.deathHome.setText(pads.connected ? 'HOME (B)' : 'HOME');
    if (pads.connected) this.deathAgain.setText(this.deathAgain.text + ' (A)');
    // The one-time feedback ask (src/ui/feedback.ts), not in bot or test runs.
    const nudge = !GameSceneBot() && wantsFeedbackNudge(readPlayLog().length, feedbackNudgeShown());
    this.deathFeedback.setVisible(nudge);
    if (nudge) markFeedbackNudge();
    this.time.delayedCall(900, () => {
      const { width, height } = this.scale;
      // The shade blocks touches to the joystick / buttons underneath.
      this.deathShade.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);
      this.deathLayer.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: this.deathLayer, alpha: 1, duration: 300 });
    });
  }

  hideDeath(): void {
    this.deathLayer.setVisible(false);
    this.deathShade.disableInteractive();
  }

  private respawn(): void {
    this.hideDeath();
    this.game$.restartFromStage();
  }

  /** Short banner the first time you swim into an area. */
  areaBanner(name: string, hint = ''): void {
    this.banner.setText(name.toUpperCase()).setAlpha(1).setScale(0.7);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 0.85, duration: 300, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: hint ? 3200 : 1400, duration: 600 });
    // The region twist, in a smaller line under the name.
    this.tweens.killTweensOf(this.bannerHint);
    this.bannerHint.setText(hint).setAlpha(hint ? 1 : 0);
    if (hint) this.tweens.add({ targets: this.bannerHint, alpha: 0, delay: 3200, duration: 600 });
  }

  /** Big banner when the creature evolves into its next stage. */
  evolved(stageName: string, sub: string): void {
    this.banner.setText(`EVOLVED: ${stageName.toUpperCase()}!\n${sub}`).setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 2200, duration: 600 });
  }

  /** A new Tide (chapter of 10 levels) begins. */
  newTide(tide: number, name: string): void {
    this.banner.setText(`TIDE ${tide}: ${name.toUpperCase()}\nThe reef grows tougher. A new crab waits at its end`).setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 0.8, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 2800, duration: 600 });
  }

  /** The time of day changed: a short, calm banner (it does not cover a NEW enemy or a Tide banner). */
  dayPeriod(name: string, line: string): void {
    if (this.banner.alpha > 0.2) return;
    this.banner.setText(`${name.toUpperCase()}\n${line}`).setAlpha(0).setScale(0.6);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, alpha: 0.9, duration: 700 });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 3000, duration: 900 });
  }

  /** A big event banner (a gate breaks). */
  bigBanner(title: string, line: string): void {
    this.banner.setText(`${title}\n${line}`).setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 0.85, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 3000, duration: 600 });
  }

  /** A new enemy joined the reef (it unlocks at a level). */
  newCreature(name: string, intro: string): void {
    this.banner.setText(`NEW: ${name.toUpperCase()}\n${intro}`).setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 0.75, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 3000, duration: 600 });
  }

  /** A Checkpoint Crab appeared: banner, and an arrow points to it while it is off screen. */
  crabAppeared(level: number): void {
    this.banner.setText(`A CHECKPOINT CRAB APPEARED!\nDefeat it to save level ${level}`).setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 0.85, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 2600, duration: 600 });
  }

  crabDefeated(level: number): void {
    this.banner.setText(`CHECKPOINT SAVED: LEVEL ${level}!\nIf you die, you swim again from here`).setAlpha(1).setScale(0.5);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 0.9, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 2600, duration: 600 });
  }

  /** Arrow at the screen edge toward the Checkpoint Crab while it is out of view. */
  private crabArrow!: Phaser.GameObjects.Graphics;
  /** The boss health bar at the top of the screen (name, bar, and a yellow edge while it gulps air). */
  private bossGfx?: Phaser.GameObjects.Graphics;
  private bossName?: Phaser.GameObjects.Text;

  bossBar(name: string | null, ratio: number, weak: boolean): void {
    if (!this.bossGfx) {
      this.bossGfx = this.add.graphics().setDepth(50);
      this.bossName = this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#fee761', stroke: '#0a2236', strokeThickness: 4 })
        .setOrigin(0.5, 1)
        .setDepth(50);
    }
    const g = this.bossGfx, t = this.bossName!;
    g.clear();
    if (!name) {
      t.setVisible(false);
      return;
    }
    const { width } = this.scale;
    const w = Math.min(420, width - 260), h = 12, x = (width - w) / 2, y = 96;
    t.setVisible(true).setText(weak ? `${name.toUpperCase()}  (GULPING AIR!)` : name.toUpperCase()).setPosition(width / 2, y - 4);
    g.fillStyle(0x0a2236, 0.85).fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle(0x3a4466, 1).fillRect(x, y, w, h);
    g.fillStyle(weak ? 0xfee761 : 0xf77622, 1).fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
    if (weak) g.lineStyle(2, 0xffffff, 1).strokeRect(x - 3, y - 3, w + 6, h + 6);
  }
  private crabLabel!: Phaser.GameObjects.Text;
  private updateCrabArrow(): void {
    const g = this.game$;
    const crab = g.crab?.fish;
    this.crabArrow.clear();
    this.crabLabel.setVisible(false);
    if (!crab || !crab.active || g.dead || g.menuMode) return;
    const cam = g.cameras.main;
    const view = cam.worldView;
    if (view.contains(crab.x, crab.y)) return;
    const { width, height } = this.scale;
    // Screen position of the crab, clamped inside the edges.
    const sx = (crab.x - view.x) * cam.zoom;
    const sy = (crab.y - view.y) * cam.zoom;
    const m = 56;
    // Clamped inside the edges, above the touch buttons (bottom right) and below the HUD panel (top left).
    const cx = Phaser.Math.Clamp(sx, m, width - m);
    const cy = Phaser.Math.Clamp(sy, m + 150, height - (cx > width - 260 ? 230 : m));
    const ang = Math.atan2(sy - height / 2, sx - width / 2);
    const pulse = 0.75 + 0.25 * Math.sin(this.time.now / 160);
    this.crabArrow.fillStyle(0xe43b44, pulse).lineStyle(3, 0x181425, 1);
    const pts = [0, -2.5, 2.5].map((a, i) => {
      const r = i === 0 ? 20 : 14;
      return new Phaser.Math.Vector2(cx + Math.cos(ang + a) * r, cy + Math.sin(ang + a) * r);
    });
    this.crabArrow.fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y);
    this.crabArrow.strokeTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y);
    this.crabLabel.setPosition(cx - Math.cos(ang) * 30, cy - Math.sin(ang) * 30).setVisible(true);
  }

  levelUp(level: number): void {
    this.banner.setText(`LEVEL ${level}!`).setAlpha(1).setScale(0.6);
    this.tweens.killTweensOf(this.banner);
    this.bannerHint?.setAlpha(0);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 250, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 900, duration: 500 });
  }

  // ------------------------------------------------------------ internals

  private makeHoldButton(label: string, color: number, set: (down: boolean) => void): [Phaser.GameObjects.Arc, Phaser.GameObjects.Text] {
    const btn = this.add.circle(0, 0, 44, color, 0.18).setStrokeStyle(3, color, 0.65).setInteractive();
    const text = this.add.text(0, 0, label, { fontFamily: FONT, fontSize: '15px', color: '#e6f6ff' }).setOrigin(0.5);
    let owner = -1;
    btn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      owner = p.id;
      this.game$.controller.uiPointers.add(p.id);
      set(true);
      btn.setFillStyle(color, 0.42);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.id !== owner) return;
      owner = -1;
      this.game$.controller.uiPointers.delete(p.id);
      set(false);
      btn.setFillStyle(color, 0.18);
    });
    return [btn, text];
  }

  private makeTapButton(label: string, onTap: () => void): Phaser.GameObjects.Text {
    const btn = this.add
      .text(0, 0, label, { fontFamily: FONT, fontSize: '15px', color: '#e6f6ff', backgroundColor: '#0a2236cc', padding: { x: 10, y: 6 } })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.game$.controller.uiPointers.add(p.id);
      onTap();
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (btn.getBounds().contains(p.downX, p.downY)) this.game$.controller.uiPointers.delete(p.id);
    });
    return btn;
  }

  /** The perks picked this run, as a row of pixel icons under the info line. */
  private perkIcons: Phaser.GameObjects.Image[] = [];
  private perkKey = '';
  private renderPerkIcons(perks: string[]): void {
    const key = perks.join(',');
    if (key === this.perkKey) return;
    this.perkKey = key;
    this.perkIcons.forEach((i) => i.destroy());
    this.perkIcons = perks
      .filter((id) => this.textures.exists('perk_' + id))
      .map((id, i) => this.add.image(12 + i * 20, 98, 'perk_' + id).setOrigin(0, 0).setScale(1).setAlpha(0.9));
  }

  /** Lay the HUD out again (a control setting changed). */
  relayout(): void {
    this.layout();
  }

  private layout(): void {
    const { width } = this.scale;
    // Keep the touch controls above a bottom bar or home indicator that covers the page.
    const height = this.scale.height - safeBottom();
    this.sprintBtn.setPosition(width - 70, height - 70);
    this.sprintLabel.setPosition(width - 70, height - 70);
    this.eatBtn.setPosition(width - 175, height - 70);
    this.eatLabel.setPosition(width - 175, height - 70);
    // One hand (upright): the ability button moves up and right, clear of the stick hint at the bottom middle (a quick tap
    // anywhere does the same; the button shows the cooldown).
    const oneNow = oneHandOn(this.sys.game.device.input.touch, width, this.scale.height);
    // Left thumb (Options): the button mirrors to the left side.
    const [ax, ay] = oneNow ? [readOneHandSide() === 'left' ? 62 : width - 62, height - 250] : [width - 122, height - 165];
    this.dashBtn.setPosition(ax, ay);
    this.dashLabel.setPosition(ax, ay);
    this.hurtFlash.setSize(width, this.scale.height);
    this.menuBtn.setPosition(width - 12, 12);
    this.clock.setPosition(width - 130, 14);
    this.clockBack.setPosition(width - 130, 36);
    this.clockBar.setPosition(width - 194, 36);
    this.gearBtn.setPosition(width - 12, 58).setVisible(this.dev);
    this.growBtn.setPosition(width - 12, 92).setVisible(this.dev);
    this.status.setPosition(width / 2, 14);
    this.deathShade.setSize(width, this.scale.height);
    this.deathTitle.setPosition(width / 2, height * 0.4);
    this.deathStats.setPosition(width / 2, height * 0.4 + 80);
    this.deathAgain.setPosition(width / 2 - 100, height * 0.4 + 170);
    this.deathHome.setPosition(width / 2 + 100, height * 0.4 + 170);
    this.deathFeedback.setPosition(width / 2, height * 0.4 + 240);
    this.banner.setPosition(width / 2, height * 0.28).setWordWrapWidth(width - 60).setAlign('center');
    this.bannerHint.setPosition(width / 2, height * 0.28 + 34).setWordWrapWidth(Math.min(560, width - 40));
    // The help line wraps on a narrow (upright) phone and grows upward from the bottom, so it is never cut off (beta
    // step 3, Dec 11: on a 390 px wide phone the one-line hints ran off the right edge).
    this.hint.setOrigin(0, 1).setPosition(16, height - 13).setWordWrapWidth(width - 32);
    const touch = this.sys.game.device.input.touch;
    // One-hand controls (src/ui/oneHand.ts): auto = on while a touch screen is held upright.
    const one = oneHandOn(touch, width, this.scale.height);
    this.oneHand = one;
    if (this.game$?.controller) this.game$.controller.oneHand = one;
    this.joystick.setOneHand(one);
    // No EAT or SPRINT buttons in one hand: eating is automatic, sprinting is a slide past the stick's edge. (Land heroes on
    // the D-pad keep them for now: biting on land and the pounce come to one hand in a later step.)
    for (const o of [this.eatBtn, this.eatLabel, this.sprintBtn, this.sprintLabel]) o.setVisible(!one);
    this.joystick.layout(width, height, touch);
    this.baseHint = (
      one && this.joystick.dpad
        ? 'One hand: slide sideways to walk, up to jump. Biting is automatic. Tap to pounce.'
        : one
        ? 'One hand: slide anywhere to swim, past the ring to sprint. Eating is automatic. Tap for your stage ability.'
        : touch && this.scale.height > width
        ? // Upright with One-hand controls set to Off: the two-thumb buttons are cramped (beta step 3, Dec 11).
          'Turn your phone sideways to play with two thumbs, or set One-hand controls to Auto in Options.'
        : touch && this.game$?.landHero && !this.game$.landHero.amphibious
        ? 'Left thumb: arrows to walk and swim, up to jump. EAT bites animals on land. Bubbles under water give air.'
        : touch
        ? 'Left thumb: joystick to swim. EAT: green ring = swallow, orange = bite. The round button is your stage ability.'
        : 'WASD/arrows or mouse: swim | Shift: sprint | Space/right-click: eat (green swallow, orange bite) | E/Q: ability | R restart | ` tune | P hitboxes'
    );
    this.hint.setText(this.baseHint);
    this.coachText.setPosition(width / 2, 104).setWordWrapWidth(Math.min(620, width - 40));
  }

  private baseHint = '';
  /** One-hand controls on (see layout). */
  oneHand = false;

  // ---------------------------------------------------------------- first-minutes coach (src/systems/coach.ts)
  private coachText!: Phaser.GameObjects.Text;
  private coach: CoachState | null = null;
  private coachT = 0;
  private coachRun = -1;
  private coachMoved = 0;
  private coachLast: { x: number; y: number } | null = null;
  /** One short line near the top, teaching by doing; it moves on as soon as the player has done it. */
  private updateCoach(g: GameScene): void {
    const p = g.player;
    const off = g.menuMode || g.dead || GameSceneBot() || new URLSearchParams(window.location.search).has('try');
    if (off) {
      this.coach = null;
      this.coachText.setAlpha(Math.max(0, this.coachText.alpha - 0.1));
      return;
    }
    // A new run (runTime went back to the start): the coach starts again from the player's progress.
    if (!this.coach || g.runTime < this.coachRun) {
      const prof = coachProfile();
      this.coach = newCoach(prof.done, prof.tipsSeen);
      this.coachMoved = 0;
      this.coachLast = null;
    }
    this.coachRun = g.runTime;
    if (this.coachLast) {
      const d = Math.hypot(p.x - this.coachLast.x, p.y - this.coachLast.y);
      if (d < 400) this.coachMoved += d; // the sea loops: a wrap jump is not swimming
    }
    this.coachLast = { x: p.x, y: p.y };
    this.coachT += this.game.loop.delta / 1000;
    if (this.coachT < 0.25) return;
    const dt = this.coachT;
    this.coachT = 0;
    const r = stepCoach(this.coach, {
      moved: this.coachMoved, plankton: g.stats.plankton, fish: g.stats.fish, bites: g.playerBites, level: p.level,
      stomach: g.stomach.ratio, hunted: g.playerHunted, touch: this.sys.game.device.input.touch, pad: pads.inUse, oneHand: this.oneHand, land: !!g.landHero && !g.landHero.amphibious, inWater: g.landState === 'water', nearIsland: g.nearIsland, jumper: !!g.landHero,
    }, dt);
    if (r.finished) updateCoachProfile({ done: true });
    if (r.tipSeen) updateCoachProfile({ tipsSeen: [...coachProfile().tipsSeen, r.tipSeen] });
    if (r.text && this.coachText.text !== r.text) this.coachText.setText(r.text);
    this.coachText.setAlpha(r.text ? 1 : 0);
  }

  update(): void {
    const g = this.game$;
    const p = g?.player;
    if (!p) return;
    // Controller: the help line shows its buttons while it is in use; the death screen answers A and B.
    pads.poll();
    const hint = pads.inUse ? padHint(pads.map, pads.style) : this.baseHint;
    // Clock: period name in its color, and a bar for how far through it we are.
    if (g.dayNight) {
      const per = g.period;
      const cfg = BALANCE.dayNight.periods[per];
      if (this.clock.text !== cfg.name.toUpperCase()) this.clock.setText(cfg.name.toUpperCase()).setColor(per === 'night' ? '#c0cbdc' : per === 'day' ? '#fee761' : cfg.sky);
      this.clockBar.width = 64 * g.dayNight.progressAt(g.dayTime);
      this.clockBar.fillColor = per === 'night' ? 0xc0cbdc : per === 'day' ? 0xfee761 : parseInt(cfg.sky.slice(1), 16);
    }
    if (this.hint.text !== hint) this.hint.setText(hint);
    // The help line shows for the first moments of a run, then fades (the pause menu has the details).
    this.updateCoach(g);
    // While the coach is teaching, its line replaces the help line.
    const showHint = g.runTime < HINT_SECONDS && this.coachText.alpha === 0;
    this.hint.setAlpha(Phaser.Math.Linear(this.hint.alpha, showHint ? 0.9 : 0, 0.05));
    if (this.deathLayer.visible && this.deathLayer.alpha > 0.5) {
      if (pads.justDown(PAD.A)) this.respawn();
      else if (pads.justDown(PAD.B)) {
        this.hideDeath();
        this.game$.goHome();
      }
    }
    // Developer buttons follow Options > Testing (checked once a second).
    if (this.time.now - this.devCheck > 1000) {
      this.devCheck = this.time.now;
      const d = this.dev;
      this.gearBtn.setVisible(d);
      this.growBtn.setVisible(d);
    }
    // Land heroes get the retro D-pad on touch (steady walking, up = jump); sea heroes keep the floating stick.
    // An amphibious hero (the Elder Croc) swims with the stick and walks with the D-pad.
    const wantPad = !!g.landHero && (!g.landHero.amphibious || g.landState !== 'water');
    if (this.joystick.dpad !== wantPad) {
      this.joystick.setDpad(wantPad);
      this.layout(); // the help line names the controls
    }
    const c = g.controller.stick;
    c.active = this.joystick.active;
    c.x = this.joystick.x;
    c.y = this.joystick.y;
    c.strength = this.joystick.strength;
    c.sprint = this.joystick.sprint;
    g.controller.oneHand = this.oneHand; // a new run makes a new controller
    this.hpFill.width = (BAR_W - 2) * Phaser.Math.Clamp(p.hp / p.maxHp, 0, 1);
    this.hpBack.setStrokeStyle(2, p.wounded ? HUD.hp : HUD.edge, p.wounded ? 0.6 + 0.4 * Math.sin(this.time.now / 100) : 1);
    const ratio = p.stamina / BALANCE.stamina.max;
    this.staminaFill.width = (BAR_W - 2) * ratio;
    this.staminaFill.fillColor = p.exhausted ? HUD.tired : p.isSprinting ? HUD.sprint : HUD.stamina;
    this.staminaBack.setStrokeStyle(2, p.exhausted ? HUD.tired : HUD.edge, 1);
    const xpRatio = Phaser.Math.Clamp(p.xp / p.xpNeeded, 0, 1);
    this.xpFill.width = (BAR_W - 2) * xpRatio;
    this.bankFill.width = (BAR_W - 2) * Phaser.Math.Clamp((p.xp + g.stomach.bank) / p.xpNeeded, 0, 1);

    const st = g.stomach;
    this.stomachFill.width = (BAR_W - 2) * Phaser.Math.Clamp(st.ratio, 0, 1);
    this.stomachFill.fillColor = st.digesting ? HUD.digest : st.full ? HUD.full : st.readyToDigest ? 0xffffff : HUD.food;
    const starving = st.ratio < 0.1;
    this.stomachBack.setStrokeStyle(2, starving ? HUD.hp : HUD.edge, starving ? 0.6 + 0.4 * Math.sin(this.time.now / 100) : 1);
    this.info.setText(
      `Tide ${tideOf(p.level)}  |  ${p.stage ? `${p.stage.name} · ` : ''}Level ${p.level}${legendLevel(p.level) ? ` (Legend ${legendLevel(p.level)})` : ''}  |  HP ${Math.ceil(p.hp)}/${p.maxHp}  |  Bite ${p.biteDamage.toFixed(0)}  |  Swallows up to size ${p.devourSize.toFixed(0)}  |  Kills ${g.stats.kills}`,
    );
    const lv = `LV ${p.level}${legendLevel(p.level) ? ` · LEGEND ${legendLevel(p.level)}` : ''}`;
    if (this.levelBadge.text !== lv) this.levelBadge.setText(lv);
    this.renderPerkIcons(g.perks);
    this.updateCrabArrow();
    // Hidden while the home screen shows the ocean behind it.
    this.cameras.main.setVisible(!g.menuMode);
    if (!g.dead && this.deathLayer.visible) this.hideDeath(); // run restarted elsewhere (R key, bot)
    if (g.dead) {
      this.status.setText('');
    } else if (g.fisher?.hookedPlayer) {
      // Hooked by the Fisher Ape: say how to get free (beta UX bundle, Dec 11).
      const t = hookedHint({ touch: this.sys.game.device.input.touch, pad: pads.inUse, oneHand: this.oneHand });
      this.status.setText(t).setColor('#ff9a8a').setAlpha(0.7 + 0.3 * Math.sin(this.time.now / 120));
    } else if (g.landHero && g.landState === 'water' && g.breath < g.landHero.breathSeconds - 0.5) {
      // A land hero holding its breath at sea.
      if (g.breath > 0) this.status.setText(`Holding breath: ${Math.ceil(g.breath)}s`).setColor(g.breath < 6 ? '#ff9f43' : '#9fe8ff').setAlpha(0.95);
      else this.status.setText('OUT OF BREATH! Get back on land').setColor('#ff6b6b').setAlpha(0.6 + 0.4 * Math.sin(this.time.now / 120));
    } else if (!g.landHero && g.landState !== 'water') {
      const left = BALANCE.land.drySafeSeconds - g.dryTime;
      if (left > 0) this.status.setText(g.landState === 'land' ? `On land: ${Math.ceil(left)}s before you dry out` : '').setColor('#fee761').setAlpha(0.95);
      else this.status.setText('DRYING OUT! Get back in the water').setColor('#ff6b6b').setAlpha(0.6 + 0.4 * Math.sin(this.time.now / 120));
    } else if (p.stunned) {
      this.status.setText('STUNNED!').setColor('#ffd166').setAlpha(1);
    } else if (st.digesting) {
      this.status.setText('Digesting...').setColor('#9fe8ff').setAlpha(1);
    } else if (p.wounded) {
      this.status.setText(g.playerHunted ? 'WOUNDED AND HUNTED! Hide or eat to heal' : 'WOUNDED: eat to heal').setColor('#ff6b6b');
      this.status.setAlpha(0.6 + 0.4 * Math.sin(this.time.now / 120));
    } else if (g.playerHunted) {
      this.status.setText(g.playerHidden ? 'HUNTED (hiding in kelp)' : 'YOU ARE BEING HUNTED!').setColor('#ff6b6b');
      this.status.setAlpha(0.6 + 0.4 * Math.sin(this.time.now / 120));
    } else if (st.starving) {
      this.status.setText('STARVING! Eat something').setColor('#ff6b6b').setAlpha(0.6 + 0.4 * Math.sin(this.time.now / 120));
    } else if (st.readyToDigest) {
      const pct = Math.round((st.restTime / BALANCE.stomach.restSeconds) * 100);
      this.status
        .setText(st.restTime > 0 ? `Digesting in... ${pct}%` : st.full ? 'Stomach full: stay still to digest' : 'Stay still to digest')
        .setColor('#ffffff')
        .setAlpha(0.95);
    } else if (g.depthBlocked) {
      const next = p.stage?.id === 'hatchling' ? 'juvenile' : 'adult';
      this.status.setText(`Too deep for a ${p.stage?.name.toLowerCase() ?? 'baby'}: grow into a ${next} to dive deeper`).setColor('#9fe8ff').setAlpha(0.95);
    } else if (g.inVent && p.hp < p.maxHp) {
      this.status.setText('Warm vent: healing').setColor('#ffb86b').setAlpha(0.95);
    } else if (g.playerHidden) {
      this.status.setText('Hidden in kelp').setColor('#7cff6b').setAlpha(0.9);
    } else {
      this.status.setText('');
    }

    // Pulse the EAT button when something swallowable is in reach.
    const ready = g.mouthState === 'canSwallow' || g.mouthState === 'canBite';
    const ring = g.mouthState === 'canSwallow' ? 0x7cff6b : g.mouthState === 'full' ? 0x8a9aa8 : 0xffa53a;
    this.eatBtn.setStrokeStyle(ready ? 5 : 3, ring, ready ? 1 : 0.65);
    this.eatLabel.setText(g.mouthState === 'canBite' ? 'BITE' : g.mouthState === 'full' ? 'FULL' : 'EAT');

    // Stage ability button (SHELL / LUNGE / ROLL) with its cooldown pie.
    const ab = g.ability;
    // On land a land hero's Lunge is a pounce.
    const abLabel = ab.label === 'LUNGE' && g.landHero && g.landState === 'land' ? 'POUNCE' : ab.label;
    if (this.dashLabel.text !== abLabel) this.dashLabel.setText(abLabel);
    const cd = Phaser.Math.Clamp(ab.ratio, 0, 1);
    this.dashCool.clear();
    if (cd > 0) {
      this.dashCool.fillStyle(0x0a2236, 0.65);
      this.dashCool.slice(this.dashBtn.x, this.dashBtn.y, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cd, false);
      this.dashCool.fillPath();
    }
    this.dashLabel.setAlpha(cd > 0 || !ab.usable ? 0.5 : 1);
  }
}
