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

ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
await b.close();
