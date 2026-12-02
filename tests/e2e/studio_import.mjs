// Sprite Studio and the central studio: Open project file (checked first), project files tagged with the game,
// the "All games" link, and hidden rows staying hidden (the Jaws row used to show on every pose).
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000); // slow CI runners
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (f, a, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await G(f, a).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };

await p.goto('http://localhost:4173/studio/index.html');
await G(() => localStorage.clear());
await p.goto('http://localhost:4173/studio/index.html?project=croc-adult');
await waitFor(() => /Adult/.test(document.getElementById('projName').value));

// The link to the central studio opens Creature Evolution there.
ok(await G(() => document.getElementById('btnCentral')?.href === 'https://gaberhopers.github.io/sprite-studio/?game=ce'), 'the All games link points to the central studio, Creature Evolution');

// Hidden rows stay hidden: the Jaws row only on the bite (attack) pose.
ok(await G(() => document.getElementById('openRow').offsetParent === null), 'no Jaws button on the idle pose');
const attackTab = await G(() => [...document.querySelectorAll('#poses button')].findIndex((x) => x.textContent.toLowerCase().startsWith('attack')));
await p.locator('#poses button').nth(attackTab).click();
ok(await waitFor(() => document.getElementById('openRow').offsetParent !== null), 'the Jaws button shows on the attack pose');

// Open project file: a raptor from JurassicVania (another game's file) opens as a new project here.
const raptor = { name: 'Raptor from the central studio', w: 4, h: 3, palette: ['#000000', '#e43b44'], game: 'jv',
  poses: [{ name: 'idle', fps: 4, frames: ['.11.1001.11.'] }, { name: 'move', fps: 6, frames: [] }] };
await p.click('#btnProjects');
await waitFor(() => !!document.getElementById('npFile'));
const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#npFile')]);
await chooser.setFiles({ name: 'raptor.sprite.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(raptor)) });
ok(await waitFor(() => document.getElementById('projName').value === 'Raptor from the central studio'), 'the project file opens');
ok(await waitFor(() => Object.keys(localStorage).some((k) => k.startsWith('spritestudio:p') && JSON.parse(localStorage.getItem(k)).name === 'Raptor from the central studio')),
  'it is saved as a new project in this studio');
ok(await G(() => !!localStorage.getItem('spritestudio:croc-adult')), 'the drawing that was open is kept');

// A broken file is refused with a message, and nothing changes.
await p.setInputFiles('#projIn', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"w":4,"h":3,"palette":["#000000"],"poses":[{"name":"idle","frames":["..."]}]}') });
ok(await waitFor(() => /wrong size/.test(document.getElementById('toast').textContent)), 'a broken file is refused with a clear message');
ok(await G(() => document.getElementById('projName').value === 'Raptor from the central studio'), 'the open project is unchanged');

// A shipped starter design opens too (the same format as the game's seeds).
const seed = JSON.parse(readFileSync(new URL('../../public/studio/seeds/mosa-adult.json', import.meta.url), 'utf8'));
await p.setInputFiles('#projIn', { name: 'mosa.sprite.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(seed)) });
ok(await waitFor((n) => document.getElementById('projName').value === n, seed.name), 'a starter design file opens');

ok(errs.length === 0, `no page errors (${errs.join(' | ')})`);
await b.close();
