// The Drifter Raptor (Nov 30), the first land hero (Mike's design from Rhopers' sheets): pick it, start standing on the Home
// Island, walk (faster than a sea hero's crawl) and jump with up, walk off into the sea, hold its breath (the HUD counts down),
// lose health once out of breath, and jump back out at the surface with up.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms, arg) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };
const shots = process.env.SHOTS;

await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await waitFor(() => document.getElementById('home')?.classList.contains('open') && !!document.querySelector('[data-hero="raptor"]'), 60000);
ok(await G(() => !!document.querySelector('[data-hero="raptor"]')), 'home offers the Drifter Raptor');
await G(()=>{ if(!document.getElementById('creatures').classList.contains('open')) document.getElementById('btnCreature').click(); }); await p.click('[data-hero="raptor"]'); await p.waitForTimeout(500);
await p.click('#btnPlay');
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, 30000);
await G(() => { const g = window.game.scene.getScene('Game'); g.gates.openAll(); g.player.invulnTimer = 1e9; g.creatures.forEach((c) => { if (c.brain) c.fish.setPosition(c.fish.x + 30000, 3000); }); });
// A slow runner may catch it a frame before it settles on the sand.
await waitFor(() => window.game.scene.getScene('Game').landState === 'land', 8000);
const st = await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, i = g.terrain.islands.islandAt(pl.x); return { sp: pl.species.id, tex: pl.texture.key, land: g.landState, shape: i?.shape, feet: pl.y + pl.arcadeBody.halfHeight * 0.85, top: g.landTopAt(pl.x), breath: g.breath }; });
ok(st.sp === 'raptor' && st.land === 'land' && st.shape === 'home' && Math.abs(st.feet - st.top) < 1, `a raptor run starts standing on the Home Island ${JSON.stringify(st)}`);
ok(/raptor/.test(st.tex), `it wears Mike's drawing (${st.tex})`);
if (shots) { await G(() => { window.game.scene.getScene('Game').cameras.main.setZoom(1.6); }); await p.waitForTimeout(800); await p.screenshot({ path: `${shots}/raptor_home.png` }); }

// Walking is a run, not a crawl; it never dries out.
await p.keyboard.down('ArrowRight');
const run = await G(() => new Promise((res) => {
  const g = window.game.scene.getScene('Game'), pl = g.player;
  let x0 = null, t0 = 0, n = 0, game = 0;
  const tick = (time, delta) => { if (x0 === null) { x0 = pl.x; t0 = time; } game += Math.min(delta, 100) / 1000; if (n++ > 40) { g.events.off('postupdate', tick); res({ speed: (pl.x - x0) / game, land: g.landState, dry: g.dryTime }); } };
  g.events.on('postupdate', tick);
}));
await p.keyboard.up('ArrowRight');
ok(run.speed > 150 && run.land === 'land' && run.dry === 0, `it runs on land (${Math.round(run.speed)} px/s, a sea hero crawls at 120) and never dries out`);

// Up jumps.
await p.keyboard.down('ArrowUp');
ok(await waitFor(() => window.game.scene.getScene('Game').landState === 'air', 10000), 'up jumps');
await p.keyboard.up('ArrowUp');
ok(await waitFor(() => window.game.scene.getScene('Game').landState === 'land', 20000), 'and it lands again');
// Holding up (and up + right with sprint, like a joystick tilted up) jumps once, never over and over (only launches upward
// count: walking off a step down is a fall, not a jump).
await G(() => { window.__jumps = 0; const g = window.game.scene.getScene('Game'); let was = g.landState; g.events.on('postupdate', () => { if (was === 'land' && g.landState === 'air' && g.player.arcadeBody.velocity.y < -100) window.__jumps++; was = g.landState; }); });
await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowRight'); await p.keyboard.down('Shift');
await waitFor(() => window.__jumps >= 1, 10000);
await waitFor(() => window.game.scene.getScene('Game').landState === 'land', 20000);
await p.waitForTimeout(2500);
const jumps = await G(() => window.__jumps);
await p.keyboard.up('Shift'); await p.keyboard.up('ArrowRight'); await p.keyboard.up('ArrowUp');
ok(jumps === 1, `holding up jumps once, then it walks (${jumps} jumps)`);
if (shots) await p.screenshot({ path: `${shots}/raptor_jump.png` });

// Into the sea: it holds its breath (the HUD counts down), then loses health.
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, i = g.terrain.islands.islandAt(pl.x); g.landState = 'water'; pl.arcadeBody.reset(i.left - 200, g.terrain.surfaceY + 300); pl.arcadeBody.setVelocity(0, 0); });
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return g.breath < g.landHero.breathSeconds - 1; }, 20000), 'under water it holds its breath');
ok(await waitFor(() => /Holding breath/.test(window.game.scene.getScene('Hud').status.text), 10000), 'the HUD shows the breath left');
const hp0 = await G(() => { const g = window.game.scene.getScene('Game'); g.breath = 0; g.player.invulnTimer = 0; return g.player.hp; });
ok(await waitFor((hp0) => window.game.scene.getScene('Game').player.hp < hp0, 15000, hp0), 'out of breath, it loses health');
ok(await waitFor(() => /OUT OF BREATH/.test(window.game.scene.getScene('Hud').status.text), 10000), 'and the HUD warns it');
if (shots) await p.screenshot({ path: `${shots}/raptor_sea.png` });

// At the surface, up jumps out of the water (no sprint needed).
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player; g.player.hp = g.player.maxHp; pl.arcadeBody.reset(pl.x, g.terrain.surfaceY + pl.size * 0.6); pl.arcadeBody.setVelocity(0, -80); });
await p.keyboard.down('ArrowUp');
ok(await waitFor(() => window.game.scene.getScene('Game').landState !== 'water', 15000), 'up at the surface jumps out of the water');
await p.keyboard.up('ArrowUp');
const refill = await G(() => { const g = window.game.scene.getScene('Game'); return g.breath; });
ok(refill > 0, `its breath comes back out of the water (${refill.toFixed(1)}s)`);

ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
