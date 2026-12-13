// Beta step 3 (Dec 11): a brand-new player's first visit.
// 1. The recorded music is not part of the first load: the home screen shows without it, then it arrives in the background.
// 2. A brand-new player who picks the Drifter Raptor (a land hero, starting on an island with no plankton) is taught to
//    walk, eat a small animal and level up; the water-only plankton step is skipped. In the sea, a one-time air tip.
// 3. On an upright phone the help line wraps instead of running off the screen.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const errs = [];

// ---- 1 + 2: desktop, keyboard
const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
p.on('pageerror', (e) => errs.push(e.message));
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (f, a, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await G(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
const coach = () => G(() => { const t = window.game.scene.getScene('Hud').children.getByName('coach'); return t && t.alpha > 0 ? t.text : ''; });
// Slow the music file down so the order is visible: the home screen must not wait for it.
let musicAsked = 0;
await p.route('**/music-aquaria.mp3', async (r) => { musicAsked++; await new Promise((res) => setTimeout(res, 8000)); await r.continue(); });
await p.goto('http://localhost:4173/');
await G(() => localStorage.clear());
await p.reload();
ok(await waitFor(() => document.getElementById('home')?.classList.contains('open') && !!window.game?.scene.getScene('Hud')), 'the home screen shows');
ok(await G(() => !window.game.scene.getScene('Hud').cache.audio.exists('music')), 'it did not wait for the music file');
// UX bundle (Dec 11): a brand-new player starts on Easy.
ok(await G(() => document.querySelector('[data-diff=easy]')?.getAttribute('aria-pressed') === 'true'), 'a brand-new player starts on Easy');
// (musicAsked lives in Node, not the page: check it outside the page function.)
// On CI's software renderer, decoding the MP3 while the game runs takes about 35 s (CI runs, Dec 11); a phone is far faster.
ok(await waitFor(() => window.game.scene.getScene('Hud').cache.audio.exists('music'), undefined, 90000), `the music file arrives in the background (asked ${musicAsked} time(s))`);
ok(await waitFor(() => !!window.game.scene.getScene('Hud').music), 'and the soundtrack gets it');

await G(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
await G(() => { if (!document.getElementById('creatures').classList.contains('open')) document.getElementById('btnCreature').click(); });
await p.click('[data-hero="raptor"]'); await p.waitForTimeout(500);
await p.click('#btnPlay');
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.landState === 'land'; });
await G(() => { const g = window.game.scene.getScene('Game'); g.player.invulnTimer = 1e9; });
ok(await waitFor(() => /arrow keys, up to jump/.test(window.game.scene.getScene('Hud').children.getByName('coach').text)), 'a new raptor player is told how to walk: ' + (await coach()));
await G(() => { window.game.scene.getScene('Hud').coachMoved = 500; });
ok(await waitFor(() => /small animal.*press Space to bite/.test(window.game.scene.getScene('Hud').children.getByName('coach').text)), 'then: eat a small animal (not the plankton step): ' + (await coach()));
// eating an animal on land counts as a fish and a bite (LandLifeSystem -> host.eat)
await G(() => { const g = window.game.scene.getScene('Game'); g.stats.fish = 1; g.playerBites = 1; });
ok(await waitFor(() => /level up/.test(window.game.scene.getScene('Hud').children.getByName('coach').text)), 'then: level up');
await G(() => { const g = window.game.scene.getScene('Game'); g.grantXp(g.player.xpNeeded + 1); });
ok(await waitFor(async () => JSON.parse(localStorage.getItem('ce.save.profile')).data.settings.coachDone === true), 'the land steps finish and are saved');
// first swim: the air tip, once
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, i = g.terrain.islands.islandAt(pl.x); g.landState = 'water'; pl.arcadeBody.reset(i.left - 200, g.terrain.surfaceY + 300); pl.arcadeBody.setVelocity(0, 0); });
ok(await waitFor(() => /hold your breath/.test(window.game.scene.getScene('Hud').children.getByName('coach').text), undefined, 20000), 'in the sea: a one-time tip about air');
ok(await waitFor(async () => (JSON.parse(localStorage.getItem('ce.save.profile')).data.settings.tipsSeen || []).includes('air')), 'the air tip is remembered');
await p.close();

// ---- 3: an upright phone (one-hand controls on by default)
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const q = await ctx.newPage(); q.setDefaultTimeout(60000);
q.on('pageerror', (e) => errs.push(e.message));
const H = (f, a) => q.evaluate(f, a);
await q.goto('http://localhost:4173/'); await H(() => localStorage.clear()); await q.reload();
await q.waitForFunction(() => window.game?.scene.getScene('Game')?.menuMode && window.game.scene.getScene('Hud'), null, { timeout: 60000 });
await H(() => document.getElementById('btnPlay').click());
await q.waitForFunction(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, null, { timeout: 30000 });
await q.waitForTimeout(500);
const hint = await H(() => { const h = window.game.scene.getScene('Hud').hint; const r = h.getBounds(); return { right: r.right, bottom: r.bottom, w: window.game.scale.width, h: window.game.scale.height, lines: h.getWrappedText().length, text: h.text }; });
ok(hint.right <= hint.w && hint.bottom <= hint.h, `the help line fits on a 390 px phone ${JSON.stringify(hint)}`);
// UX bundle (Dec 11): hooked by the Fisher Ape, the top line says how to get free (one hand: sprint by sliding far).
// (Test browsers never get a surprise visit, so the hook flag stays as set while the boat is away.)
await H(() => { window.game.scene.getScene('Game').fisher.hookedPlayer = true; });
ok(await q.waitForFunction(() => /HOOKED! Slide far/.test(window.game.scene.getScene('Hud').status.text), null, { timeout: 5000 }).then(() => true, () => false), 'hooked: the top line says how to get free');
await H(() => { window.game.scene.getScene('Game').fisher.hookedPlayer = false; });
// One-hand controls Off while upright: suggest turning the phone
await H(() => { localStorage.setItem('ce.onehand', 'off'); window.game.scene.getScene('Hud').relayout(); });
ok(await H(() => /Turn your phone sideways/.test(window.game.scene.getScene('Hud').hint.text)), 'one-hand off and upright: the help line suggests turning the phone');
await ctx.close();

ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
await b.close();
