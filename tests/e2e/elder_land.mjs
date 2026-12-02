// The Elder Croc's new look and land walking (Dec 1): Rhopers' swim and walk sheets; it starts at sea, swims as before (no
// breath limit), and on land walks with its walk frames and jumps like the raptor.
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
await G(() => { document.getElementById('btnCreature').click(); document.querySelector('[data-hero="elder_croc"]').click(); });
await p.waitForTimeout(400); await G(() => document.getElementById('btnPlay').click());
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, 30000);
await G(() => { const g = window.game.scene.getScene('Game'); g.player.invulnTimer = 1e9; g.creatures.forEach((c) => { if (c.brain) c.fish.setPosition(c.fish.x + 30000, 3000); }); });
const s0 = await G(() => { const g = window.game.scene.getScene('Game'); return { land: !!g.landHero, amph: !!g.landHero?.amphibious, state: g.landState, walk: g.player.skinFrames?.walk?.length ?? 0 }; });
ok(s0.amph && s0.state === 'water', `the Elder Croc starts at sea and is amphibious ${JSON.stringify(s0)}`);
ok(s0.walk === 4, 'its new look has 4 walk frames');
// At sea it never runs out of breath.
await G(() => { const g = window.game.scene.getScene('Game'); g.player.arcadeBody.reset(g.player.x, 2000); });
await p.waitForTimeout(3000);
ok(await G(() => { const g = window.game.scene.getScene('Game'); return g.breath === g.landHero.breathSeconds && !/breath/i.test(window.game.scene.getScene('Hud').status.text); }), 'deep under water it never holds its breath');
// On land it walks with its walk frames.
await G(() => { const g = window.game.scene.getScene('Game'); g.placeOnHomeIsland(); });
await waitFor(() => window.game.scene.getScene('Game').landState === 'land', 8000);
// Growing to level 12 plays the evolution (it holds still) and offers perks (the game pauses): wait until it is all done.
for (let calm = 0, t = 0; calm < 1500 && t < 30000; t += 250) { await p.waitForTimeout(250); calm = (await G(() => { const g = window.game.scene.getScene('Game'); return !g.perkPending && !document.querySelector('[data-perk]') && !window.game.scene.isPaused('Game') && g.evolveLock <= 0; })) ? calm + 250 : 0; }
const x0 = await G(() => window.game.scene.getScene('Game').player.x);
await p.keyboard.down('ArrowRight');
const walking = await waitFor(() => { const g = window.game.scene.getScene('Game'), pl = g.player; return (pl.skinFrames.walk ?? []).includes(pl.frame.name); }, 8000);
// Keep walking until it has really moved (a slow machine draws few frames).
await waitFor((x0) => window.game.scene.getScene('Game').player.x > x0 + 40, 8000, x0);
if (shots) await p.screenshot({ path: `${shots}/elder_walk.png` });
await p.keyboard.up('ArrowRight');
const x1 = await G(() => window.game.scene.getScene('Game').player.x);
ok(walking, 'walking on land shows the walk frames');
ok(x1 > x0 + 20 && await G(() => window.game.scene.getScene('Game').landState === 'land'), `it walks along the island (${Math.round(x1 - x0)} px) and stays on the ground`);
ok(await G(() => { const g = window.game.scene.getScene('Game'); return g.dryTime === 0 && g.player.hp > 0; }), 'it never dries out');
await p.keyboard.down('ArrowUp'); await p.waitForTimeout(250); await p.keyboard.up('ArrowUp');
ok(await waitFor(() => window.game.scene.getScene('Game').landState === 'air', 5000), 'up jumps');
// The first look is still there: option 2 on the Look row ("Classic"), the new one is the default ("New look").
await G(() => window.game.scene.getScene('Game').goHome());
await waitFor(() => !!window.game.scene.getScene('Game')?.menuMode, 20000);
ok(await waitFor(() => { const t = [...document.querySelectorAll('#lookPick .look-chip')].map((b) => b.textContent); return t[0] === 'New look' && t[1] === 'Classic'; }, 8000), 'the Look row offers New look (default) and Classic');
await G(() => document.querySelector('#lookPick [data-look="sk-elderclassic"]').click());
await p.waitForTimeout(1500);
await G(() => document.getElementById('btnPlay').click());
await waitFor(() => !!document.getElementById('pNew') || !window.game.scene.getScene('Game').menuMode, 8000);
await G(() => document.getElementById('pNew')?.click());
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.player.texture.key.includes('elderclassic'); }, 30000), 'picking Classic plays the first look');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
