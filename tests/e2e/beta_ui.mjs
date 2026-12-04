// Beta (Dec 4): the home screen says Beta with the version; the "Testing and admin" options are hidden from players and
// show after ?dev or five taps on the version line.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms) => { for (let t = 0; t < ms; t += 100) { if (await G(fn).catch(() => false)) return true; await p.waitForTimeout(100); } return false; };
const home = () => waitFor(() => document.getElementById('home')?.classList.contains('open'), 30000);

await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload(); await home();
ok(await G(() => /^Beta · v\d+\.\d+\.\d+$/.test(document.getElementById('verLine').textContent)), 'the home screen says Beta with the version');
ok(await G(() => document.querySelector('.beta-tag')?.textContent === 'BETA'), 'and a BETA tag by the title');
await p.click('#cardOptions');
ok(await waitFor(() => !!document.getElementById('oBackup'), 5000), 'Options open');
ok(await G(() => !document.getElementById('oTest') && !document.getElementById('oEnemies') && !document.getElementById('oPerf')), 'a player sees no Testing and admin options');
ok(await G(() => !!document.getElementById('oErrors') && !!document.getElementById('oPlaylog')), 'but does see the Beta reports (problem and playtest logs)');
await p.click('#pClose');

// Five quick taps on the version line turn them on (the installed app has no address bar).
await G(() => { for (let i = 0; i < 5; i++) document.getElementById('verLine').click(); }); // quick taps (a test click here takes ~2 s)
ok(await G(() => document.getElementById('verLine').textContent.endsWith('admin on')), 'five taps on the version: admin on');
await p.click('#cardOptions');
ok(await waitFor(() => !!document.getElementById('oTest') && !!document.getElementById('oEnemies') && !!document.getElementById('oPerf'), 5000), 'now Options shows Testing and admin');
await p.click('#oTest');
ok(await waitFor(() => !!document.getElementById('tLevel'), 5000), 'and the testing panel opens');
await p.reload(); await home();
await G(() => { for (let i = 0; i < 5; i++) document.getElementById('verLine').click(); }); // quick taps (a test click here takes ~2 s)
ok(await G(() => document.getElementById('verLine').textContent.endsWith('admin off')), 'five more taps: admin off');

// ?dev turns them on for the device.
await p.goto('http://localhost:4173/?dev'); await home();
await p.goto('http://localhost:4173/'); await home();
await p.click('#cardOptions');
ok(await waitFor(() => !!document.getElementById('oTest'), 5000), 'after opening the game once with ?dev, they stay on for this device');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
