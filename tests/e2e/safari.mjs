// Beta, Dec 13: the game in Safari's engine (WebKit) on an iPhone-sized touch screen. Every other suite runs in Chrome;
// family testers on iPhones play in Safari, so this checks that the first visit, a run, a save and the death screen
// work there too. Runs in its own CI job ("safari (iPhone)"), with Playwright's WebKit build.
import { webkit, devices } from 'playwright-core';
const b = await webkit.launch();
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const errs = [];
const ctx = await b.newContext({ ...devices['iPhone 13'] });
const p = await ctx.newPage();
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
// WebKit reports a fetch cut off by a page reload as "... due to access control checks"; those come from the test's own
// reloads (the home screen was still loading creature looks), not from the game.
let reloading = false;
const reload = async () => { reloading = true; await p.reload(); await p.waitForTimeout(500); reloading = false; };
p.on('pageerror', (e) => { if (!(reloading && /due to access control checks/.test(e.message))) errs.push(e.message); });
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (f, a, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await G(f, a).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
const shot = (name) => p.screenshot({ path: `/home/claude/stages/${name}.png` }).catch(() => {});

// 1. First visit: the home screen, with the iPhone "keep your saves" tip.
await p.goto('http://localhost:4173/');
await G(() => localStorage.clear());
await reload();
ok(await waitFor(() => document.getElementById('home')?.classList.contains('open') && !!window.game?.scene.getScene('Game'), null, 90000), 'Safari: the home screen shows');
const renderer = await G(() => (window.game.renderer.type === 2 ? 'WebGL' : 'Canvas'));
console.log('renderer: ' + renderer);
ok(await G(() => !document.getElementById('btnHomeTip').hidden), 'Safari on iPhone: the home screen offers to keep the saves');
ok(await G(() => window.game.device.input.touch), 'it is a touch screen');
await shot('safari_home');

// 2. A run starts and the hero swims.
await G(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
await p.tap('#btnPlay');
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.runTime > 1; }, null, 60000), 'tapping Play starts a run');
const x0 = await G(() => window.game.scene.getScene('Game').player.x);
await p.keyboard.down('ArrowRight'); await p.waitForTimeout(2000); await p.keyboard.up('ArrowRight');
const x1 = await G(() => window.game.scene.getScene('Game').player.x);
ok(Math.abs(x1 - x0) > 40, `the hero swims (moved ${Math.round(x1 - x0)} px)`);
ok(await G(() => { const g = window.game.scene.getScene('Game'); return g.game.loop.actualFps > 5; }), 'the game keeps running');
await shot('safari_run');

// 3. The run is saved and continues after a reload (localStorage in Safari).
ok(await G(() => window.game.scene.getScene('Game').checkpoint(true)), 'the run saves');
ok(await G(() => Object.keys(localStorage).some((k) => k.startsWith('ce.save.run.'))), 'the save is in storage');
await reload();
ok(await waitFor(() => !document.getElementById('btnContinue').hidden, null, 90000), 'after a reload, Continue is offered');
await p.tap('#btnContinue');
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, null, 60000), 'Continue goes back into the run');

// 4. The death screen shows.
await waitFor(() => window.game.scene.getScene('Game').runTime > 1, null, 15000);
await G(() => window.game.scene.getScene('Game').playerDied(null, 'starved'));
ok(await waitFor(() => window.game.scene.getScene('Hud').deathLayer.visible, null, 10000), 'the death screen shows');
await shot('safari_death');

// 5. Picking the Great Hammerhead on an iPhone (Rhopers, Jan 1: "I see the shark but it always loads the crocodile"):
// a fresh page, a real tap on the last card of the gallery, then Play. The run must be the hammerhead, drawn with its own art.
{
  const q = await ctx.newPage();
  const warns = [];
  q.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warns.push(m.text()); });
  q.on('pageerror', (e) => errs.push(e.message));
  const H = (f, a) => q.evaluate(f, a);
  const until = async (f, a, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await H(f, a).catch(() => false)) return true; await q.waitForTimeout(200); } return false; };
  await q.goto('http://localhost:4173/');
  await until(() => document.getElementById('home')?.classList.contains('open') && !!window.game?.scene.getScene('Game'), null, 90000);
  await q.waitForTimeout(1500);
  await q.tap('#btnCreature');
  await q.waitForTimeout(500);
  await H(() => document.querySelector('[data-hero="hammerhead"]').scrollIntoView({ block: 'end' }));
  await q.waitForTimeout(600);
  const hit = await H(() => { const b = document.querySelector('[data-hero="hammerhead"]').getBoundingClientRect(); const x = b.left + b.width / 2, y = Math.min(b.bottom - 8, window.innerHeight - 8); const e = document.elementFromPoint(x, y); return { x, y, top: b.top, bottom: b.bottom, vh: window.innerHeight, on: e?.closest('[data-hero]')?.dataset.hero ?? (e?.id || e?.tagName) }; });
  console.log('tap point on the hammerhead card: ' + JSON.stringify(hit));
  ok(hit.on === 'hammerhead', "nothing covers the bottom of the Great Hammerhead's card (the sticky Close button sits below it): " + hit.on);
  await q.screenshot({ path: '/home/claude/stages/safari_picker.png' }).catch(() => {});
  await q.tap('[data-hero="hammerhead"]');
  await q.waitForTimeout(600);
  ok(await H(() => document.getElementById('creatureName').textContent === 'Great Hammerhead'), 'the home card shows the Great Hammerhead after the tap');
  await q.tap('#btnPlay');
  ok(await until(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.runTime > 1; }, null, 60000), 'Play starts a run');
  const s = await H(() => { const pl = window.game.scene.getScene('Game').player; return { species: pl.species.id, tex: pl.texture.key, frame: pl.frame.name }; });
  ok(s.species === 'hammerhead' && s.tex === 'stage_hammerhead_hatchling', 'Safari: the run is the Great Hammerhead in its own art: ' + JSON.stringify(s));
  await q.screenshot({ path: '/home/claude/stages/safari_hammerhead.png' }).catch(() => {});
  if (warns.length) console.log('console: ' + warns.slice(0, 8).join(' | '));
}

ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
await b.close();
