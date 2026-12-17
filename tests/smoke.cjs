// quick dev smoke: boot with real or fake three, print errors and some world info
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const mode = process.argv[2] || 'real';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  await page.route('https://cdnjs.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, mode === 'real' ? 'node_modules/three/build/three.min.js' : 'fake-three.js')) }));
  const t0 = Date.now();
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  try { await page.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title', null, { timeout: 30000 }); } catch (e) { console.log('BOOT TIMEOUT', await page.evaluate(() => document.getElementById('loading') && document.getElementById('loading').innerText)); }
  console.log('boot ms', Date.now() - t0);
  const r = await page.evaluate(() => { const t = performance.now(); LOCKUP.world.finish(); return { ms: performance.now() - t, counts: LOCKUP.world.counts(), nav: LOCKUP.world.navInfo() }; }).catch((e) => 'ERR ' + e.message);
  console.log(JSON.stringify(r));
  if (process.argv[3]) console.log(JSON.stringify(await page.evaluate(process.argv[3]).catch((e) => 'ERR ' + e.message)));
  console.log(errs.slice(0, 15).join('\n'));
  await b.close();
})();
