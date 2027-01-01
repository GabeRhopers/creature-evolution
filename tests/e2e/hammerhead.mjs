// The Great Hammerhead, the eighth hero (Rhopers' strips, Dec 28): pick it, start inside its egg, hatch in a flash of
// lightning at the juvenile stage (the `hatch` pose), use the Electric Pulse (SHOCK, the `special` pose) and grow up.
// Screenshots go to /home/claude/stages/hammerhead_*.png (uploaded by CI).
import { chromium } from 'playwright-core';
const b = await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
const p = await b.newPage({viewport:{width:820,height:1180}});
p.setDefaultNavigationTimeout(90000); p.setDefaultTimeout(60000); // slow CI runners
const errs=[]; p.on('pageerror',e=>{errs.push(e.message); console.log('STACK', e.stack);});
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) process.exitCode=1;};
const G=(f,a)=>p.evaluate(f,a);
const S=()=>G(()=>{const g=window.game.scene.getScene('Game'),pl=g.player;return {species:pl.species.id, lv:pl.level, stage:pl.stage?.id, tex:pl.texture.key, frame:pl.frame.name, ability:g.ability.label}});
const waitFor = async (fn, ms, arg) => { for (let t=0; t<ms; t+=100) { if (await G(fn, arg)) return true; await p.waitForTimeout(100); } return G(fn, arg); };
const grow=async(level)=>{ await G((lv)=>{const g=window.game.scene.getScene('Game'); g.player.setLevel(lv); g.grantXp(g.player.xpNeeded+1);}, level-1);
  await waitFor((lv)=>window.game.scene.getScene('Game').player.level===lv, 5000, level);
  await waitFor(()=>window.game.scene.getScene('Game').evolveLock<=0, 20000); };
const shot=async(name)=>{ try { await p.screenshot({path:`/home/claude/stages/hammerhead_${name}.png`}); } catch (e) { console.log('no screenshot', e.message); } };

