// One-hand controls (Dec 5): on a phone held upright (auto), the thumb steers from anywhere (even the right side, where
// two-thumb play has buttons), sliding past the ring sprints, a quick tap uses the stage ability, eating is automatic and
// the EAT and SPRINT buttons are gone. Turning to landscape brings two-thumb play back; Options can force On or Off.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
const p = await ctx.newPage(); p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms = 10000, a) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, a).catch(() => false)) return true; await p.waitForTimeout(100); } return false; };
await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await p.waitForFunction(() => window.game?.scene.getScene('Game')?.menuMode, null, { timeout: 60000 });
await G(() => document.getElementById('btnPlay').click());
await p.waitForFunction(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, null, { timeout: 30000 });
await G(() => { const g = window.game.scene.getScene('Game'); g.testMode = true; g.player.invulnTimer = 1e9; });
const cdp = await ctx.newCDPSession(p);
const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
const hud = () => G(() => { const h = window.game.scene.getScene('Hud'); return { one: h.oneHand, eat: h.eatBtn.visible, sprintBtn: h.sprintBtn.visible, ctrl: window.game.scene.getScene('Game').controller.oneHand }; });

let h = await hud();
ok(h.one && h.ctrl, 'a touch phone held upright gets one-hand controls (auto)');
ok(!h.eat && !h.sprintBtn, 'no EAT or SPRINT buttons');

// Steer from the RIGHT side of the screen (two-thumb play only steers on the left half).
const x0 = await G(() => window.game.scene.getScene('Game').player.x);
await tp('touchStart', 300, 600); await p.waitForTimeout(100);
await tp('touchMove', 350, 600);
ok(await waitFor((x0) => window.game.scene.getScene('Game').player.x > x0 + 40, 8000, x0), 'a thumb on the right side steers (swims right)');
ok(await G(() => !window.game.scene.getScene('Game').controller.stick.sprint), 'a short slide does not sprint');
await tp('touchMove', 300 - 70 * 1.6, 600); // past the ring (to the left: the screen is 390 wide)
const sp = await waitFor(() => window.game.scene.getScene('Game').controller.stick.sprint && window.game.scene.getScene('Game').player.isSprinting, 5000);
if (!sp) console.log('DBG', await G(() => { const g = window.game.scene.getScene('Game'); const j = window.game.scene.getScene('Hud').joystick; return JSON.stringify({ jsprint: j.sprint, stick: g.controller.stick, sprinting: g.player.isSprinting, stamina: g.player.stamina, exhausted: g.player.exhausted, base: [j.base.x, j.base.y] }); }));
ok(sp, 'sliding past the ring sprints');
await tp('touchEnd'); await p.waitForTimeout(300);
ok(await G(() => !window.game.scene.getScene('Game').controller.stick.sprint), 'letting go stops sprinting');

// A quick tap uses the stage ability.
await G(() => { const g = window.game.scene.getScene('Game'); g.abilityCooldown = 0; window.__dash = 0; const c = g.controller; const f = c.consumeDash.bind(c); c.consumeDash = () => { const r = f(); if (r) window.__dash++; return r; }; });
await tp('touchStart', 200, 500); await p.waitForTimeout(60); await tp('touchEnd');
ok(await waitFor(() => window.__dash > 0, 3000), 'a quick tap uses the stage ability');
// A long press without sliding does not.
await G(() => { window.__dash = 0; });
await tp('touchStart', 200, 500); await p.waitForTimeout(600); await tp('touchEnd'); await p.waitForTimeout(400);
ok(await G(() => window.__dash === 0), 'a long press is not a tap');

// Eating is automatic: something small right at the mouth gets swallowed with no button.
const eaten0 = await G(() => window.game.scene.getScene('Game').stats.fish ?? 0);
const auto = await waitFor(() => {
  const g = window.game.scene.getScene('Game');
  const m = g.player.mouthPoint();
  const prey = g.creatures.find((c) => !c.isPlayer && c.fish.active && g.player.canSwallow?.(c.fish.size));
  if (prey) prey.fish.setPosition(m.x, m.y);
  return g.mouthState === 'canSwallow' || (g.stats.fish ?? 0) > 0;
}, 8000);
ok(auto && await waitFor((n) => (window.game.scene.getScene('Game').stats.fish ?? 0) > n, 8000, eaten0), 'eating is automatic (a fish at the mouth is swallowed with no button)');

// Landscape: back to two thumbs.
await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(800);
h = await hud();
ok(!h.one && h.eat && h.sprintBtn, 'turned sideways: two-thumb controls with EAT and SPRINT');
// Options: force On in landscape.
await G(() => { localStorage.setItem('ce.onehand', 'on'); window.game.scene.getScene('Hud').relayout(); });
h = await hud();
ok(h.one && !h.eat, 'One-hand set to On: one hand even sideways');
await G(() => { localStorage.setItem('ce.onehand', 'off'); window.game.scene.getScene('Hud').relayout(); });
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(800);
h = await hud();
ok(!h.one && h.eat, 'One-hand set to Off: two thumbs even upright');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
