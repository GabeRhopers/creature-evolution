// Getting onto the islands (Jan 1, 2027; Rhopers: "going into the islands is very hard"). Real input only, no placing on
// land: each creature starts in the water beside an island and the player's keys (or thumb) do the rest.
//   1. Keyboard (1280 x 800): crocodile hatchling and adult, Great Hammerhead adult, White Shark juvenile, Drifter Raptor
//      adult. Sprint + up + toward the island (or straight up) beside the Home Island, a sand island, a mangrove and an
//      iceberg: each one ends up standing on that island.
//   2. On land, a plain push up (no sprint) hops a sea creature up the next step.
//   3. The coach's one-time island tip shows when you swim up beside an island.
//   4. A phone held upright (390 x 844, one-hand controls, real touches): a grown Great Hammerhead slides up and toward
//      the Home Island past the ring (sprint) and lands on it.
// Screenshots: /home/claude/stages/island_*.png (uploaded by CI with the hero screenshots).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const errs = [];

async function open(hero, level, ctxOpts = { viewport: { width: 1280, height: 800 } }) {
  const ctx = await b.newContext(ctxOpts);
  await ctx.addInitScript(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
  const p = await ctx.newPage();
  p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000); // slow CI runners
  p.on('pageerror', (e) => errs.push(`${hero}: ${e.message}`));
  const G = (f, a) => p.evaluate(f, a);
  const waitFor = async (fn, ms, a) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, a).catch(() => false)) return true; await p.waitForTimeout(100); } return false; };
  await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
  await p.waitForFunction(() => window.game?.scene.getScene('Game')?.menuMode, null, { timeout: 60000 });
  await G((hero) => { document.getElementById('btnCreature').click(); document.querySelector(`[data-hero="${hero}"]`).click(); }, hero);
  await p.waitForTimeout(500);
  await G(() => document.getElementById('btnPlay').click());
  await p.waitForFunction(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, null, { timeout: 30000 });
  if (level > 1) {
    await G((lv) => { const g = window.game.scene.getScene('Game'); g.player.setLevel(lv); g.grantXp(g.player.xpNeeded + 1); }, level - 1);
    await waitFor((lv) => window.game.scene.getScene('Game').player.level === lv, 8000, level);
    await waitFor(() => window.game.scene.getScene('Game').evolveLock <= 0, 20000);
  }
  // No fights or hunger in the way: this suite is about the jump.
  await G(() => { const g = window.game.scene.getScene('Game'); g.testMode = true; g.player.invulnTimer = 1e9; });
  return { ctx, p, G, waitFor };
}

/** Put the creature in the water beside an island (no velocity) and return which island. */
const place = (G, shape, side, gap, depth) => G(([shape, side, gap, depth]) => {
  const g = window.game.scene.getScene('Game'), pl = g.player, S = g.terrain.surfaceY;
  const i = g.terrain.islands.list.find((x) => x.shape === shape);
  const d = side === 'left' ? 1 : -1, edge = side === 'left' ? i.left : i.left + i.width;
  g.landState = 'water'; g.dryTime = 0; g.breath = 60; pl.arcadeBody.moves = true;
  pl.arcadeBody.reset(edge - d * (gap + pl.size), S + depth); pl.arcadeBody.setVelocity(0, 0);
  pl.heading = -Math.PI / 2; pl.stamina = 100; pl.exhausted = false; pl.invulnTimer = 1e9;
  g.creatures.forEach((c) => { if (c.brain && Math.abs(c.fish.x - edge) < 900) c.fish.setPosition(edge + d * 1600, S + 1500); });
  g.cameras.main.centerOn(edge, S);
  return { index: i.index, d, size: Math.round(pl.size) };
}, [shape, side, gap, depth]);

const onIsland = (index) => { const g = window.game.scene.getScene('Game'); return g.landState === 'land' && g.terrain.islands.islandAt(g.player.x)?.index === index; };

