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
// A level-up perk choice would pause the game: pick the first one at once.
await G(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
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
// CI runs at a few frames a second: a tap can fall between two frames, so tap again (up to 4 times) if needed.
let ate1 = false;
for (let tries = 0; tries < 4 && !ate1; tries++) {
  await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.pendingBites.has(g.playerCreature) && g.player.biteCooldown <= 0; }, 8000);
  await p.keyboard.down('Space'); await p.waitForTimeout(400); await p.keyboard.up('Space');
  ate1 = await waitFor((bf) => window.game.scene.getScene('Game').landLife.critters.filter((k) => k.gone > 0).length > bf.gone, 4000, before);
}
if (!ate1) console.log('debug', await G(() => { const g = window.game.scene.getScene('Game'), m = g.player.mouthPoint(), b = g.pendingBites.get(g.playerCreature);
  return JSON.stringify({ ls: g.landState, m: [m.x | 0, m.y | 0], cd: g.player.biteCooldown, bite: b ? b.phase : null, paused: window.game.scene.isPaused('Game'), focus: document.activeElement?.id,
    near: g.landLife.critters.filter((k) => k.img.visible).map((k) => [k.kind, k.s.x | 0, k.span.y, k.gone]).slice(0, 6) }); }));
ok(ate1, 'EAT on land bites a critter and eats it');
// Every kind can be eaten: bring one of each in front of the jaws (on the raptor's own ground) and bite.
for (const kind of ['chicken', 'lizard', 'crab', 'penguin']) {
  // Ready to bite again (the game runs slowly in CI): no bite in progress, cooldown over.
  await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.pendingBites.has(g.playerCreature) && g.player.biteCooldown <= 0; }, 8000);
  const okKind = await G((kind) => {
    const g = window.game.scene.getScene('Game'), ll = g.landLife, m = g.player.mouthPoint();
    const feet = g.player.y + g.player.arcadeBody.halfHeight * 0.85;
    const c = ll.critters.find((k) => k.kind === kind && k.gone <= 0);
    if (!c) return false;
    c.span = { ...c.span, x0: m.x - 200, x1: m.x + 200, y: feet }; c.s.x = m.x + 6; c.s.moving = false; c.s.t = 99;
    c.img.setVisible(true).setPosition(c.s.x, feet);
    window.__k = c; return true;
  }, kind);
  // CI runs at a few frames a second: a short tap can fall between two frames, so tap again (up to 4 times) if needed.
  let eaten = false;
  for (let tries = 0; tries < 4 && okKind && !eaten; tries++) {
    await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.pendingBites.has(g.playerCreature) && g.player.biteCooldown <= 0; }, 8000);
    await G(() => { const g = window.game.scene.getScene('Game'), m = g.player.mouthPoint(), k = window.__k; k.s.x = m.x + 6; k.img.setPosition(k.s.x, k.span.y); });
    await p.keyboard.down('Space'); await p.waitForTimeout(400); await p.keyboard.up('Space');
    eaten = await waitFor(() => window.__k.gone > 0, 4000);
  }
  if (!eaten) console.log('debug', kind, await G(() => { const g = window.game.scene.getScene('Game'), m = g.player.mouthPoint(), k = window.__k, b = g.pendingBites.get(g.playerCreature);
    return JSON.stringify({ ls: g.landState, m: [m.x | 0, m.y | 0], k: [k.s.x | 0, k.span.y, k.img.visible, k.gone], cd: g.player.biteCooldown, b: b ? b.phase : null, paused: window.game.scene.isPaused('Game') }); }));
  ok(eaten, `a ${kind} can be eaten`);
}
const after = await G(() => { const g = window.game.scene.getScene('Game'); return { xp: g.player.xp, lvl: g.player.level }; });
ok(after.lvl > before.lvl || after.xp > before.xp, `it gives XP (${before.xp} -> ${after.xp})`);
if (shots) await p.screenshot({ path: `${shots}/land_life_bite.png` });

// Fighters: a Wild Boar or Monitor Lizard snorts, charges and hurts the raptor; a pounce (Lunge on land) and bites beat it.
const fighter = await G(() => {
  const g = window.game.scene.getScene('Game'), ll = g.landLife;
  const f = ll.critters.find((k) => ll.cfg.kinds[k.kind].hostile);
  if (!f) return null;
  window.__f = f; g.player.invulnTimer = 0; g.player.hp = g.player.maxHp;
  // Stand on its run, a little away from it, facing it.
  const x = Math.max(f.span.x0 + 40, f.s.x - 160);
  g.landState = 'land'; g.player.arcadeBody.reset(x, f.span.y - g.player.arcadeBody.halfHeight * 0.85); g.player.heading = 0;
  g.cameras.main.centerOn(x, f.span.y);
  return { kind: f.kind, count: ll.critters.filter((k) => ll.cfg.kinds[k.kind].hostile).length };
});
ok(!!fighter && fighter.count >= 3, `islands have fighters (${JSON.stringify(fighter)})`);
ok(await waitFor(() => window.__f.mode === 'windup' || window.__f.mode === 'charge', 6000), 'it sees the raptor and snorts');
const hp0 = await G(() => window.game.scene.getScene('Game').player.maxHp);
ok(await waitFor((h) => window.game.scene.getScene('Game').player.hp < h, 15000, hp0), 'it charges and hurts the raptor');
if (shots) await p.screenshot({ path: `${shots}/land_life_boar.png` });
// Beat it: land, face it, pounce and bite until it is eaten.
let beaten = false;
for (let i = 0; i < 12 && !beaten; i++) {
  await waitFor(() => window.game.scene.getScene('Game').landState === 'land', 8000);
  await G(() => { const g = window.game.scene.getScene('Game'), f = window.__f; g.player.invulnTimer = 9; g.player.hp = g.player.maxHp; g.player.dashCooldown = 0; g.player.stamina = 100;
    g.player.heading = f.s.x >= g.player.x ? 0 : Math.PI; const m = g.player.mouthPoint(); f.s.x = m.x + (f.s.x >= g.player.x ? 10 : -10); f.mode = 'rest'; f.mt = 3; });
  await G(() => { window.game.scene.getScene('Game').useAbility(); });
  await p.waitForTimeout(400);
  await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.pendingBites.has(g.playerCreature) && g.player.biteCooldown <= 0; }, 8000);
  await p.keyboard.down('Space'); await p.waitForTimeout(150); await p.keyboard.up('Space');
  beaten = await waitFor(() => window.__f.gone > 0, 3000);
}
ok(beaten, 'a pounce and bites beat it, and it is eaten');

// Getting on the islands is easy: from the water beside the Home Island, jump out (up) and push toward it: the raptor climbs on.
await G(() => {
  const g = window.game.scene.getScene('Game'), isl = g.terrain.islands.list.find((i) => i.shape === 'home');
  // Find the island's right edge at the waterline and swim just beside it.
  const right = isl.left + isl.width;
  g.landState = 'water'; g.player.arcadeBody.moves = true;
  g.player.arcadeBody.reset(right + 40, 288 + 30); g.player.arcadeBody.setVelocity(0, -60); g.breath = 60;
  g.cameras.main.centerOn(right, 288);
});
await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowLeft');
const climbed = await waitFor(() => { const g = window.game.scene.getScene('Game'); return g.landState === 'land' && g.terrain.islands.islandAt(g.player.x)?.shape === 'home'; }, 15000);
await p.keyboard.up('ArrowLeft'); await p.keyboard.up('ArrowUp');
ok(climbed, 'from the water beside an island, up + toward it climbs onto it');
if (shots) await p.screenshot({ path: `${shots}/land_life_climb.png` });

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
