// One-hand controls, part 3 (Dec 5): a land hero (the raptor) on an upright phone. The D-pad floats to where the thumb
// lands (slide sideways to walk, up to jump), a quick tap pounces, biting land animals is automatic, there are no EAT or
// SPRINT buttons, gates are gnawed automatically, and "One-hand thumb: Left" moves the ability button to the left.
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
await G(() => { document.getElementById('btnCreature').click(); document.querySelector('[data-hero="raptor"]').click(); });
await p.waitForTimeout(500); await G(() => document.getElementById('btnPlay').click());
await p.waitForFunction(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.landState === 'land'; }, null, { timeout: 30000 });
const calm = () => G(() => { const g = window.game.scene.getScene('Game'); g.testMode = true; g.player.invulnTimer = 1e9; g.placeOnHomeIsland(); g.landLife.critters.forEach((k) => { if (g.landLife.cfg.kinds[k.kind].hostile) k.mode = 'rest', k.mt = 99; }); });
await calm();
const cdp = await ctx.newCDPSession(p);
const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });

const h = await G(() => { const h = window.game.scene.getScene('Hud'); return { one: h.oneHand, dpad: h.joystick.dpad, eat: h.eatBtn.visible, sprint: h.sprintBtn.visible }; });
ok(h.one && h.dpad, 'the raptor on an upright phone: one hand, with the land D-pad');
ok(!h.eat && !h.sprint, 'no EAT or SPRINT buttons on land either');

// The pad floats to where the thumb lands; sliding right walks.
const x0 = await G(() => window.game.scene.getScene('Game').player.x);
await tp('touchStart', 260, 420); await p.waitForTimeout(120);
ok(await G(() => { const j = window.game.scene.getScene('Hud').joystick; return Math.abs(j.padX - 260) < 2 && Math.abs(j.padY - 420) < 2; }), 'the D-pad appears under the thumb');
await tp('touchMove', 320, 422);
ok(await waitFor((x0) => window.game.scene.getScene('Game').player.x > x0 + 30, 8000, x0), 'sliding sideways walks');
// Up jumps.
await tp('touchMove', 262, 360);
ok(await waitFor(() => window.game.scene.getScene('Game').landState === 'air', 8000), 'sliding up jumps');
await tp('touchEnd'); await p.waitForTimeout(800);

// A quick tap pounces (the stage ability).
await calm(); await p.waitForTimeout(500);
await G(() => { const g = window.game.scene.getScene('Game'); g.abilityCooldown = 0; window.__dash = 0; const c = g.controller; const f = c.consumeDash.bind(c); c.consumeDash = () => { const r = f(); if (r) window.__dash++; return r; }; });
await tp('touchStart', 200, 500); await p.waitForTimeout(60); await tp('touchEnd');
ok(await waitFor(() => window.__dash > 0, 3000), 'a quick tap pounces');

// Biting land animals is automatic: a chicken right at the jaws gets eaten.
await calm(); await p.waitForTimeout(800);
// (An animal on the raptor's own walkway, kept right at its jaws; one from another island would walk back to its own.)
const bitten = await waitFor(() => {
  const g = window.game.scene.getScene('Game');
  const m = g.player.mouthPoint();
  const prey = window.__prey ?? g.landLife.critters.find((k) => !g.landLife.cfg.kinds[k.kind].hostile && k.gone <= 0 && k.img.visible && k.span.x0 <= m.x && m.x <= k.span.x1);
  if (!prey) {
    // None on this walkway: stand next to the nearest calm animal instead.
    const k = g.landLife.critters.find((k) => !g.landLife.cfg.kinds[k.kind].hostile && k.gone <= 0 && k.img.visible);
    if (k) g.player.setPosition(Math.min(k.span.x1 - 10, Math.max(k.span.x0 + 10, k.s.x - 30)), k.img.y - g.player.size);
    return false;
  }
  window.__prey = prey;
  prey.s.x = m.x; prey.mode = 'rest'; prey.mt = 99;
  return prey.gone > 0;
}, 10000);
ok(bitten, 'a land animal at the jaws is bitten with no button');

// Gates: gnawing is automatic in one hand (the gate only acts when you are at it).
ok(await G(() => window.game.scene.getScene('Game').gates.host.biting() === true), 'gates are gnawed automatically in one hand');

// Left thumb: the ability button moves to the left side.
await G(() => { localStorage.setItem('ce.onehandside', 'left'); window.game.scene.getScene('Hud').relayout(); });
ok(await G(() => window.game.scene.getScene('Hud').dashBtn.x < 390 / 2), 'One-hand thumb: Left puts the ability button on the left');
await G(() => { localStorage.removeItem('ce.onehandside'); window.game.scene.getScene('Hud').relayout(); });
ok(await G(() => window.game.scene.getScene('Hud').dashBtn.x > 390 / 2), 'and Right puts it back');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
