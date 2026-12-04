// Options > Testing (Dec 1): start a new run at a chosen level and region, every region open, can't die, developer buttons.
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
// Admin options are hidden from beta players: turn them on for this device (as ?dev or 5 taps on the version would).
await G(() => localStorage.setItem('ce.admin', '1'));
await G(() => document.getElementById('cardOptions').click());
await waitFor(() => !!document.getElementById('oTest'), 5000);
ok(await G(() => /Off/.test(document.getElementById('oTest').closest('.toggle').textContent)), 'Options has a Testing row, off by default');
if (shots) await p.screenshot({ path: `${shots}/options.png` });
await G(() => document.getElementById('oTest').click());
await waitFor(() => !!document.getElementById('tLevel'), 5000);
await p.selectOption('#tLevel', '20');
await p.selectOption('#tRegion', 'swamp');
await G(() => { document.getElementById('tOpen').click(); document.getElementById('tNoDeath').click(); document.getElementById('tDev').click(); });
if (shots) await p.screenshot({ path: `${shots}/testing.png` });
ok(await G(() => JSON.parse(localStorage.getItem('ce.test')).startLevel === 20), 'the choices are saved on the device');
await G(() => document.getElementById('tPlay').click());
ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.player.level === 20; }, 30000), 'a test run starts at level 20');
const st = await G(() => { const g = window.game.scene.getScene('Game'); return { region: g.regions.at(g.player.x).id, crab: g.crabLevel, gatesOpen: g.gates.gates?.every?.((x) => x.open) ?? null, testRun: g.testRun }; });
ok(st.region === 'swamp' && st.crab === 20 && st.testRun, `in the Mangrove Swamp, crabs below 20 beaten ${JSON.stringify(st)}`);
ok(await waitFor(() => window.game.scene.getScene('Hud').growBtn.visible, 3000), 'the developer buttons show');
await G(() => { const g = window.game.scene.getScene('Game'); g.playerDied(null, 'bitten'); });
ok(await G(() => { const g = window.game.scene.getScene('Game'); return !g.dead && g.player.hp === g.player.maxHp; }), "can't die: a deadly hit heals instead");
if (shots) await p.screenshot({ path: `${shots}/test_run.png` });
// Turn all off: back to normal.
await G(() => window.game.scene.getScene('Game').goHome());
await waitFor(() => !!window.game.scene.getScene('Game')?.menuMode, 20000);
await G(() => document.getElementById('cardOptions').click());
await waitFor(() => !!document.getElementById('oTest'), 5000);
await G(() => document.getElementById('oTest').click());
await waitFor(() => !!document.getElementById('tOff'), 5000);
await G(() => document.getElementById('tOff').click());
ok(await G(() => localStorage.getItem('ce.test') === null), 'Turn all off clears them');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
