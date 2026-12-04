// Saves survive updates (Dec 4, beta step 5): every backup in tests/fixtures (made by tools/fixtures/make_save_fixture.mjs
// on that day's version) must load in this version through Options > Backup > Load file, and Continue must bring back the
// same run: hero, level, perks, open gates, bosses beaten. Never edit an old fixture; add a new one when saves change.
import { chromium } from 'playwright-core';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const files = fs.readdirSync('tests/fixtures').filter((f) => /^save_v.*\.json$/.test(f)).sort();
ok(files.length >= 1, `save fixtures found: ${files.join(', ')}`);
for (const f of files) {
  const fx = JSON.parse(fs.readFileSync(`tests/fixtures/${f}`, 'utf8'));
  const want = fx.expect;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const G = (fn, a) => p.evaluate(fn, a);
  const waitFor = async (fn, ms = 30000) => { for (let t = 0; t < ms; t += 150) { if (await G(fn).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
  const home = () => waitFor(() => document.getElementById('home')?.classList.contains('open'));

  await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload(); await home();
  // Load it the way a player would: Options > Backup > Load file.
  await p.click('#cardOptions');
  await p.setInputFiles('#backupFile', { name: f, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: fx.app, version: fx.version, exportedAt: fx.exportedAt, keys: fx.keys })) });
  ok(await waitFor(() => !!document.getElementById('bYes'), 10000), `${f}: the backup is accepted`);
  await Promise.all([p.waitForEvent('load'), p.click('#bYes')]);
  await home();
  ok(await waitFor(() => !document.getElementById('btnContinue').hidden, 10000), `${f}: Continue is offered`);
  ok(await G(() => !document.getElementById('notice').classList.contains('open')), `${f}: no damaged-save notice`);
  await p.click('#btnContinue');
  ok(await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.menuMode && !!g.player; }), `${f}: the run starts`);
  await p.waitForTimeout(1500);
  const got = await G(() => { const g = window.game.scene.getScene('Game'); return { hero: g.player.species.id, level: g.player.level, perks: g.perks.slice(), gates: g.gates.openIds(), bosses: g.bossesBeaten.slice(), crabLevel: g.crabLevel }; });
  ok(got.hero === want.hero && got.level === want.level, `${f}: same hero and level (${got.hero} ${got.level})`);
  ok(JSON.stringify(got.perks) === JSON.stringify(want.perks), `${f}: same perks (${got.perks.length})`);
  ok(want.gates.every((x) => got.gates.includes(x)), `${f}: the same gates are open`);
  ok(want.bosses.every((x) => got.bosses.includes(x)), `${f}: the same bosses beaten (${got.bosses.join(', ')})`);
  ok(got.crabLevel === want.crabLevel, `${f}: same checkpoint crab level`);
  ok(errs.length === 0, `${f}: no page errors ${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
