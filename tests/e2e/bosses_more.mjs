// Two more bosses (Dec 1): The Kraken in the Lava Grotto (Volcanic Rift, level 30) and Old Orca in the Orca Hall (Kelp
// Forest, level 45). Same arena and moves as the Electric Eel, with their own labels and warning ring colors.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms, arg) => { for (let t = 0; t < ms; t += 100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };
const shots = process.env.SHOTS;

await p.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' }); await G(() => localStorage.clear()); await p.reload({ waitUntil: 'domcontentloaded' });
await waitFor(() => document.getElementById('home')?.classList.contains('open'), 30000);
await G(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
await p.click('#btnPlay');
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.menuMode && !!g.player && !!g.bosses; }, 30000);
await G(() => { const g = window.game.scene.getScene('Game'); g.testMode = true; g.gates.openAll(); g.crabLevel = 60; window.__ban = []; window.__hits = [];
  const h = window.game.scene.getScene('Hud'); const f = h.bigBanner.bind(h); h.bigBanner = (t, l) => { window.__ban.push(t); f(t, l); };
  const hb = g.hurtPlayerBy.bind(g); g.hurtPlayerBy = (by, fr, st, label) => { window.__hits.push(label); return hb(by, fr, st, label); }; });

ok(await G(() => window.game.scene.getScene('Game').bosses.defs.map((d) => d.id).join(',') === 'electric_eel,kraken,old_orca'), 'three bosses');
ok(await G(() => window.game.scene.getScene('Game').children.list.filter((o) => o.texture?.key === 'w_cave_entrance').length === 3), 'three cave entrances on the seabed');

for (const [id, name, move, region] of [['kraken', 'THE KRAKEN', 'INK BLAST!', 'volcano'], ['old_orca', 'OLD ORCA', 'TAIL SLAP!', 'kelp']]) {
  const d = await G((id) => { const g = window.game.scene.getScene('Game'); const d = g.bosses.defs.find((x) => x.id === id); return { level: d.level, x: d.entranceX }; }, id);
  ok(await G(([x, r]) => window.game.scene.getScene('Game').regions.at(x).id === r, [d.x, region]), `${id}: its cave is in the ${region} region`);
  await G(([id, lv]) => { const g = window.game.scene.getScene('Game'); g.player.setLevel(lv); g.player.invulnTimer = 1e9; g.player.hp = g.player.maxHp; g.enterArena(g.bosses.defs.find((x) => x.id === id)); }, [id, d.level]);
  ok(await waitFor((id) => window.game.scene.getScene('Game').bosses.current?.boss === id, 8000, id), `${id}: it appears in its arena`);
  ok(await waitFor((n) => window.__ban.some((t) => t.includes(n)), 8000, name), `${id}: with its banner ${name}`);
  // Its own move first: the Kraken's ink cloud, Old Orca's crash dive (you stay still, so it lands on you).
  await G(() => { const g = window.game.scene.getScene('Game'); const a = g.bosses.active; a.shockIn = 99; a.breathIn = 99; a.specialIn = 0; });
  if (id === 'kraken') {
    ok(await waitFor(() => window.game.scene.getScene('Game').bosses.clouds.length > 0, 8000), 'kraken: it hides in an ink cloud');
    if (shots) { await p.waitForTimeout(600); await p.screenshot({ path: `${shots}/kraken_ink.png` }); }
    ok(await waitFor(() => window.game.scene.getScene('Game').bosses.active?.mode !== 'ink', 15000), 'kraken: then it hunts again');
  } else {
    ok(await waitFor(() => window.game.scene.getScene('Game').bosses.active.mode === 'aim', 10000), 'old_orca: it swims up over you and marks the spot');
    if (shots) await p.screenshot({ path: `${shots}/orca_aim.png` });
    ok(await waitFor(() => window.__hits.includes('CRASH DIVE!'), 8000), 'old_orca: then crashes down on it (CRASH DIVE!)');
  }
  await G(() => { const g = window.game.scene.getScene('Game'); const a = g.bosses.active; a.specialIn = 99; a.shockIn = 0; a.breathIn = 99; });
  ok(await waitFor((move) => { const g = window.game.scene.getScene('Game'); const c = g.bosses.current; if (c && !window.__hits.includes(move)) g.player.arcadeBody.reset(c.fish.x - 100, c.fish.y); return window.__hits.includes(move); }, 25000, move), `${id}: its move is called ${move}`);
  if (shots) await p.screenshot({ path: `${shots}/${id}.png` });
  // Beat it: the save remembers it.
  await G(() => { const g = window.game.scene.getScene('Game'); const c = g.bosses.current; c.fish.hp = 0; g.kill(c, g.playerCreature); });
  ok(await waitFor((id) => window.game.scene.getScene('Game').bossesBeaten.includes(id), 8000, id), `${id}: beaten and saved in the run`);
  await G(() => { const g = window.game.scene.getScene('Game'); g.leaveArena?.(); });
  await p.waitForTimeout(600);
}
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