await p.goto('http://localhost:4173/'); await G(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(3500);
await G(()=>window.addEventListener('ce:perk',()=>setTimeout(()=>document.querySelector('[data-perk]')?.click(),30)));
const heroes = await G(()=>[...document.querySelectorAll('[data-hero]')].map(b=>b.dataset.hero));
ok(heroes.includes('hammerhead'), 'home offers the Great Hammerhead: '+heroes.join());
ok(await G(()=>{ document.getElementById('btnCreature').click(); const r=[...document.querySelectorAll('[data-hero]')].map(b=>b.getBoundingClientRect()); return r.every(x=>x.right<=window.innerWidth && x.left>=0);}), 'all the hero cards fit on an iPad screen');
await G(()=>document.querySelector('[data-hero="hammerhead"]').scrollIntoView({block:'center'})); await p.waitForTimeout(600);
await shot('picker');
await p.click('[data-hero="hammerhead"]'); await p.waitForTimeout(800);
ok(await G(()=>document.getElementById('heroCroc').getAttribute('aria-label')==='The Great Hammerhead'), 'the home logo shows the Great Hammerhead');
await shot('home');
await p.click('#btnPlay');
await waitFor(()=>{const g=window.game.scene.getScene('Game'); return g.player && !g.menuMode;}, 30000); await p.waitForTimeout(800);

let s=await S();
ok(s.species==='hammerhead' && s.stage==='hatchling' && s.tex==='stage_hammerhead_hatchling' && s.ability==='DART', 'a Great Hammerhead run starts in its egg with DART: '+JSON.stringify(s));
await G(()=>{const g=window.game.scene.getScene('Game'); g.cameras.main.setZoom(1.8);}); await p.waitForTimeout(500);
await shot('egg');
await G(()=>{const pl=window.game.scene.getScene('Game').player; pl.sinceHurt=0;});
ok(await waitFor(()=>{const pl=window.game.scene.getScene("Game").player; pl.sinceHurt=0; pl.jaw=null; pl.biteAnim=0; pl.animate(0.001); return pl.frame.name===pl.skinFrames?.damage;}, 3000), 'it flashes its hurt frame when hit');

// Hatching: growing into a juvenile plays the hatch pose once.
await G(()=>{const pl=window.game.scene.getScene('Game').player; pl.sinceHurt=9; const o=pl.playHatch.bind(pl); pl.playHatch=()=>{const r=o(); if (r) window.__hatched=(window.__hatched||0)+1; return r;};});
await grow(11); s=await S();
ok(s.stage==='juvenile' && s.tex==='stage_hammerhead_juvenile' && s.ability==='SHOCK', 'juvenile Great Hammerhead with SHOCK: '+JSON.stringify(s));
ok(await G(()=>window.__hatched===1), 'it broke out of its egg with the hatch animation');
ok(await waitFor(()=>{const pl=window.game.scene.getScene("Game").player; pl.jaw=null; pl.biteAnim=0; pl.sinceHurt=9; if (!(pl.hatchAnim>0)) pl.playHatch(); pl.animate(0.001); return (pl.skinFrames?.hatch ?? []).includes(pl.frame.name);}, 3000), 'the hatch frames show while it plays');
await G(()=>{const pl=window.game.scene.getScene('Game').player; pl.hatchAnim=0;});

// Electric Pulse: the special pose, an electric ring, nearby fish stunned.
await G(()=>{const g=window.game.scene.getScene('Game'); g.abilityCooldown=0; g.player.stunTimer=0; g.useAbility();});
ok(await G(()=>{const g=window.game.scene.getScene('Game'); return g.abilityCooldown>0 && g.slamFx && g.slamFx.color===0x2ce8f5 && g.player.specialAnim>0;}), 'SHOCK fires the Electric Pulse: cooldown, electric ring, special pose');
ok(await waitFor(()=>{const pl=window.game.scene.getScene("Game").player; pl.jaw=null; pl.biteAnim=0; pl.sinceHurt=9; if (!(pl.specialAnim>0)) pl.playSpecial(); pl.animate(0.001); return (pl.skinFrames?.special ?? []).includes(pl.frame.name);}, 3000), 'the electric frames show while it fires');
await G(()=>{const g=window.game.scene.getScene('Game'); g.cameras.main.setZoom(1.6); g.player.playSpecial();}); await p.waitForTimeout(250);
await shot('shock');

await grow(21); s=await S();
ok(s.stage==='adult' && s.tex==='stage_hammerhead_adult' && s.ability==='FRENZY', 'adult Great Hammerhead with FRENZY: '+JSON.stringify(s));
await G(()=>{const g=window.game.scene.getScene('Game'); g.cameras.main.setZoom(1.6);}); await p.waitForTimeout(600);
await shot('adult');
ok(await G(()=>{const sp=window.game.scene.getScene('Game').player.species; return sp.turnSpeed>5 && sp.armor<0.12;}), 'it turns quickly with a thin hide');
// Jan 1 bug: on a slow phone the run started before the hammerhead's designs arrived (the home screen waits at most 4 s)
// and it stayed drawn as the crocodile placeholder. Delay those designs by 7 s: the run must switch to its own art.
{
  const ctx2 = await b.newContext({viewport:{width:390,height:844}, serviceWorkers:'block'});
  const q = await ctx2.newPage(); q.setDefaultTimeout(60000);
  q.on('pageerror',e=>errs.push(e.message));
  await q.route('**/studio/seeds/hammerhead-*.json', async (r) => { await new Promise((res)=>setTimeout(res, 7000)); await r.continue(); });
  const H=(f,a)=>q.evaluate(f,a);
  const until = async (fn, ms) => { for (let t=0; t<ms; t+=200) { if (await H(fn).catch(()=>false)) return true; await q.waitForTimeout(200); } return false; };
  await q.goto('http://localhost:4173/');
  await until(()=>document.getElementById('home')?.classList.contains('open') && !!window.game?.scene.getScene('Game'), 90000);
  await H(()=>{ document.getElementById('btnCreature').click(); document.querySelector('[data-hero="hammerhead"]').click(); });
  await q.click('#btnPlay');
  ok(await until(()=>{const g=window.game.scene.getScene('Game'); return g.player && !g.menuMode && g.player.species.id==='hammerhead';}, 30000), 'slow designs: the run is still a Great Hammerhead');
  ok(await until(()=>window.game.scene.getScene('Game').player.texture.key==='stage_hammerhead_hatchling', 20000), 'slow designs: it switches to its own egg art as soon as the designs arrive: '+await H(()=>window.game.scene.getScene('Game').player.texture.key));
  await ctx2.close();
}
ok(errs.length===0, 'no page errors '+errs.slice(0,3).join(' | '));
await b.close();
