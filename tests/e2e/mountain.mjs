// The Trench Mountain (Dec 1, v1): a big stepped mountain on the Twilight Trench's cave roof, reaching into the extra sky.
// Semi-solid ledges (stand on them from above, jump up through them, down drops through), gems to find, a summit flag,
// goats on the steps; the camera follows up into the sky; the Trench's darkness stays under the water.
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
await G(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
await waitFor(() => !!window.game?.scene.getScene('Game')?.menuMode, 60000);
await G(() => { document.getElementById('btnCreature').click(); document.querySelector('[data-hero="raptor"]').click(); });
await p.waitForTimeout(400); await G(() => document.getElementById('btnPlay').click());
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.landState === 'land'; }, 30000);
await G(() => { const g = window.game.scene.getScene('Game'); g.gates.openAll(); g.player.invulnTimer = 1e9; g.landLife.critters.forEach((k) => { if (g.landLife.cfg.kinds[k.kind].hostile) { k.mode = 'rest'; k.mt = 1e9; } }); });

const info = await G(() => {
  const g = window.game.scene.getScene('Game'), isl = g.terrain.islands.list.find((i) => i.shape === 'mountain');
  return isl && { left: isl.left, top: isl.top, width: isl.width, semis: isl.semi.flat().filter(Boolean).length, gems: isl.gems.length, summit: !!isl.summit, region: g.regions.at(isl.x).id };
});
ok(!!info && info.region === 'trench' && info.top < 0, `the Trench Mountain stands over the Trench, reaching into the sky ${JSON.stringify(info)}`);
ok(info.semis > 20 && info.gems >= 8 && info.summit, 'it has semi-solid ledges, gems and a summit flag');
ok(await G(() => window.game.scene.getScene('Game').landLife.critters.some((k) => k.kind === 'goat')), 'goats live on its steps');

// Put the raptor above a ledge: it lands on it. Then down drops through; a jump from below passes up through it.
const ledge = await G(() => {
  const g = window.game.scene.getScene('Game'), isl = g.terrain.islands.list.find((i) => i.shape === 'mountain');
  for (let r = 4; r < isl.rows; r++) for (let c = 1; c < isl.cols - 1; c++)
    if (isl.semi[r][c] && isl.semi[r][c + 1] && !isl.solid[r + 1]?.[c] && !isl.solid[r + 2]?.[c] && !isl.solid[r + 3]?.[c] && !isl.semi[r + 1]?.[c] && !isl.semi[r + 2]?.[c] && !isl.solid[r - 1][c] && !isl.solid[r - 2][c])
      return { x: isl.left + (c + 1) * TILE_ID(), y: isl.top + r * 32 };
  function TILE_ID() { return 32; }
  return null;
});
ok(!!ledge, 'found a ledge with open space around it');
const placeAt = (x, feet) => G(([x, feet]) => { const g = window.game.scene.getScene('Game'), pl = g.player; g.landState = 'air'; pl.arcadeBody.reset(x, feet - pl.arcadeBody.halfHeight * 0.85); pl.arcadeBody.setVelocity(0, 0); }, [x, feet]);
const feetY = () => G(() => { const g = window.game.scene.getScene('Game'), pl = g.player; return pl.y + pl.arcadeBody.halfHeight * 0.85; });
await placeAt(ledge.x, ledge.y - 70);
ok(await waitFor((y) => { const g = window.game.scene.getScene('Game'), pl = g.player; return g.landState === 'land' && Math.abs(pl.y + pl.arcadeBody.halfHeight * 0.85 - y) < 2; }, 10000, ledge.y), 'falling onto a ledge, the raptor stands on it');
ok(await waitFor(() => window.game.scene.getScene('Game').cameras.main.worldView.y < 0, 5000), 'the camera follows up into the sky');
ok(await G(() => window.game.scene.getScene('Game').regionDark < 0.2), 'no Trench darkness up on the mountain');
if (shots) await p.screenshot({ path: `${shots}/mountain_ledge.png` });
await p.keyboard.down('ArrowDown');
ok(await waitFor((y) => { const g = window.game.scene.getScene('Game'), pl = g.player; return pl.y + pl.arcadeBody.halfHeight * 0.85 > y + 20; }, 10000, ledge.y), 'down drops through the ledge');
await p.keyboard.up('ArrowDown');
// From below: a jump passes up through the ledge (it is open from below).
await placeAt(ledge.x, ledge.y + 32 * 3);
await G(() => { const g = window.game.scene.getScene('Game'); g.landState = 'air'; g.player.arcadeBody.setVelocity(0, -900); });
ok(await waitFor((y) => { const g = window.game.scene.getScene('Game'), pl = g.player; return pl.y + pl.arcadeBody.halfHeight * 0.85 < y - 2; }, 10000, ledge.y), 'a jump from below passes up through it');

// Gems and the summit.
const before = await G(() => window.game.scene.getScene('Game').player.xp + window.game.scene.getScene('Game').player.level * 1e6);
await G(() => { const g = window.game.scene.getScene('Game'), f = g.landLife.finds.find((k) => !k.summit); g.landState = 'air'; g.player.arcadeBody.reset(f.x, f.y); });
ok(await waitFor(() => window.game.scene.getScene('Game').landLife.finds.some((k) => !k.summit && k.taken), 6000), 'touching a gem picks it up');
await G(() => { const g = window.game.scene.getScene('Game'), f = g.landLife.finds.find((k) => k.summit); g.landState = 'air'; g.player.arcadeBody.reset(f.x, f.y); });
ok(await waitFor(() => window.game.scene.getScene('Game').landLife.finds.some((k) => k.summit && k.taken), 6000), 'reaching the summit flag counts');
const after = await G(() => window.game.scene.getScene('Game').player.xp + window.game.scene.getScene('Game').player.level * 1e6);
ok(after > before, 'gems and the summit give XP');
// v2: the summit gives a free perk once, an achievement, and is remembered for the run.
ok(await G(() => window.game.scene.getScene('Game').bossesBeaten.includes('summit')), 'the summit is remembered for this run');
ok(await waitFor(() => window.game.scene.getScene('Game').perks.length >= 1 && !window.game.scene.getScene('Game').perkPending, 8000), 'the summit gives a free perk');
// v2: the tunnel's hidden room and the secret sky ledges.
const v2 = await G(() => { const isl = window.game.scene.getScene('Game').terrain.islands.list.find((i) => i.shape === 'mountain'); return { rows: isl.rows, gems: isl.gems.length, semis: isl.semi.flat().filter(Boolean).length }; });
ok(v2.gems >= 20 && v2.semis >= 70, `v2: more gems and ledges, a hidden room and secret sky ledges ${JSON.stringify(v2)}`);
await p.waitForTimeout(800);
if (shots) await p.screenshot({ path: `${shots}/mountain_summit.png` });
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
