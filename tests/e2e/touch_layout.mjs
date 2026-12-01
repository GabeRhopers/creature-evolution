// Android touch controls (Nov 30): on Android browsers the bottom bar covered the joystick and buttons. The game now
// fills only the visible screen (100dvh) and lifts the touch controls above any covered strip at the bottom
// (env(safe-area-inset-bottom), read through a probe the test can pad).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
// An Android tablet in landscape.
const ctx = await b.newContext({ viewport: { width: 1280, height: 752 }, hasTouch: true, isMobile: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });
const p = await ctx.newPage();
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms, arg) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };

await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await waitFor(() => !!window.game?.scene.getScene('Game')?.menuMode, 60000);
await G(() => document.getElementById('btnPlay').click());
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, 30000);
await p.waitForTimeout(800);

const box = () => G(() => {
  const h = window.game.scene.getScene('Hud'), c = window.game.canvas.getBoundingClientRect();
  const bottom = (o) => o.y + (o.radius ?? o.height / 2 ?? 0);
  return { inner: window.innerHeight, canvas: Math.round(c.height), scaleH: window.game.scale.height,
    eat: bottom(h.eatBtn), sprint: bottom(h.sprintBtn), stick: bottom(h.joystick.base), stickOn: h.joystick.base.visible };
});
const a = await box();
ok(Math.abs(a.canvas - a.inner) <= 1 && Math.abs(a.scaleH - a.inner) <= 1, `the game fills exactly the visible screen ${JSON.stringify(a)}`);
ok(a.stickOn && a.eat <= a.scaleH && a.sprint <= a.scaleH && a.stick <= a.scaleH, 'the joystick and buttons are fully on screen');

// A bottom bar covering 40 px: the controls move up by 40.
await G(() => { const s = document.createElement('style'); s.textContent = '.safe-probe{padding-bottom:40px !important}'; document.head.appendChild(s); window.game.scene.getScene('Hud').layout(); });
await p.waitForTimeout(500);
const c = await box();
ok(Math.abs((a.eat - c.eat) - 40) < 1 && Math.abs((a.sprint - c.sprint) - 40) < 1 && Math.abs((a.stick - c.stick) - 40) < 1,
  `a covered strip at the bottom lifts the controls above it ${JSON.stringify(c)}`);
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
