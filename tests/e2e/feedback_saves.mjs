// Beta (Dec 12): "Send feedback" hands the tester's report to the share sheet (or copies it), and on iPhone/iPad in the
// browser the home screen offers "Keep your saves: add to Home Screen" until dismissed.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const errs = [];
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

// ---- desktop: Send feedback opens the share sheet with the report
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
await ctx.addInitScript(() => {
  window.__shared = [];
  navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); };
});
const p = await ctx.newPage(); p.setDefaultTimeout(60000);
p.on('pageerror', (e) => errs.push(e.message));
const G = (f, a) => p.evaluate(f, a);
await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await p.waitForFunction(() => document.getElementById('home')?.classList.contains('open') && window.game?.scene.getScene('Hud'), null, { timeout: 90000 });
ok(await G(() => !document.getElementById('btnFeedback').hidden), 'the home screen has Send feedback');
ok(await G(() => document.getElementById('btnHomeTip').hidden), 'no Home Screen tip on a desktop browser');
await p.click('#btnFeedback');
await p.waitForFunction(() => window.__shared.length > 0, null, { timeout: 5000 }).catch(() => {});
const shared = await G(() => window.__shared[0] || null);
ok(!!shared && /^Creature Evolution feedback\n/.test(shared.text) && /write here/.test(shared.text) && /-- v\d+\.\d+\.\d+ · /.test(shared.text), 'it opens the share sheet with the report: ' + JSON.stringify(shared?.text?.slice(0, 120)));
// Options > Beta reports has it too
await p.click('#cardOptions');
ok(await G(() => !!document.getElementById('oFeedback')), 'Options > Beta reports has Send feedback');
await p.click('#oFeedback');
ok(await p.waitForFunction(() => window.__shared.length > 1, null, { timeout: 5000 }).then(() => true, () => false), 'and it shares from there');
await G(() => document.getElementById('pClose')?.click());

// Dec 12: after a few runs, the death screen asks once for feedback.
await G(() => {
  const run = { at: '2026-12-12T10:00:00Z', app: '0.96.0', player: 'Player 1', hero: 'crocodile', seconds: 120, level: 4, startLevel: 1, end: 'died' };
  localStorage.setItem('ce.playlog', JSON.stringify([run, run, run]));
  localStorage.removeItem('ce.fbNudge');
});
await G(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
await p.click('#btnPlay');
// Wait until the run has really started (a second of play), so the death lands in this run and not in a scene that is
// about to restart.
await p.waitForFunction(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && !g.dead && g.runTime > 1; }, null, { timeout: 30000 });
await G(() => window.game.scene.getScene('Game').playerDied(null, 'starved'));
const shown = await p.waitForFunction(() => { const h = window.game.scene.getScene('Hud'); return h.deathLayer.visible && h.deathFeedback.visible; }, null, { timeout: 8000 }).then(() => true, () => false);
const why = shown ? '' : ' ' + JSON.stringify(await G(() => { const g = window.game.scene.getScene('Game'), h = window.game.scene.getScene('Hud');
  return { layer: h.deathLayer.visible, ask: h.deathFeedback.visible, dead: g.dead, menu: g.menuMode, runs: JSON.parse(localStorage.getItem('ce.playlog') || '[]').length,
    nudge: localStorage.getItem('ce.fbNudge'), hud: window.game.scene.isActive('Hud'), game: window.game.scene.isActive('Game'), url: location.search }; }));
ok(shown, 'after a few runs the death screen asks: Tell us how it went' + why);
ok(await G(() => localStorage.getItem('ce.fbNudge') === 'shown'), 'the ask is remembered, so it comes once');
const before = await G(() => window.__shared.length);
await G(() => window.game.scene.getScene('Hud').deathFeedback.emit('pointerdown'));
ok(await p.waitForFunction((b) => window.__shared.length > b, before, { timeout: 5000 }).then(() => true, () => false), 'tapping it opens the share sheet with the report');
await G(() => window.game.scene.getScene('Hud').deathAgain.emit('pointerdown'));
await p.waitForFunction(() => !window.game.scene.getScene('Game').dead, null, { timeout: 15000 }).catch(() => {});
await G(() => window.game.scene.getScene('Game').playerDied(null, 'starved'));
await p.waitForFunction(() => window.game.scene.getScene('Hud').deathLayer.visible, null, { timeout: 8000 }).catch(() => {});
ok(await G(() => !window.game.scene.getScene('Hud').deathFeedback.visible), 'the next death screen does not ask again');
await ctx.close();

// ---- iPhone in Safari: the Home Screen tip, until dismissed
const phone = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: IPHONE });
const q = await phone.newPage(); q.setDefaultTimeout(60000);
q.on('pageerror', (e) => errs.push(e.message));
const H = (f, a) => q.evaluate(f, a);
await q.goto('http://localhost:4173/'); await H(() => localStorage.clear()); await q.reload();
await q.waitForFunction(() => document.getElementById('home')?.classList.contains('open'), null, { timeout: 90000 });
ok(await H(() => !document.getElementById('btnHomeTip').hidden), 'iPhone in the browser: the home screen offers to keep the saves');
await H(() => document.getElementById('btnHomeTip').click());
ok(await H(() => /Add to Home Screen/.test(document.querySelector('.panel')?.textContent || '')), 'the panel says how to add it to the Home Screen');
await H(() => document.getElementById('htDone').click());
ok(await H(() => document.getElementById('btnHomeTip').hidden && localStorage.getItem('ce.homeTip') === 'done'), 'Got it hides the tip and remembers it');
await q.reload();
await q.waitForFunction(() => document.getElementById('home')?.classList.contains('open'), null, { timeout: 90000 });
ok(await H(() => document.getElementById('btnHomeTip').hidden), 'it stays hidden after a reload');
await phone.close();

ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
await b.close();
