// Drifter Raptor with the touch joystick (Nov 30 bug): the joystick reports its direction in pixels (dirX 60, not 1), and
// walking multiplied by it, so a raptor on an iPad was flung across the island. Real touch drags on the joystick (CDP):
// right, right and a bit up, far right and up. It must walk at walking speed and stay on the ground.
import { chromium } from 'playwright-core';
const b = await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
const ctx = await b.newContext({viewport:{width:1180,height:820},hasTouch:true,isMobile:true});
const p = await ctx.newPage(); p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const G=(f,a)=>p.evaluate(f,a);
await p.goto('http://localhost:4173/'); await G(()=>localStorage.clear()); await p.reload();
await p.waitForFunction(()=>window.game?.scene.getScene('Game')?.menuMode,null,{timeout:60000});
await G(()=>{document.getElementById('btnCreature').click(); document.querySelector('[data-hero="raptor"]').click();});
await p.waitForTimeout(500); await G(()=>document.getElementById('btnPlay').click());
await p.waitForFunction(()=>{const g=window.game.scene.getScene('Game'); return !!g.player && !g.menuMode && g.landState==='land';},null,{timeout:30000});
await G(()=>{ const g=window.game.scene.getScene('Game'); g.player.invulnTimer=1e9; window.__air=0; g.events.on('postupdate',()=>{ if (g.landState!=='land') window.__air++; }); });
const cdp = await ctx.newCDPSession(p);
const tp=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints: type==='touchEnd'?[]:[{x,y,id:1}]});
const st=()=>G(()=>{const g=window.game.scene.getScene('Game'); return {x:g.player.x, t:g.time.now};});
let worst = 0;
// Land heroes get the D-pad: the thumb starts on its center (the joystick bug showed with any drag).
const c0 = await G(()=>{ const j=window.game.scene.getScene('Hud').joystick; return { x: j.homeX, y: j.homeY }; });
for (const [dx,dy] of [[60,0],[60,-25],[100,-40]]) {
  // Back to the middle of the Home Island (no fighter nearby).
  await G(()=>{ const g=window.game.scene.getScene('Game'); g.placeOnHomeIsland(); g.landLife.critters.forEach((k)=>{ if (g.landLife.cfg.kinds[k.kind].hostile) k.mode='rest', k.mt=99; }); });
  await tp('touchStart',c0.x,c0.y); await p.waitForTimeout(100);
  await tp('touchMove',c0.x+dx,c0.y+dy);
  const a = await st(); await p.waitForTimeout(1200); const c = await st();
  await tp('touchEnd'); await p.waitForTimeout(300);
  const speed = (c.x - a.x) / Math.max(0.05, (c.t - a.t) / 1000);
  worst = Math.max(worst, Math.abs(speed));
  ok(speed > 5 && speed < 600, `joystick (${dx}, ${dy}) walks right, never flung (CI runs slowly; the bug moved it 1500+ px/s): ${Math.round(speed)} px/s)`);
}
ok(await G(()=>window.__air) === 0, 'it never left the ground while walking');
// The raptor gets the retro D-pad: drags snap to full-strength arrows; straight up jumps.
ok(await G(()=>window.game.scene.getScene('Hud').joystick.dpad), 'a land hero gets the D-pad on touch');
await G(()=>{ const g=window.game.scene.getScene('Game'); g.placeOnHomeIsland(); });
const home = await G(()=>{ const j=window.game.scene.getScene('Hud').joystick; return { x: j.homeX, y: j.homeY }; });
await tp('touchStart',home.x+50,home.y-8); await p.waitForTimeout(150);
const st1 = await G(()=>{ const j=window.game.scene.getScene('Hud').joystick; return { x:j.x, y:j.y, s:j.strength }; });
ok(st1.x===1 && st1.y===0 && st1.s===1, 'right of center = the right arrow at full strength '+JSON.stringify(st1));
await tp('touchMove',home.x+2,home.y-55);
ok(await (async()=>{ for (let t=0;t<8000;t+=100){ if (await G(()=>window.game.scene.getScene('Game').landState==='air')) return true; await p.waitForTimeout(100);} return false; })(), 'the up arrow jumps');
await tp('touchEnd'); await p.waitForTimeout(300);
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
await b.close();
