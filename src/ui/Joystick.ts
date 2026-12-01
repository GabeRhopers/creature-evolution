import Phaser from 'phaser';
import { BALANCE } from '../data';

/**
 * Floating virtual joystick (touch). Put a thumb anywhere on the LEFT half of
 * the screen: the stick base appears under it, and dragging the knob steers.
 * Knob distance = swim strength. Releases when the finger lifts.
 *
 * When idle on a touch device, a faded stick sits bottom-left as a hint.
 * Output is read by PlayerController through `x`, `y`, `strength`, `active`.
 */
export class Joystick {
  active = false;
  x = 0;
  y = 0;
  strength = 0;
  /** Pointer currently driving the stick (-1 = none). */
  pointerId = -1;

  private base: Phaser.GameObjects.Arc;
  private knob: Phaser.GameObjects.Arc;
  private zone: Phaser.GameObjects.Zone;
  private homeX = 0;
  private homeY = 0;
  /**
   * Retro D-pad mode (land heroes, Nov 30): a fixed cross of arrows bottom-left instead of the floating stick. A thumb anywhere
   * on the left half points from the cross's center; the direction snaps to the 8 arrows and is always full strength, so
   * walking is steady and "up" means jump, like an old console game.
   */
  dpad = false;
  private pad: Phaser.GameObjects.Graphics;
  private touch = false;
  private lit = '';

  constructor(
    scene: Phaser.Scene,
    private onGrab: (pointerId: number) => void,
    private onRelease: (pointerId: number) => void,
  ) {
    const r = BALANCE.joystick.radius;
    // Invisible touch area on the left half, under the HUD buttons.
    this.zone = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0).setInteractive().setDepth(-10);
    this.base = scene.add.circle(0, 0, r, 0xffffff, 0.08).setStrokeStyle(3, 0xffffff, 0.35).setDepth(50);
    this.knob = scene.add.circle(0, 0, r * 0.42, 0xffffff, 0.3).setStrokeStyle(2, 0xffffff, 0.7).setDepth(51);
    this.pad = scene.add.graphics().setDepth(50).setVisible(false);

    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.pointerId !== -1) return;
      this.pointerId = p.id;
      this.active = true;
      if (!this.dpad) {
        this.base.setPosition(p.x, p.y);
        this.knob.setPosition(p.x, p.y);
      }
      this.setVisualActive(true);
      this.onGrab(p.id);
      if (this.dpad) this.track(p);
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) this.track(p);
    });
    scene.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) this.release();
    });
    this.setVisualActive(false);
  }

  /** Lay out for the current screen size; only shown on touch devices. */
  layout(width: number, height: number, touch: boolean): void {
    this.zone.setSize(width * 0.5, height).setVisible(touch);
    if (touch) this.zone.setInteractive();
    else this.zone.disableInteractive();
    const r = BALANCE.joystick.radius;
    this.homeX = r + 40;
    this.homeY = height - r - 60;
    if (!this.active) {
      this.base.setPosition(this.homeX, this.homeY);
      this.knob.setPosition(this.homeX, this.homeY);
    }
    this.touch = touch;
    this.showMode();
  }

  /** Switch between the floating stick and the retro D-pad. */
  setDpad(on: boolean): void {
    if (on === this.dpad) return;
    if (this.active) this.release();
    this.dpad = on;
    this.showMode();
  }

  private showMode(): void {
    this.base.setVisible(this.touch && !this.dpad);
    this.knob.setVisible(this.touch && !this.dpad);
    this.pad.setVisible(this.touch && this.dpad);
    if (this.dpad) this.drawPad('');
  }

  /** The cross: four arms with arrows; the pressed ones light up (`lit` = letters of the pressed arrows: u, d, l, r). */
  private drawPad(lit: string): void {
    this.lit = lit;
    const g = this.pad;
    const r = BALANCE.joystick.radius;
    const w = r * 0.62;
    g.clear().setPosition(this.homeX, this.homeY);
    g.fillStyle(0x0a2236, 0.45).fillRoundedRect(-w / 2, -r, w, r * 2, 8).fillRoundedRect(-r, -w / 2, r * 2, w, 8);
    g.lineStyle(3, 0xffffff, this.active ? 0.8 : 0.45).strokeRoundedRect(-w / 2, -r, w, r * 2, 8).strokeRoundedRect(-r, -w / 2, r * 2, w, 8);
    const arrow = (dir: string, ax: number, ay: number) => {
      const on = lit.includes(dir);
      g.fillStyle(on ? 0xfee761 : 0xffffff, on ? 1 : 0.6);
      const s = w * 0.32;
      const tip = r * 0.82;
      const base = r * 0.42;
      // Triangle pointing along (ax, ay).
      const px = -ay, py = ax;
      g.fillTriangle(ax * tip, ay * tip, ax * base + px * s, ay * base + py * s, ax * base - px * s, ay * base - py * s);
    };
    arrow('u', 0, -1);
    arrow('d', 0, 1);
    arrow('l', -1, 0);
    arrow('r', 1, 0);
  }

  private track(p: Phaser.Input.Pointer): void {
    const r = BALANCE.joystick.radius;
    if (this.dpad) {
      const dx = p.x - this.homeX;
      const dy = p.y - this.homeY;
      if (Math.hypot(dx, dy) < r * 0.22) {
        this.x = 0;
        this.y = 0;
        this.strength = 0;
        if (this.lit) this.drawPad('');
        return;
      }
      // Snap to the 8 arrows at full strength, a unit direction. Straight arrows get 60-degree slices and diagonals 30, so a
      // thumb drifting a little up while walking stays "right" (an up-diagonal jumps).
      const len = Math.hypot(dx, dy);
      const sx = Math.abs(dy / len) < 0.5 ? Math.sign(dx) : Math.abs(dx / len) < 0.5 ? 0 : Math.sign(dx);
      const sy = Math.abs(dx / len) < 0.5 ? Math.sign(dy) : Math.abs(dy / len) < 0.5 ? 0 : Math.sign(dy);
      const n = Math.hypot(sx, sy) || 1;
      const ux = sx / n;
      const uy = sy / n;
      this.x = ux;
      this.y = uy;
      this.strength = 1;
      const lit = (uy < 0 ? 'u' : uy > 0 ? 'd' : '') + (ux < 0 ? 'l' : ux > 0 ? 'r' : '');
      if (lit !== this.lit) this.drawPad(lit);
      return;
    }
    let dx = p.x - this.base.x;
    let dy = p.y - this.base.y;
    const len = Math.hypot(dx, dy);
    if (len > r) {
      dx = (dx / len) * r;
      dy = (dy / len) * r;
    }
    this.knob.setPosition(this.base.x + dx, this.base.y + dy);
    const s = Math.min(1, len / r);
    if (s < BALANCE.joystick.deadZone) {
      this.x = 0;
      this.y = 0;
      this.strength = 0;
    } else {
      this.x = dx;
      this.y = dy;
      // Remap so strength starts at 0 just outside the dead zone.
      this.strength = (s - BALANCE.joystick.deadZone) / (1 - BALANCE.joystick.deadZone);
    }
  }

  private release(): void {
    const id = this.pointerId;
    this.pointerId = -1;
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.strength = 0;
    this.base.setPosition(this.homeX, this.homeY);
    this.knob.setPosition(this.homeX, this.homeY);
    this.setVisualActive(false);
    if (this.dpad) this.drawPad('');
    this.onRelease(id);
  }

  private setVisualActive(on: boolean): void {
    this.base.setAlpha(on ? 1 : 0.55);
    this.knob.setAlpha(on ? 1 : 0.55);
  }
}
