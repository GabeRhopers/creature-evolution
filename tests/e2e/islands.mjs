// Islands built from blocks (Nov 30): every island is drawn, block tops are where you stand, walls are walls on land
// (walking into a step one block higher stops you; a hop gets you up), and underwater a swimmer pushing up along an
// island's side or underside is never lifted up onto it.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
// The game offers owed perks every 2 s and pauses while you choose: pick one at once, as a player would (Dec 13: a level
// up from food eaten on the way paused the game mid-hop, the hop check failed and a later wait on game frames hung until
// CI cancelled the shard).
await p.addInitScript(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
// A wait on game frames gives up after a while (a paused game sends none), so a failure shows instead of a hang.
const within = (pr, ms) => Promise.race([pr, new Promise((r) => setTimeout(() => r({ timedOut: true }), ms))]);
const waitFor = async (fn, ms, arg) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };

await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await waitFor(() => document.getElementById('home')?.classList.contains('open'), 60000);
await p.click('#btnPlay');
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.menuMode && !!g.player; }, 30000);
await G(() => { const g = window.game.scene.getScene('Game'); g.gates.openAll(); g.player.invulnTimer = 1e9; g.creatures.forEach((c) => { if (c.brain) c.fish.setPosition(c.fish.x + 30000, 3000); }); });

// 1. Every island is drawn where its blocks are.
const drawn = await G(() => {
  const g = window.game.scene.getScene('Game');
  const imgs = g.children.list.filter((o) => o.texture?.key?.startsWith('w_island_'));
  return g.terrain.islands.list.every((i) => imgs.some((o) => o.texture.key === `w_island_${i.index}` && Math.abs(o.x - i.left) < 1 && o.texture.getSourceImage().width === i.cols * 8));
});
ok(drawn, 'every island is drawn exactly over its blocks');

// 2. On land: the home island steps up one block; walking into the step stops you, a hop gets you up.
const H = await G(() => {
  const g = window.game.scene.getScene('Game'), i = g.terrain.islands.list.find((x) => x.shape === 'home');
  const T = 32;
  // The first column whose top is higher than the column before it.
  let step = 1;
  while (g.landTopAt(i.left + step * T + 16) === g.landTopAt(i.left + (step - 1) * T + 16)) step++;
  return { left: i.left, low: g.landTopAt(i.left + 16), high: g.landTopAt(i.left + step * T + 16), wallX: i.left + step * T, startX: i.left + 20 };
});
ok(H.high === H.low - 32, `the home island steps up one block (${H.low} -> ${H.high})`);
await G((H) => { const g = window.game.scene.getScene('Game'), pl = g.player; g.landState = 'land'; g.dryTime = -1e9; pl.arcadeBody.reset(H.startX, H.low - pl.arcadeBody.halfHeight * 0.85); pl.arcadeBody.setVelocity(0, 0); g.cameras.main.centerOn(H.startX, H.low); }, H);
await p.keyboard.down('ArrowRight');
// Walk until the hero stops moving (at the wall) or a long while passes.
const walk = await within(G((H) => new Promise((res) => {
  const g = window.game.scene.getScene('Game'), pl = g.player;
  let last = pl.x, still = 0, n = 0, maxX = pl.x, minFeet = Infinity;
  const tick = () => {
    maxX = Math.max(maxX, pl.x);
    minFeet = Math.min(minFeet, pl.y + pl.arcadeBody.halfHeight * 0.85);
    still = Math.abs(pl.x - last) < 0.01 ? still + 1 : 0;
    last = pl.x;
    if (still > 20 || n++ > 2000) { g.events.off('postupdate', tick); res({ maxX, minFeet, st: g.landState }); }
  };
  g.events.on('postupdate', tick);
}), H), 60000);
await p.keyboard.up('ArrowRight');
ok(!walk.timedOut && walk.st === 'land' && walk.maxX < H.wallX && walk.minFeet >= H.low - 0.5, `walking into a step one block high stops you: no climbing (got to ${Math.round(walk.maxX)}, wall at ${H.wallX}; feet never above ${H.low})`);
await p.keyboard.down('ArrowRight'); await p.keyboard.down('ArrowUp'); await p.keyboard.down('Shift');
const hopped = await waitFor((H) => { const g = window.game.scene.getScene('Game'); return g.landState === 'land' && Math.abs(g.player.y + g.player.arcadeBody.halfHeight * 0.85 - H.high) < 1; }, 30000, H);
const hopState = hopped ? '' : ' ' + JSON.stringify(await G((H) => { const g = window.game.scene.getScene('Game'), pl = g.player;
  return { land: g.landState, feet: Math.round(pl.y + pl.arcadeBody.halfHeight * 0.85), high: H.high, x: Math.round(pl.x), wallX: H.wallX, dead: g.dead, level: pl.level,
    active: window.game.scene.isActive('Game'), perk: !!document.querySelector('[data-perk]'), stamina: Math.round(pl.stamina) }; }, H));
ok(hopped, 'sprint + up hops onto the higher block' + hopState);
await p.keyboard.up('Shift'); await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowRight');

// 3. Swimming up into an island's side (holding right and up, no sprint) never lifts you onto it.
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, i = g.terrain.islands.list.find((x) => x.shape === 'medium'); g.landState = 'water'; g.dryTime = 0; pl.arcadeBody.reset(i.left - 120, g.terrain.surfaceY + 150); pl.arcadeBody.setVelocity(0, 0); });
await p.keyboard.down('ArrowRight'); await p.keyboard.down('ArrowUp');
const side = await within(G(() => new Promise((res) => {
  const g = window.game.scene.getScene('Game'), pl = g.player, i = g.terrain.islands.list.find((x) => x.shape === 'medium');
  let n = 0, maxX = -Infinity, minY = Infinity, out = 0, atWall = 0;
  const tick = () => {
    maxX = Math.max(maxX, pl.x);
    minY = Math.min(minY, pl.y);
    if (g.landState !== 'water') out++;
    if (pl.x > i.left - 30) atWall++;
    if (n++ > 300) { g.events.off('postupdate', tick); res({ maxX, minY, out, atWall, wall: i.left, top: g.landTopAt(i.left + 16) }); }
  };
  g.events.on('postupdate', tick);
})), 60000);
await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowRight');
// The water under an island's shallow edge is open, so the hero may slip a little way under it; what must never happen is
// getting out of the water or up onto the island.
ok(!side.timedOut && side.atWall > 0 && side.out === 0 && side.minY > side.top - 20, `swimming up into an island's side, you stay in the water (highest ${Math.round(side.minY)}, the island's top ${side.top}; frames out of the water: ${side.out})`);

ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
