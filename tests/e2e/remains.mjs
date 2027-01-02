// Jan 2, 2027 (Rhopers): "Remove cannibalism for most fishes. Also the man o' war is leaving a super big bone behind
// that is also not pixel art." Checks, in the real game:
// 1. No fish hunts its own kind, even starving (only the giant octopus may); other prey is still hunted.
// 2. A dead man o' war sinks as its own pixel body, the same size as it was, not the 128 px atlas fish bone.
//    Every other creature with a pixel look leaves its pixel skeleton or body, never the atlas bone.
// Screenshots: /home/claude/stages/remains_before.png (the old bone, drawn the old way for comparison) and
// remains_after.png (what the game now leaves).
import { chromium } from 'playwright-core';
const b = await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
const p = await b.newPage({viewport:{width:1280,height:800}});
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000);
const errs=[]; p.on('pageerror',e=>{errs.push(e.message); console.log('STACK', e.stack);});
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const G=(f,a)=>p.evaluate(f,a);
const waitFor = async (fn, ms, arg) => { for (let t=0; t<ms; t+=100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };

await p.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded', timeout: 90000 }); await G(()=>localStorage.clear()); await p.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
await waitFor(()=>document.getElementById('home')?.classList.contains('open'), 30000);
await G(()=>window.addEventListener('ce:perk',()=>setTimeout(()=>document.querySelector('[data-perk]')?.click(),30)));
await p.click('#btnPlay');
await waitFor(()=>{const g=window.game.scene.getScene('Game'); return !g.menuMode && !!g.player && !!g.gates;}, 30000);
await G(()=>{const g=window.game.scene.getScene('Game'); g.gates.openAll(); g.crabLevel=30; g.player.setLevel(25); g.grantXp(g.player.xpNeeded+1); g.player.invulnTimer=1e9;});
ok(await waitFor(()=>window.game.scene.getScene('Game').creatures.some(c=>c.fish.species.id==='man_o_war'), 20000), "man o' war in the sea");

// 1. Cannibalism: in-game brains refuse their own kind, even desperate.
const diet = await G(()=>{const g=window.game.scene.getScene('Game'); const out={};
  for (const c of g.creatures) { if (c.isPlayer || !c.brain || out[c.fish.species.id]) continue;
    const b=c.brain; const h=b.hunger; b.hunger=0; // desperate
    out[c.fish.species.id]={own:b.dietAllows(c), threat:b.isThreat(c)}; b.hunger=h; }
  return out;});
const eatsOwn = Object.entries(diet).filter(([id,v])=>v.own && id!=='giant_octopus').map(([id])=>id);
ok(eatsOwn.length===0, 'no species in the sea eats its own kind, even starving: '+JSON.stringify(eatsOwn)+' of '+Object.keys(diet).length);
// A lineup of hungry man o' war (they used to eat each other: tier 1 eating tier 1) watched for a few seconds.
const mow = await G(()=>{const g=window.game.scene.getScene('Game'); const pl=g.player;
  const ms=g.creatures.filter(c=>c.fish.species.id==='man_o_war').slice(0,4);
  const x=pl.x+500, y=Math.max(120, pl.y); pl.arcadeBody.reset(x-1400, y);
  ms.forEach((m,i)=>{m.away=false; m.crowded=false; m.respawnT=0; m.fish.setPosition(x+i*40, y); m.fish.arcadeBody.setVelocity(0,0); m.brain.hunger=0;});
  window.__own=0; const ate=g.respawnAmbient.bind(g);
  g.respawnAmbient=(c)=>{ if (g.creatures.some(o=>o!==c && o.brain && o.brain.target===c && o.fish.species.id===c.fish.species.id)) window.__own++; return ate(c); };
  return ms.length;});
let ownTargets=0;
for (let i=0;i<40;i++){ ownTargets+=await G(()=>window.game.scene.getScene('Game').creatures.filter(c=>c.brain && c.brain.target && !c.brain.target.isPlayer && c.brain.target.fish.species.id===c.fish.species.id && c.fish.species.id!=='giant_octopus').length); await p.waitForTimeout(150); }
ok(mow>=2 && ownTargets===0 && await G(()=>window.__own===0), `starving man o' war next to each other never hunt each other (${mow} of them, ${ownTargets} own-kind targets seen)`);
ok(await G(()=>{const g=window.game.scene.getScene('Game'); const m=g.creatures.find(c=>c.fish.species.id==='man_o_war'); const prey=g.creatures.find(c=>c.fish.species.tier===1 && c.fish.species.id!=='man_o_war' && !c.isPlayer); return !prey || m.brain.dietAllows(prey);}), "a man o' war still hunts other small fish");

// 2. Remains: kill a man o' war in view.
const info = await G(()=>{const g=window.game.scene.getScene('Game'); const pl=g.player; const me=g.creatures.find(c=>c.isPlayer);
  const m=g.creatures.find(c=>c.fish.species.id==='man_o_war'); m.away=false; m.crowded=false; m.respawnT=0;
  g.creatures.forEach(c=>{ if(c.brain) c.brain.hunger=1; });
  const x=pl.x+240, y=pl.y; m.fish.setPosition(x, y); m.fish.arcadeBody.setVelocity(0,0); m.fish.setVisible(true);
  g.cameras.main.stopFollow(); g.cameras.main.centerOn(x, y);
  const look={key:m.fish.texture.key, w:m.fish.displayWidth, h:m.fish.displayHeight, scale:m.fish.scaleX, x, y};
  window.__before=new Set(g.children.list);
  g.kill(m, me);
  const made=g.children.list.filter(o=>!window.__before.has(o) && o.type==='Image' && o.depth===3);
  const r=made.map(o=>({key:o.texture.key, frame:o.frame.name, w:o.displayWidth, h:o.displayHeight}));
  // The old fallback, drawn at the same place for the "before" picture: the atlas fish bone at the look's scale.
  const old=g.add.image(x, y-Math.max(90, look.h*1.2), 'kenney', 'fish_orange_skeleton').setScale(look.scale).setDepth(3);
  window.__old=old; return {look, remains:r, oldW:old.displayWidth, oldH:old.displayHeight};});
await p.waitForTimeout(250);
await p.screenshot({path:'/home/claude/stages/remains_before_after.png'});
await G(()=>window.__old.destroy());
await p.screenshot({path:'/home/claude/stages/remains_after.png'});
console.log('INFO', JSON.stringify(info));
const rem = info.remains.find(r=>r.key!=='kenney') ?? info.remains[0];
ok(!!rem && rem.key===info.look.key, "the dead man o' war is drawn from its own pixel look: "+JSON.stringify(info.remains));
ok(!!rem && rem.w <= info.look.w*1.01 && rem.h <= info.look.h*1.01, `its remains are no bigger than it was (${rem&&Math.round(rem.w)}x${rem&&Math.round(rem.h)} vs ${Math.round(info.look.w)}x${Math.round(info.look.h)}; the old bone was ${Math.round(info.oldW)}x${Math.round(info.oldH)})`);
ok(!info.remains.some(r=>r.key==='kenney'), 'no atlas fish bone');

// Every species with a pixel look: remains come from its own texture.
const all = await G(()=>{const g=window.game.scene.getScene('Game'); const me=g.creatures.find(c=>c.isPlayer); const bad=[]; const seen={};
  for (const c of [...g.creatures]) { const id=c.fish.species.id; if (c.isPlayer || c.guardian || c.boss || seen[id] || c.fish.texture.key==='kenney') continue; seen[id]=1;
    const before=new Set(g.children.list); const w=c.fish.displayWidth;
    g.spawnSkeleton(c.fish);
    const made=g.children.list.filter(o=>!before.has(o) && o.type==='Image');
    for (const o of made) { if (o.texture.key==='kenney' || o.displayWidth > w*1.5) bad.push(id+':'+o.texture.key+':'+Math.round(o.displayWidth)+'/'+Math.round(w)); o.destroy(); } }
  return {bad, n:Object.keys(seen).length};});
ok(all.bad.length===0 && all.n>5, `all ${all.n} pixel-look species leave pixel remains at their own size: `+JSON.stringify(all.bad));
ok(errs.length===0, 'no page errors '+JSON.stringify(errs.slice(0,3)));
await b.close();
