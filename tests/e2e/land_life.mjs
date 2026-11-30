// Life on the islands and air under the sea (Nov 30): critters walk the Home Island, the raptor bites one with EAT and eats it
// (XP, a popup), they run from it, and under the water an air spot refills its breath. Breath lasts 60 s now.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms, arg) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };
const shots = process.env.SHOTS;

await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await waitFor(() => !!window.game?.scene.getScene('Game')?.menuMode, 60000);
await G(() => { document.getElementById('btnCreature').click(); document.querySelector('[data-hero="raptor"]').click(); });
await p.waitForTimeout(400); await G(() => document.getElementById('btnPlay').click());
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.landState === 'land'; }, 30000);
await G(() => { const g = window.game.scene.getScene('Game'); g.player.invulnTimer = 1e9; g.creatures.forEach((c) => { if (c.brain) c.fish.setPosition(c.fish.x + 30000, 3000); }); });

ok(await G(() => window.game.scene.getScene('Game').landLife.critters.length) > 20, 'islands have critters');
ok(await waitFor(() => window.game.scene.getScene('Game').landLife.visibleCritters() > 0, 5000), 'critters walk on the Home Island');
ok(await G(() => window.game.scene.getScene('Game').landHero.breathSeconds) === 60, 'the raptor holds its breath for 60 s');
if (shots) await p.screenshot({ path: `${shots}/land_life_home.png` });

// They run from it.
const fled = await G(() => {
  const g = window.game.scene.getScene('Game'), ll = g.landLife, pl = g.player;
  const c = ll.critters.find((k) => k.gone <= 0 && k.img.visible);
  c.s.x = pl.x + 60; return true;
});
ok(fled && await waitFor(() => window.game.scene.getScene('Game').landLife.critters.some((k) => k.s.fleeing), 3000), 'a critter runs from the raptor');

// Bite one: hold it still in front of the mouth, press EAT.
await G(() => { const g = window.game.scene.getScene('Game'); g.landLife.cfg.fleeRadius = 0; g.player.heading = 0; });
const before = await G(() => { const g = window.game.scene.getScene('Game'); return { xp: g.player.xp, lvl: g.player.level, gone: g.landLife.critters.filter((k) => k.gone > 0).length }; });
await G(() => {
  const g = window.game.scene.getScene('Game'), ll = g.landLife, m = g.player.mouthPoint();
  // One on the same run of ground as the raptor (the island has steps).
  const feet = g.player.y + g.player.arcadeBody.halfHeight * 0.85;
  const c = ll.critters.filter((k) => k.gone <= 0 && k.img.visible).sort((a, b) => Math.abs(a.span.y - feet) - Math.abs(b.span.y - feet))[0];
  c.s.x = m.x + 4; c.s.moving = false; c.s.t = 99; window.__ate = 0;
});
await p.keyboard.down('Space'); await p.waitForTimeout(200); await p.keyboard.up('Space');
ok(await waitFor((bf) => window.game.scene.getScene('Game').landLife.critters.filter((k) => k.gone > 0).length > bf.gone, 5000, before), 'EAT on land bites a critter and eats it');
const after = await G(() => { const g = window.game.scene.getScene('Game'); return { xp: g.player.xp, lvl: g.player.level }; });
ok(after.lvl > before.lvl || after.xp > before.xp, `it gives XP (${before.xp} -> ${after.xp})`);
if (shots) await p.screenshot({ path: `${shots}/land_life_bite.png` });

// Air spot: underwater with little breath left, in the bubbles, breath comes back.
const at = await G(() => {
  const g = window.game.scene.getScene('Game'), s = g.landLife.spots[2];
  g.landState = 'water'; g.player.arcadeBody.moves = true; g.player.arcadeBody.reset(s.x, s.y); g.player.arcadeBody.setVelocity(0, 0); g.breath = 3; g.cameras.main.centerOn(s.x, s.y);
  return { x: s.x, y: s.y };
});
ok(await waitFor(() => window.game.scene.getScene('Game').breath > 10, 8000), 'an air spot under the water refills its breath');
ok(await G(() => window.game.scene.getScene('Game').children.list.some((o) => o.name === 'air-spot' && o.visible)), 'the air spot is drawn for the raptor');
if (shots) await p.screenshot({ path: `${shots}/land_life_air.png` });
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
