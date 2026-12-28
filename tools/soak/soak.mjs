// Long-run stability soak (Dec 4, beta step 6). The game's bot (?bot) plays every hero in every region, one after the
// other in ONE browser session (so leaks across restarts show up), with gates open and a level fitting the region.
// Logs per stint: page errors, console errors, the game's problem log, frame rate, levels gained, deaths, whether the hero
// got stuck, and JS heap size. Usage (preview server on 4173): node tools/soak/soak.mjs [secondsPerStint=45] [out.json] [hero,hero]
import { chromium } from 'playwright-core';
import fs from 'fs';
const SECS = +(process.argv[2] ?? 45);
const OUT = process.argv[3] ?? '/tmp/soak.json';
const HEROES = process.argv[4] ? process.argv[4].split(',') : ['crocodile', 'mosa', 'white_shark', 'fang', 'elder_croc', 'spino', 'raptor', 'hammerhead'];
const REGIONS_ALL = [['coral', 5], ['swamp', 15], ['sargasso', 25], ['volcano', 35], ['trench', 45], ['kelp', 55], ['ice', 65]];
// SOAK_LEVEL=1 SOAK_REGIONS=volcano,trench: start every stint at that level in those regions (to make the bot die and restart).
const REGIONS = REGIONS_ALL.filter(([r]) => !process.env.SOAK_REGIONS || process.env.SOAK_REGIONS.split(',').includes(r)).map(([r, l]) => [r, process.env.SOAK_LEVEL ? +process.env.SOAK_LEVEL : l]);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--enable-precise-memory-info'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.setDefaultTimeout(90000);
let errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
const G = (f, a) => p.evaluate(f, a);
await p.goto('http://localhost:4173/?bot');
await G(() => localStorage.clear());
await p.reload();
for (let t = 0; t < 600 && !(await G(() => !!window.game?.scene.getScene('Game')?.player).catch(() => false)); t++) await p.waitForTimeout(100);
const REG = JSON.parse(fs.readFileSync('src/data/balance.json', 'utf8')).regions.list.map((r) => ({ id: r.id, from: r.from, to: r.to }));
await p.addInitScript((r) => { window.__regions = r; }, REG);
await G((r) => { window.__regions = r; }, REG);
const results = [];
const t0 = Date.now();
for (const hero of HEROES) {
  for (const [region, level] of REGIONS) {
    errs = [];
    await G((hero) => window.game.scene.getScene('Game').startPlay('normal', null, false, hero), hero);
    await p.waitForTimeout(2500);
    // Test settings are off in bot mode: set the level, open the gates and move there here (a land hero onto an island).
    await G(([region, level]) => {
      const g = window.game.scene.getScene('Game');
      const reg = window.__regions?.find((r) => r.id === region) ?? g.regions?.list?.find?.((r) => r.id === region);
      g.player.setLevel(level); g.player.hp = g.player.maxHp; g.crabLevel = Math.floor(level / 10) * 10; g.stomach.reset(level); g.applyPerks(); g.gates.openAll();
      const from = reg?.from ?? reg?.x0, to = reg?.to ?? reg?.x1, mid = (from + to) / 2;
      const isl = g.landHero ? g.terrain.islands.list.filter((i) => i.left > from && i.left + i.width < to && i.style !== 'cave').sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0] : null;
      if (isl) g.player.arcadeBody.reset(isl.left + isl.width / 2, isl.top - 60);
      else g.player.arcadeBody.reset(mid, g.terrain.surfaceY + 400);
    }, [region, level]);
    await p.waitForTimeout(2000);
    const start = await G(() => { const g = window.game.scene.getScene('Game'); return { level: g.player.level, deaths: 0, hero: g.player.species.id, region: g.region?.id }; });
    let fpsSum = 0, fpsN = 0, fpsMin = 999, stuck = 0, deaths = 0, lastX = null, lastY = null, maxLevel = start.level, wasDead = false;
    for (let s = 0; s < SECS; s += 3) {
      await p.waitForTimeout(3000);
      const st = await G(() => { const g = window.game.scene.getScene('Game'); return { fps: window.game.loop.actualFps, x: g.player?.x, y: g.player?.y, dead: g.dead, level: g.player?.level, nan: !Number.isFinite(g.player?.x) || !Number.isFinite(g.player?.y) }; }).catch((e) => ({ err: String(e) }));
      if (st.err) { errs.push('evaluate: ' + st.err); continue; }
      fpsSum += st.fps; fpsN++; fpsMin = Math.min(fpsMin, st.fps);
      if (st.nan) errs.push('player position is not a number');
      if (st.dead && !wasDead) deaths++;
      wasDead = st.dead;
      if (!st.dead && lastX !== null && Math.hypot(st.x - lastX, st.y - lastY) < 2) stuck++;
      lastX = st.x; lastY = st.y;
      maxLevel = Math.max(maxLevel, st.level ?? 0);
    }
    const tail = await G(() => ({ heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), problems: JSON.parse(localStorage.getItem('ce.errors') || '[]').length, objects: window.game.scene.getScene('Game').children.list.length }));
    const r = { hero, region, startRegion: start.region, startHero: start.hero, fpsAvg: Math.round(fpsSum / Math.max(1, fpsN)), fpsMin: Math.round(fpsMin), levels: maxLevel - start.level, deaths, stuckChecks: stuck, heapMB: tail.heap, sceneObjects: tail.objects, problemLog: tail.problems, errors: [...new Set(errs)].slice(0, 5), elapsedMin: +((Date.now() - t0) / 60000).toFixed(1) };
    results.push(r);
    fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
    console.log(JSON.stringify(r));
  }
}
await b.close();
