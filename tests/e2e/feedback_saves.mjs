// Beta (Dec 12): "Send feedback" hands the tester's report to the share sheet (or copies it), and on iPhone/iPad in the
// browser the home screen offers "Keep your saves: add to Home Screen" until dismissed.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const errs = [];
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

// ---- desktop: Send feedback opens the share sheet with the report
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
await ctx.addInitScript(() => {
  window.__shared = [];
  navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); };
});
const p = await ctx.newPage(); p.setDefaultTimeout(60000);
p.on('pageerror', (e) => errs.push(e.message));
const G = (f, a) => p.evaluate(f, a);
await p.goto('http://localhost:4173/'); await G(() => localStorage.clear()); await p.reload();
await p.waitForFunction(() => document.getElementById('home')?.classList.contains('open') && window.game?.scene.getScene('Hud'), null, { timeout: 90000 });
ok(await G(() => !document.getElementById('btnFeedback').hidden), 'the home screen has Send feedback');
ok(await G(() => document.getElementById('btnHomeTip').hidden), 'no Home Screen tip on a desktop browser');
await p.click('#btnFeedback');
await p.waitForFunction(() => window.__shared.length > 0, null, { timeout: 5000 }).catch(() => {});
const shared = await G(() => window.__shared[0] || null);
ok(!!shared && /^Creature Evolution feedback\n/.test(shared.text) && /write here/.test(shared.text) && /-- v\d+\.\d+\.\d+ · /.test(shared.text), 'it opens the share sheet with the report: ' + JSON.stringify(shared?.text?.slice(0, 120)));
// Options > Beta reports has it too
await p.click('#cardOptions');
ok(await G(() => !!document.getElementById('oFeedback')), 'Options > Beta reports has Send feedback');
await p.click('#oFeedback');
ok(await p.waitForFunction(() => window.__shared.length > 1, null, { timeout: 5000 }).then(() => true, () => false), 'and it shares from there');
await ctx.close();

// ---- iPhone in Safari: the Home Screen tip, until dismissed
const phone = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: IPHONE });
const q = await phone.newPage(); q.setDefaultTimeout(60000);
q.on('pageerror', (e) => errs.push(e.message));
const H = (f, a) => q.evaluate(f, a);
await q.goto('http://localhost:4173/'); await H(() => localStorage.clear()); await q.reload();
await q.waitForFunction(() => document.getElementById('home')?.classList.contains('open'), null, { timeout: 90000 });
ok(await H(() => !document.getElementById('btnHomeTip').hidden), 'iPhone in the browser: the home screen offers to keep the saves');
await H(() => document.getElementById('btnHomeTip').click());
ok(await H(() => /Add to Home Screen/.test(document.querySelector('.panel')?.textContent || '')), 'the panel says how to add it to the Home Screen');
await H(() => document.getElementById('htDone').click());
ok(await H(() => document.getElementById('btnHomeTip').hidden && localStorage.getItem('ce.homeTip') === 'done'), 'Got it hides the tip and remembers it');
await q.reload();
await q.waitForFunction(() => document.getElementById('home')?.classList.contains('open'), null, { timeout: 90000 });
ok(await H(() => document.getElementById('btnHomeTip').hidden), 'it stays hidden after a reload');
await phone.close();

ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
await b.close();
