// The Nest (Nov 30): on the Home Island; touching it opens the Nest screen (game paused, healed, saved) with Rest, Stats,
// Achievements and Creatures; fish can't see the hero near it; achievements are earned and kept in the player's profile;
// Leave goes back to the game (no question again until you walk away); Creatures switches to another creature's game.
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
await p.click('#btnCreature'); await p.click('[data-hero="raptor"]'); await p.waitForTimeout(300);
await p.click('#btnPlay');
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode; }, 30000);
const N = await G(() => { const g = window.game.scene.getScene('Game'); g.player.hp = g.player.maxHp * 0.4; return { ...g.nest, drawn: g.children.list.some((o) => o.name === 'nest'), island: g.terrain.islands.islandAt(g.nest.x)?.shape }; });
ok(N.drawn && N.island === 'home', `the Nest stands on the Home Island (x ${Math.round(N.x)})`);

// Near the nest, fish can't see the hero.
const hidden = await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, n = g.nest; pl.arcadeBody.reset(n.x + 300, pl.y); const f = g.creatures.find((c) => c.brain && !c.asleep); return { zone: g.inNestZone(), hidden: g.isHidden(pl, f.fish) }; });
ok(hidden.zone && hidden.hidden, 'near the nest, fish cannot see the hero');

// Walk into the nest.
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, n = g.nest; g.landState = 'land'; pl.arcadeBody.reset(n.x + 160, n.y - pl.arcadeBody.halfHeight * 0.85); });
await p.keyboard.down('ArrowLeft');
ok(await waitFor(() => /Your Nest/.test(document.querySelector('#panel h3')?.textContent ?? ''), 30000), 'walking into the nest opens the Nest screen');
await p.keyboard.up('ArrowLeft');
const inside = await G(() => { const g = window.game.scene.getScene('Game'); return { paused: g.scene.isPaused(), hp: g.player.hp / g.player.maxHp, saved: !!localStorage.getItem('ce.save.run.p1.raptor.1') }; });
ok(inside.paused && inside.hp === 1 && inside.saved, `inside the nest the game waits, the hero is healed and the game saved ${JSON.stringify(inside)}`);
if (shots) await p.screenshot({ path: `${shots}/nest_rest.png` });

await p.click('[data-nesttab="Stats"]');
ok(/This run/.test(await p.textContent('#panel')) && /All your runs/.test(await p.textContent('#panel')), 'Stats shows this run and all runs');
await p.click('[data-nesttab="Achievements"]');
const ach = await G(() => ({ got: document.querySelectorAll('#panel .ach.got').length, all: document.querySelectorAll('#panel .ach').length, saved: Object.keys(JSON.parse(localStorage.getItem('ce.save.profile') || '{}').data?.achievements ?? {}) }));
ok(ach.all >= 15, `Achievements lists them all (${ach.all})`);
if (shots) await p.screenshot({ path: `${shots}/nest_ach.png` });
// Achievements arrive about a second after they fit: wait for the nest one to be saved.
ok(await waitFor(() => { const d = JSON.parse(localStorage.getItem('ce.save.profile') || '{}').data; return !!d?.achievements?.nest; }, 15000) || ach.saved.includes('nest'), 'resting in the nest earns "Home Sweet Nest", kept in the profile');

await p.click('#nLeave');
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.scene.isPaused() && !g.nestOpen && !document.getElementById('panelWrap').classList.contains('open'); }, 10000), 'Leave the nest goes back to the game');
await p.waitForTimeout(1500);
ok(!(await G(() => document.getElementById('panelWrap').classList.contains('open'))), 'and it does not ask again while you stay by it');
const earnedNow = await G(() => Object.keys(JSON.parse(localStorage.getItem('ce.save.profile') || '{}').data?.achievements ?? {}));
ok(earnedNow.includes('nest') && earnedNow.includes('raptor') && earnedNow.includes('land'), 'achievements are kept: ' + earnedNow.join(', '));

// Creatures: switch to the croc from the nest.
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, n = g.nest; pl.arcadeBody.reset(n.x + 600, pl.y); });
await p.waitForTimeout(600);
await G(() => { const g = window.game.scene.getScene('Game'), pl = g.player, n = g.nest; g.landState = 'land'; pl.arcadeBody.reset(n.x, n.y - pl.arcadeBody.halfHeight * 0.85); });
ok(await waitFor(() => /Your Nest/.test(document.querySelector('#panel h3')?.textContent ?? ''), 20000), 'coming back after walking away, the nest opens again');
await p.click('[data-nesttab="Creatures"]');
await p.click('[data-switch="crocodile"]');
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.menuMode && g.player?.species.id === 'crocodile'; }, 30000), 'Creatures switches to a croc game');
ok(await G(() => JSON.parse(localStorage.getItem('ce.save.run.p1.raptor.1') || 'null')?.data?.species === 'raptor'), 'the raptor game stays saved');

ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
