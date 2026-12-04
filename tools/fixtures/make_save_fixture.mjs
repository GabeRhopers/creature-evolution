// Makes tests/fixtures/save_vX.json: a real backup file from this version, after a real run (Dec 4, beta step 5).
// Every future version must load it (tests/e2e/save_fixture.mjs), so beta testers never lose progress in an update.
// Run against the preview server (npm run build && npx vite preview --port 4173), then: node tools/fixtures/make_save_fixture.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
await ctx.addInitScript(() => window.addEventListener('ce:perk', () => setTimeout(() => document.querySelector('[data-perk]')?.click(), 30)));
const p = await ctx.newPage();
p.setDefaultTimeout(60000);
const G = (f, a) => p.evaluate(f, a);
const waitFor = async (fn, ms = 30000) => { for (let t = 0; t < ms; t += 150) { if (await G(fn).catch(() => false)) return true; await p.waitForTimeout(150); } return false; };
const home = () => waitFor(() => document.getElementById('home')?.classList.contains('open'));

await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload(); await home();
await p.click('#btnPlay');
await waitFor(() => { const g = window.game.scene.getScene('Game'); return !g.menuMode && !!g.player; });
// A run well into the game: level 32 after the level 30 crab, the eel beaten, the summit reached, every gate open.
await G(() => {
  const g = window.game.scene.getScene('Game');
  g.player.setLevel(32);
  g.crabLevel = 30;
  g.gates.openAll();
  g.bossesBeaten.push('electric_eel', 'summit');
  g.stats.kills = 41;
  g.stats.fish = 230;
  g.player.setPosition(30500, 900);
});
// Let the owed perks be offered and picked.
await waitFor(() => { const g = window.game.scene.getScene('Game'); return g.perks.length >= 8 && !g.perkPending; }, 60000);
await p.waitForTimeout(2500);
const state = await G(() => { const g = window.game.scene.getScene('Game'); return { hero: g.player.species.id, level: g.player.level, perks: g.perks.slice(), gates: g.gates.openIds(), bosses: g.bossesBeaten.slice(), kills: g.stats.kills, crabLevel: g.crabLevel }; });
await G(() => window.game.scene.getScene('Game').goHome());
await home();
await p.waitForTimeout(1000);
await p.click('#cardOptions');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#oBackup')]);
const text = fs.readFileSync(await dl.path(), 'utf8');
const backup = JSON.parse(text);
const out = `tests/fixtures/save_v${backup.version}.json`;
fs.writeFileSync(out, JSON.stringify({ ...backup, expect: state }, null, 1) + '\n');
console.log('wrote', out, Object.keys(backup.keys).length, 'keys', JSON.stringify(state));
await b.close();
