// dev screenshots: node tests/shots.cjs zone1,zone2 ... (writes tests/out/shot-*.png)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ids = (process.argv[2] || 'yard').split(',');
const hour = Number(process.argv[3] || 12.5), weather = process.argv[4] || 'clear';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.route('https://cdnjs.cloudflare.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js')) }));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title', null, { timeout: 30000 });
  if (ids[0] === 'title') { await page.waitForTimeout(1500); await page.screenshot({ path: path.join(__dirname, 'out/shot-title.png') }); ids.shift(); }
  await page.evaluate(([h, w]) => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.setQuality('high'); LOCKUP.world.setTime(h); LOCKUP.world.setWeather(w); LOCKUP.world.freeze(true); if (LOCKUP.prison) LOCKUP.prison.settle(); if (!LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); }, [hour, weather]);
  for (const id of ids) {
    const [zid, yaw, pitch] = id.split(':');
    if (zid === 'map') { await page.evaluate(() => { LOCKUP.world.teleport('yard'); }); await page.waitForTimeout(300); await page.keyboard.press('KeyM'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(__dirname, 'out/shot-map.png') }); await page.keyboard.press('Escape'); await page.waitForTimeout(300); continue; }
    await page.evaluate(([z, y, p]) => { if (z.includes('@')) { const [x, zz] = z.slice(1).split('/').map(Number); LOCKUP.test.placeAbs(0, x, zz); } else LOCKUP.world.teleport(z); LOCKUP.world.look(Number(y || 0), p == null ? 0.34 : Number(p)); }, [zid, yaw, pitch]);
    await page.waitForTimeout(900);
    const info = await page.evaluate(() => Object.assign(LOCKUP.measureDraw(), LOCKUP.world.player(), { fps: LOCKUP.G.fps | 0 }));
    console.log(id, JSON.stringify(info));
    await page.screenshot({ path: path.join(__dirname, 'out/shot-' + zid.replace(/[@/]/g, '_') + '.png') });
  }
  if (errs.length) console.log('ERR', errs.slice(0, 5));
  await b.close();
})();