// 1. Keyboard.
const cases = [
  // hero, level, [island, side, aim]...
  ['crocodile', 1, [['home', 'left', 'diagonal'], ['mangrove', 'right', 'up']]],
  ['crocodile', 25, [['home', 'left', 'diagonal'], ['small', 'right', 'up'], ['peak', 'left', 'diagonal']]],
  ['hammerhead', 25, [['home', 'right', 'diagonal'], ['mangrove', 'left', 'diagonal'], ['medium', 'left', 'up']]],
  ['white_shark', 15, [['large', 'left', 'diagonal'], ['peak', 'right', 'up']]],
  ['raptor', 25, [['home', 'left', 'diagonal'], ['small', 'right', 'up']]],
];
let first = true;
for (const [hero, level, tries] of cases) {
  const { ctx, p, G, waitFor } = await open(hero, level);
  const land = hero === 'raptor';
  for (const [shape, side, aim] of tries) {
    const s = await place(G, shape, side, aim === 'up' ? 30 : 140, aim === 'up' ? 160 : 140);
    const keys = [...(land ? [] : ['Shift']), 'ArrowUp', ...(aim === 'diagonal' ? [s.d > 0 ? 'ArrowRight' : 'ArrowLeft'] : [])];
    for (const k of keys) await p.keyboard.down(k);
    const got = await waitFor(onIsland, 10000, s.index);
    for (const k of keys) await p.keyboard.up(k);
    const st = got ? '' : ' ' + JSON.stringify(await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player; return { st: g.landState, x: Math.round(pl.x), y: Math.round(pl.y), on: g.terrain.islands.islandAt(pl.x)?.shape ?? null }; }));
    ok(got, `${hero} level ${level} (size ${s.size}): ${land ? 'up' : 'sprint + up'}${aim === 'diagonal' ? ' + toward it' : ' (straight up)'} beside the ${shape} island's ${side} side lands on it${st}`);
    if (got && first) { first = false; await p.waitForTimeout(300); await p.screenshot({ path: `/home/claude/stages/island_${hero}_${shape}.png` }).catch(() => {}); }
  }

  if (hero === 'crocodile' && level === 25) {
    // 2. On land: a plain push up hops up the next step (a sea creature used to need sprint + up).
    const H = await G(() => {
      const g = window.game.scene.getScene('Game'), i = g.terrain.islands.list.find((x) => x.shape === 'home'), T = 32;
      let step = 1;
      while (g.landTopAt(i.left + step * T + 16) === g.landTopAt(i.left + (step - 1) * T + 16)) step++;
      const pl = g.player, low = g.landTopAt(i.left + 16), x = i.left + step * T - pl.arcadeBody.halfWidth * 0.6 - 4;
      g.landState = 'land'; g.dryTime = 0; pl.arcadeBody.reset(x, low - pl.arcadeBody.halfHeight * 0.85); pl.arcadeBody.setVelocity(0, 0); pl.heading = 0;
      return { low, high: g.landTopAt(i.left + step * T + 16) };
    });
    await p.waitForTimeout(300);
    await p.keyboard.down('ArrowRight'); await p.keyboard.down('ArrowUp');
    const up = await waitFor((H) => { const g = window.game.scene.getScene('Game'), pl = g.player; return g.landState === 'land' && Math.abs(pl.y + pl.arcadeBody.halfHeight * 0.85 - H.high) < 1; }, 6000, H);
    await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowRight');
    ok(up, `on land, up + right (no sprint) hops a grown crocodile up the next step (${H.low} -> ${H.high})`);

    // 3. The island tip, once the first steps are done.
    await G(() => { const h = window.game.scene.getScene('Hud'); h.coach.step = 99; h.coach.doneFor = 0; h.coach.tip = null; h.coach.tipsSeen = h.coach.tipsSeen.filter((t) => t !== 'island'); });
    await place(G, 'home', 'left', 60, 0);
    ok(await waitFor(() => /Next to an island: hold Shift and swim up/.test(window.game.scene.getScene('Hud').coachText.text), 6000), 'swimming up beside an island shows the tip: "Next to an island: hold Shift and swim up to jump onto it"');
  }
  await ctx.close();
}

// 4. A phone held upright, one-hand controls, real touches: slide up and toward the island, past the ring (sprint).
{
  const { ctx, p, G, waitFor } = await open('hammerhead', 25, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  ok(await G(() => window.game.scene.getScene('Hud').oneHand), 'the phone plays with one-hand controls');
  const cdp = await ctx.newCDPSession(p);
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  for (const [side, dx] of [['left', 1], ['right', -1]]) {
    const s = await place(G, 'home', side, 140, 140);
    await tp('touchStart', 195, 620); await p.waitForTimeout(100);
    await tp('touchMove', 195 + dx * 60, 560); await p.waitForTimeout(50);
    await tp('touchMove', 195 + dx * 100, 520); // past the ring: sprint
    const got = await waitFor(onIsland, 10000, s.index);
    await tp('touchEnd');
    const st = got ? '' : ' ' + JSON.stringify(await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player; return { st: g.landState, x: Math.round(pl.x), y: Math.round(pl.y), sprint: g.controller.stick.sprint }; }));
    ok(got, `phone: a grown Great Hammerhead slides up and ${side === 'left' ? 'right' : 'left'} past the ring beside the Home Island and lands on it${st}`);
    if (got && side === 'left') { await p.waitForTimeout(300); await p.screenshot({ path: '/home/claude/stages/island_phone_hammerhead.png' }).catch(() => {}); }
  }
  await ctx.close();
}

ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
await b.close();
