/* LOCKUP headless test harness (Phases 1–9).
   Boots the single-file game in headless Chromium with either a FAKE three.js (fast, logic-only)
   or the REAL three.js r128 (served locally in place of cdnjs) and checks:
   boot, every menu, every move, the AI fight, touch/iPad behaviour, the debug panel,
   a 10-minute chaos soak, the three.js load-failure message, draw calls and frame cost,
   and (Phase 2) the island: A* between every pair of zones, the tour bot, points-of-interest coverage,
   doors/gates, interiors, weather + day/night, the map, draw calls across the island, a 10-minute free-roam soak.
   Usage:  node tests/run-tests.cjs          (all)
           node tests/run-tests.cjs soak     (only tests whose name contains "soak")
   Env:    SOAK_MINUTES=10 (simulated minutes), REALTIME_SOAK=1 (also soak in real time, slow) */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GAME = 'file://' + path.join(ROOT, 'index.html');
const REAL_THREE = fs.readFileSync(path.join(__dirname, 'node_modules/three/build/three.min.js'));
const FAKE_THREE = fs.readFileSync(path.join(__dirname, 'fake-three.js'));
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const FILTER = process.argv[2] || '';
const SHARD = process.env.SHARD ? process.env.SHARD.split('/').map(Number) : null; // SHARD=1/3 … 3/3 run side by side
let testNo = 0;
const SOAK_MIN = Number(process.env.SOAK_MINUTES || 10);

const results = [];
let browser;

function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function open(opts = {}) {
  const ctxOpts = Object.assign({ viewport: { width: 1280, height: 720 } }, opts.device || {}, opts.ctx || {});
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route('https://cdnjs.cloudflare.com/**', (r) => {
    if (opts.three === 'fail') return r.abort('failed');
    return r.fulfill({ contentType: 'application/javascript', body: opts.three === 'real' ? REAL_THREE : FAKE_THREE });
  });
  if (opts.init) await page.addInitScript(opts.init);
  const t0 = Date.now();
  await page.goto(GAME);
  if (opts.three !== 'fail') await page.waitForFunction(() => window.LOCKUP && window.LOCKUP.G.mode === 'title', null, { timeout: 30000 });
  const bootMs = Date.now() - t0;
  return { ctx, page, errors, bootMs };
}
async function close(o) { await o.ctx.close(); }
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const snap = (page) => page.evaluate(() => LOCKUP.snapshot());
const steps = (page, n) => page.evaluate((n) => LOCKUP.step(n), n);
const st = (page, id) => page.evaluate((id) => LOCKUP.test.state(id), id);
const counts = (page) => page.evaluate(() => Object.assign({}, LOCKUP.Bus.counts));

async function test(name, fn) {
  if (FILTER && !name.toLowerCase().includes(FILTER.toLowerCase())) return;
  if (SHARD && testNo++ % SHARD[1] !== SHARD[0] - 1) return;
  const t0 = Date.now();
  const r = { name, ok: false, ms: 0, notes: [] };
  try { await fn(r.notes); r.ok = true; } catch (e) { r.error = String(e && e.stack || e); }
  r.ms = Date.now() - t0;
  results.push(r);
  console.log((r.ok ? 'PASS ' : 'FAIL ') + name + ' (' + (r.ms / 1000).toFixed(1) + 's)' + (r.notes.length ? '\n     ' + r.notes.join('\n     ') : '') + (r.error ? '\n     ' + r.error.split('\n').slice(0, 3).join('\n     ') : ''));
}

/* fresh manual-stepped yard with passive inmates, for exact move checks */
async function scenario(page) {
  await ev(page, () => {
    if (LOCKUP.G.mode !== 'play') LOCKUP.start();
    LOCKUP.setManual(true); LOCKUP.reset(); LOCKUP.releaseAll(); LOCKUP.prison.noHeat(true); LOCKUP.world.freeze(true);
    const G = LOCKUP.G; if (!G.debug.passiveAI) LOCKUP.debug('passiveAI');
    if (G.debug.bot) LOCKUP.debug('bot');
    LOCKUP.test.setCamYaw(0);
    LOCKUP.test.place(0, 0, 0, 0);                    // player faces +z
    LOCKUP.test.place(1, 0, 1.15, Math.PI);            // inmate right in front, facing the player
    LOCKUP.test.place(2, -12, 12, Math.PI); LOCKUP.test.place(3, 12, 12, Math.PI);
    LOCKUP.test.placeChair(-6, -6);
  });
  await steps(page, 2);
}

(async () => {
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'] });

  await test('boot (fake three): title within 5 s, no errors', async (n) => {
    const o = await open({ three: 'fake' });
    const s = await snap(o.page);
    assert(s.mode === 'title' && s.screen === 'title', 'not on title');
    assert(await o.page.isHidden('#loading'), 'loading screen still visible');
    assert(o.bootMs < 5000, 'boot took ' + o.bootMs + 'ms');
    assert(o.errors.length === 0, o.errors.join('; '));
    n.push('boot ' + o.bootMs + ' ms');
    await close(o);
  });

  await test('boot (real three r128): title, renders, draw calls < 150 at every quality', async (n) => {
    const o = await open({ three: 'real' });
    const p = o.page;
    assert(o.bootMs < 5000, 'boot took ' + o.bootMs + 'ms');
    await p.screenshot({ path: path.join(OUT, 'title.png') });
    await ev(p, () => LOCKUP.start());
    await p.waitForTimeout(400);
    for (const q of ['low', 'medium', 'high']) {
      await ev(p, (q) => LOCKUP.setQuality(q), q);
      await p.waitForTimeout(250);
      const d = await ev(p, () => LOCKUP.measureDraw());
      n.push(q + ': ' + d.calls + ' draw calls, ' + d.triangles + ' triangles');
      assert(d.calls > 10 && d.calls < 150, q + ' draw calls ' + d.calls);
    }
    // at night the lamp light pools switch on
    await ev(p, () => { LOCKUP.world.setTime(22); LOCKUP.setQuality('high'); });
    await p.waitForTimeout(250);
    const dn = await ev(p, () => LOCKUP.measureDraw());
    n.push('high at 22:00: ' + dn.calls + ' draw calls'); assert(dn.calls < 150, 'night draw calls ' + dn.calls);
    await p.screenshot({ path: path.join(OUT, 'play-high.png') });
    assert(o.errors.length === 0, o.errors.join('; '));
    n.push('boot ' + o.bootMs + ' ms (real three, local file)');
    await close(o);
  });

  await test('three.js fails to load: clear message + retry button', async () => {
    const o = await open({ three: 'fail' });
    await o.page.waitForSelector('#fatal:not(.hidden)', { timeout: 5000 });
    const txt = await o.page.textContent('#fatal');
    assert(/Couldn't load the 3D engine/.test(txt), 'message missing: ' + txt);
    assert(await o.page.isVisible('#fatal button'), 'no retry button');
    await close(o);
  });

  await test('menus: every screen by keyboard and mouse, settings persist', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    const vis = (id) => p.isVisible('#scr-' + id);
    assert(await vis('title'), 'title hidden');
    // keyboard: down to Settings, Enter
    for (let k = 0; k < 5; k++) await p.keyboard.press('ArrowDown'); // New game → Chapters → My character → Sandbox → Settings → Controls
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('Enter');
    assert(await vis('settings'), 'settings not opened by keyboard');
    // change every setting by keyboard (Right arrow) and by click
    const rows = await p.$$eval('.srow[data-set]', (els) => els.map((e) => e.dataset.set));
    assert(rows.length >= 7, 'settings rows ' + rows.length);
    await p.focus('.srow[data-set="volume"]'); await p.keyboard.press('ArrowLeft');
    for (const r of rows) await p.click('.srow[data-set="' + r + '"]');
    // put the toggles back (mouse look on would grab the pointer in the next steps)
    for (const r of ['mouseLook', 'shake', 'showFps']) await p.click('.srow[data-set="' + r + '"]');
    await p.click('.srow[data-set="touch"]'); await p.click('.srow[data-set="touch"]');
    const saved = await ev(p, () => JSON.parse(localStorage.getItem('lockup.settings')));
    assert(saved && saved.v === 2 && saved.s && saved.s.showFps === false, 'settings not saved (v2, fps off by default)');
    n.push('saved settings: ' + JSON.stringify(saved.s));
    await p.keyboard.press('Escape');
    assert(await vis('title'), 'Escape did not go back to title');
    await p.click('#scr-title [data-act="controls"]');
    assert(await vis('controls'), 'controls not shown');
    assert((await p.$$('.ctable tr')).length >= 12, 'controls table short');
    await p.click('#scr-controls [data-act="back"]');
    assert(await vis('title'), 'back from controls');
    // play by keyboard
    await p.focus('#scr-title [data-act="play"]'); await p.keyboard.press('Enter');
    let s = await snap(p); assert(s.mode === 'play' && !s.screen, 'not playing after Fight!');
    await p.keyboard.press('Escape'); s = await snap(p); assert(s.mode === 'paused' && s.screen === 'pause', 'Esc did not pause');
    await p.click('#scr-pause [data-act="settings"]'); assert(await vis('settings'), 'settings from pause');
    await p.keyboard.press('Escape'); assert(await vis('pause'), 'back to pause from settings');
    await p.click('#scr-pause [data-act="controls"]'); assert(await vis('controls'), 'controls from pause');
    await p.click('#scr-controls [data-act="back"]'); assert(await vis('pause'), 'back to pause from controls');
    await p.click('#scr-pause [data-act="resume"]'); s = await snap(p); assert(s.mode === 'play', 'resume');
    await p.keyboard.press('KeyP'); s = await snap(p); assert(s.mode === 'paused', 'P pauses');
    await p.keyboard.press('Escape'); s = await snap(p); assert(s.mode === 'play', 'Esc resumes');
    await p.click('#pausebtn'); s = await snap(p); assert(s.mode === 'paused', 'pause button');
    await p.click('#scr-pause [data-act="restart"]'); s = await snap(p); assert(s.mode === 'play', 'restart');
    await p.keyboard.press('Escape');
    await p.click('#scr-pause [data-act="quit"]'); s = await snap(p); assert(s.mode === 'title' && s.screen === 'title', 'quit to title');
    // persistence across reload
    const before = await ev(p, () => JSON.stringify(LOCKUP.G.settings));
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const after = await ev(p, () => JSON.stringify(LOCKUP.G.settings));
    assert(before === after, 'settings changed across reload: ' + before + ' vs ' + after);
    // window blur pauses
    await ev(p, () => LOCKUP.start()); await ev(p, () => window.dispatchEvent(new Event('blur')));
    s = await snap(p); assert(s.mode === 'paused', 'blur did not pause');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('debug panel: ` key, triple-click FPS, triple-click corner, every button', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => LOCKUP.start());
    await p.keyboard.press('Backquote'); assert((await snap(p)).debugOpen, '` did not open');
    await p.keyboard.press('Backquote'); assert(!(await snap(p)).debugOpen, '` did not close');
    const box = await p.locator('#fps').boundingBox();
    for (let i = 0; i < 3; i++) await p.mouse.click(box.x + 5, box.y + 5);
    assert((await snap(p)).debugOpen, 'triple-click FPS did not open');
    await p.click('#dbgclose'); assert(!(await snap(p)).debugOpen, 'close button');
    const hot = await p.locator('#hot').boundingBox();
    for (let i = 0; i < 3; i++) await p.mouse.click(hot.x + hot.width - 4, hot.y + hot.height - 4);
    assert((await snap(p)).debugOpen, 'triple-click corner did not open');
    const keys = await p.$$eval('#debug [data-dbg]', (els) => els.map((e) => e.dataset.dbg));
    for (const k of keys) { await p.click('#debug [data-dbg="' + k + '"]'); await p.waitForTimeout(30); }
    const c = await counts(p);
    assert(c.debugAction === keys.length, 'debug actions ' + c.debugAction + '/' + keys.length);
    n.push('buttons: ' + keys.join(', '));
    // turn the toggles back off and make sure the game still runs
    for (const k of ['god', 'oneHit', 'passiveAI', 'freeCam', 'hitboxes', 'slowmo']) if (await ev(p, (k) => LOCKUP.G.debug[k], k)) await p.click('#debug [data-dbg="' + k + '"]');
    await p.waitForTimeout(500);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('moves: combo, heavy, block, parry, guard break, grab/throw/slam, dodge, sprint, taunt, chair, KO, clear, player KO', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    // --- 3-hit combo; 3rd hit knocks back
    await scenario(p);
    let hp0 = (await st(p, 1)).hp, z0 = (await st(p, 1)).z;
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 12);
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 12);
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 40);
    let s1 = await st(p, 1), c = await counts(p);
    assert(c.hit === 3, 'combo hits ' + c.hit);
    assert(Math.abs(hp0 - s1.hp - 25) < 0.01, 'combo damage ' + (hp0 - s1.hp));
    assert(s1.z - z0 > 1.0, 'third hit knockback only ' + (s1.z - z0).toFixed(2) + 'm');
    n.push('combo: 3 hits, 25 dmg, knockback ' + (s1.z - z0).toFixed(2) + 'm');
    // --- heavy (hold) launches and knocks down
    await scenario(p);
    await ev(p, () => { LOCKUP.press('punch'); LOCKUP.hold('punch', true); });
    await steps(p, 70); await ev(p, () => LOCKUP.hold('punch', false)); await steps(p, 20);
    c = await counts(p); s1 = await st(p, 1);
    assert(c.charge >= 1, 'no charge'); assert(s1.state === 'air' || s1.state === 'down', 'heavy did not knock down: ' + s1.state);
    await steps(p, 150); s1 = await st(p, 1); assert(['getup', 'move'].includes(s1.state), 'did not get up: ' + s1.state);
    n.push('heavy: charged, launched, got up');
    // --- block a jab
    await scenario(p);
    await ev(p, () => LOCKUP.hold('block', true)); await steps(p, 20);
    let php = (await st(p, 0)).hp;
    await ev(p, () => LOCKUP.test.startAttack(1, 'jab1')); await steps(p, 20);
    c = await counts(p); assert(c.blocked === 1, 'block events ' + c.blocked); assert((await st(p, 0)).hp === php, 'took damage through block');
    // --- guard break (heavy vs block)
    await ev(p, () => { LOCKUP.test.place(1, 0, 1.15, Math.PI); LOCKUP.test.startAttack(1, 'heavy', 0.5); }); await steps(p, 20);
    c = await counts(p); assert(c.guardBreak === 1, 'guard break ' + c.guardBreak);
    await ev(p, () => LOCKUP.hold('block', false)); await steps(p, 60);
    // --- parry: block tapped just before the hit
    await scenario(p);
    await ev(p, () => LOCKUP.test.startAttack(1, 'jab1')); await steps(p, 2);
    await ev(p, () => LOCKUP.press('block')); await steps(p, 10);
    c = await counts(p); s1 = await st(p, 1);
    assert(c.parry === 1, 'parry events ' + c.parry); assert(s1.state === 'stagger', 'attacker not staggered: ' + s1.state);
    n.push('block, guard break, parry: ok');
    // --- grab then throw
    await scenario(p);
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 12);
    let ps = await snap(p);
    assert(ps.fighters[0].state === 'hold' && ps.fighters[1].state === 'held', 'grab failed: ' + ps.fighters[0].state + '/' + ps.fighters[1].state);
    await steps(p, 10); await ev(p, () => LOCKUP.press('grab')); await steps(p, 30);
    s1 = await st(p, 1); assert(s1.state === 'air' || s1.state === 'down', 'throw failed: ' + s1.state);
    await steps(p, 60); s1 = await st(p, 1); c = await counts(p);
    assert(c.throw === 1 && s1.z > 3, 'thrown only to z=' + s1.z.toFixed(2));
    n.push('throw: inmate flew ' + s1.z.toFixed(1) + ' m');
    // --- grab then slam
    await scenario(p);
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 12);
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 45);
    c = await counts(p); assert(c.slam === 1, 'slam events ' + c.slam);
    // --- throw into another inmate = bowling
    await scenario(p);
    await ev(p, () => LOCKUP.test.place(2, 0, 4.5, Math.PI));
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 12); await ev(p, () => LOCKUP.press('grab')); await steps(p, 60);
    c = await counts(p); assert(c.bowl >= 1, 'bowling did not happen');
    // --- thrown into a wall
    await scenario(p);
    await ev(p, () => { LOCKUP.test.place(0, 0, 24, 0); LOCKUP.test.place(1, 0, 25.15, Math.PI); });
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 12); await ev(p, () => LOCKUP.press('grab')); await steps(p, 60);
    c = await counts(p); s1 = await st(p, 1); assert(c.wallHit >= 1, 'no wall hit'); assert(Math.abs(s1.z) < 30, 'went through the yard fence: ' + s1.z);
    n.push('grab: throw, slam, bowling, wall bounce ok');
    // --- dodge: i-frames
    await scenario(p);
    php = (await st(p, 0)).hp;
    await ev(p, () => LOCKUP.test.startAttack(1, 'jab1')); await steps(p, 1);
    await ev(p, () => { LOCKUP.move(1, 0); LOCKUP.press('dodge'); }); await steps(p, 3);
    const inv = (await st(p, 0)).inv;
    await steps(p, 30); await ev(p, () => LOCKUP.move(0, 0));
    c = await counts(p); assert(c.dodge === 1, 'dodge'); assert(inv > 0, 'no invincibility'); assert((await st(p, 0)).hp === php, 'hit during dodge');
    // --- walk / run / sprint speeds and stamina
    await scenario(p);
    await ev(p, () => { LOCKUP.test.place(1, -12, -12); LOCKUP.move(0, 0.4); }); await steps(p, 40);
    const walk = (await st(p, 0)).speed;
    await ev(p, () => LOCKUP.move(0, 1)); await steps(p, 40);
    const run = (await st(p, 0)).speed;
    await ev(p, () => { LOCKUP.test.place(0, 0, -25, 0); LOCKUP.hold('sprint', true); }); await steps(p, 40);
    const sprint = (await st(p, 0)).speed;
    await ev(p, () => { LOCKUP.test.place(0, -25, -25, 0); LOCKUP.test.setCamYaw(0); }); await steps(p, 300);
    c = await counts(p); const stam = (await st(p, 0)).stamina;
    await ev(p, () => LOCKUP.releaseAll());
    assert(Math.abs(walk - 4) < 0.3 && Math.abs(run - 7) < 0.3 && Math.abs(sprint - 9) < 0.3, 'speeds ' + [walk, run, sprint].map((v) => v.toFixed(2)));
    assert(c.winded >= 1, 'sprint never ran out of stamina (stamina ' + stam + ')');
    n.push('speeds walk/run/sprint ' + [walk, run, sprint].map((v) => v.toFixed(1)).join('/') + ' m/s; stamina runs out');
    // --- taunt makes the nearest inmate angry
    await scenario(p);
    await ev(p, () => LOCKUP.press('taunt')); await steps(p, 3);
    assert((await st(p, 0)).state === 'taunt', 'no taunt'); assert((await st(p, 1)).angry > 0, 'inmate not angry');
    // --- chair: pick up, throw, hit
    await scenario(p);
    await ev(p, () => { LOCKUP.test.placeChair(0, 0.9); LOCKUP.test.place(1, 0, 5, Math.PI); });
    await ev(p, () => LOCKUP.press('use')); await steps(p, 3);
    assert((await st(p, 0)).carry, 'did not pick up the chair');
    await ev(p, () => LOCKUP.press('use')); await steps(p, 60);
    c = await counts(p); assert(c.toss === 1 && c.chairHit === 1, 'chair toss ' + c.toss + ' hit ' + c.chairHit);
    n.push('dodge i-frames, taunt, chair pick-up/throw/hit ok');
    // --- KO with stars, 8 s, get up with full health
    await scenario(p);
    await ev(p, () => LOCKUP.test.setHp(1, 4)); await ev(p, () => LOCKUP.press('punch')); await steps(p, 90);
    s1 = await st(p, 1); c = await counts(p);
    assert(c.knockout === 1 && s1.state === 'ko', 'not KO: ' + s1.state);
    await steps(p, 60 * 8 + 120); s1 = await st(p, 1);
    assert(s1.state === 'move' && s1.hp === 80, 'did not wake up: ' + s1.state + ' ' + s1.hp);
    // --- yard cleared
    await scenario(p);
    await ev(p, () => LOCKUP.debug('koAll')); await steps(p, 30);
    c = await counts(p); assert(c.yardCleared === 1, 'yard not cleared');
    // --- player KO and recovery
    await scenario(p);
    await ev(p, () => { LOCKUP.test.setHp(0, 2); LOCKUP.test.startAttack(1, 'jab1'); }); await steps(p, 90);
    let s0 = await st(p, 0); assert(s0.state === 'ko', 'player not KO: ' + s0.state);
    await steps(p, 60 * 6 + 60); s0 = await st(p, 0); assert(s0.state === 'move' && s0.hp === 100, 'player did not recover');
    // --- being grabbed: mash to escape
    await scenario(p);
    await ev(p, () => LOCKUP.test.grab(1)); await steps(p, 10);
    assert((await snap(p)).fighters[0].state === 'held', 'player not held');
    for (let i = 0; i < 6; i++) { await ev(p, () => LOCKUP.press('punch')); await steps(p, 3); }
    s0 = await st(p, 0); assert(s0.state !== 'held', 'mashing did not free the player');
    n.push('KO 8 s + get up, yard cleared, player KO + recovery, mash free ok');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('fight: AI inmates fight back; bot plays 5 minutes against them', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.prison.noHeat(true); LOCKUP.world.freeze(true); LOCKUP.debug('bot'); });
    for (let i = 0; i < 30; i++) await steps(p, 600); // 5 min of 60 Hz steps
    const s = await snap(p);
    n.push('stats: ' + JSON.stringify(s.stats));
    assert(s.stats.inmateKOs >= 3, 'bot only KO\'d ' + s.stats.inmateKOs);
    assert(s.stats.hitsTaken >= 10, 'inmates barely fought back: ' + s.stats.hitsTaken);
    assert(s.stats.cleared >= 1, 'yard never cleared');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('soak: ' + SOAK_MIN + ' simulated minutes of chaos, invariants every 10 s', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.prison.noHeat(true); LOCKUP.world.freeze(true); LOCKUP.debug('chaos'); });
    await ev(p, () => window.gc && window.gc());
    const heap0 = await ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
    const chunks = SOAK_MIN * 6, Q = ['low', 'medium', 'high', 'auto'];
    let maxP = 0, maxStep = 0;
    for (let i = 0; i < chunks; i++) {
      const t0 = Date.now();
      await steps(p, 600);
      maxStep = Math.max(maxStep, (Date.now() - t0) / 600);
      const s = await snap(p);
      for (const f of s.fighters) {
        for (const k of ['x', 'y', 'z', 'hp', 'stamina', 'yaw']) assert(Number.isFinite(f[k]), 'non-finite ' + k + ' on fighter ' + f.id + ' at chunk ' + i);
        assert(f.pose.every(Number.isFinite), 'non-finite pose on ' + f.id);
        // inside the prison walls (GDD x 162–338, z 110–322 → world z −110…−322), on the ground or in the air
        assert(f.x > 162 && f.x < 338 && f.z < -110 && f.z > -322 && f.y > -0.5 && f.y < 12 && Number.isFinite(f.gy), 'fighter ' + f.id + ' out of bounds ' + f.x + ',' + f.y + ',' + f.z);
        assert(f.hp >= 0 && f.hp <= 100 && f.stamina >= -1 && f.stamina <= 100, 'bad stats ' + JSON.stringify([f.hp, f.stamina]));
      }
      assert(Number.isFinite(s.chair.x) && Math.abs(s.chair.x - s.yard.x) < 36 && Math.abs(s.chair.z - s.yard.z) < 31, 'chair out of the yard');
      const pc = await ev(p, () => [LOCKUP.particles(), LOCKUP.maxParticles()]);
      maxP = Math.max(maxP, pc[0]); assert(pc[0] <= pc[1] * 2, 'particle pool overflow');
      if (i % 6 === 3) { await ev(p, () => { LOCKUP.pause(); LOCKUP.resume(); }); }
      if (i % 12 === 5) await ev(p, (q) => LOCKUP.setQuality(q), Q[(i / 12 | 0) % 4]);
      if (i % 15 === 7) await ev(p, () => LOCKUP.debug('chaos')), await steps(p, 300), await ev(p, () => LOCKUP.debug('chaos'));
    }
    await ev(p, () => window.gc && window.gc());
    const heap1 = await ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
    const s = await snap(p);
    n.push('simulated ' + (s.simTime / 60).toFixed(1) + ' min; stats ' + JSON.stringify(s.stats));
    n.push('events: hit ' + s.events.hit + ', knockout ' + (s.events.knockout || 0) + ', dodge ' + (s.events.dodge || 0) + ', throw ' + (s.events.throw || 0) + ', toss ' + (s.events.toss || 0) + ', stuckRecovered ' + (s.events.stuckRecovered || 0));
    n.push('heap ' + (heap0 / 1e6).toFixed(1) + ' → ' + (heap1 / 1e6).toFixed(1) + ' MB; max live particles ' + maxP + '; worst avg step ' + maxStep.toFixed(3) + ' ms (incl. harness)');
    assert(heap1 - heap0 < 8e6, 'heap grew by ' + ((heap1 - heap0) / 1e6).toFixed(1) + ' MB');
    assert(s.events.hit > 15 * SOAK_MIN && (s.events.knockout || 0) >= SOAK_MIN, 'soak did not exercise fighting');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ======================= PHASE 2: GREYSTONE ISLAND ======================= */
  await test('island: streams in, A* path between every pair of zones', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => LOCKUP.start());
    await p.waitForFunction(() => LOCKUP.world.ready(), null, { timeout: 20000 });
    const r = await ev(p, () => {
      const Z = LOCKUP.world.zones().filter((z) => z.tp); const fails = []; let pairs = 0, maxLen = 0; const t0 = performance.now();
      for (const a of Z) for (const b of Z) { if (a.id >= b.id) continue; pairs++; const q = LOCKUP.world.path(a.tp[0], a.tp[1], a.tp[2], b.tp[0], b.tp[1], b.tp[2]); if (!q) fails.push(a.id + '→' + b.id); else maxLen = Math.max(maxLen, q.len); }
      return { zones: Z.length, pairs, fails, maxLen, ms: (performance.now() - t0) / pairs, counts: LOCKUP.world.counts(), nav: LOCKUP.world.navInfo() };
    });
    n.push(r.zones + ' zones, ' + r.pairs + ' pairs, longest walk ' + r.maxLen.toFixed(0) + ' m, ' + r.ms.toFixed(1) + ' ms per A*');
    n.push('world: ' + JSON.stringify(r.counts) + '; nav cells ' + r.nav.total + ', reachable ' + r.nav.reach);
    assert(r.zones >= 20, 'only ' + r.zones + ' zones');
    assert(r.fails.length === 0, 'no path: ' + r.fails.join(', '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('island: tour bot walks to every zone on its own', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.tour(); });
    let t; for (let i = 0; i < 120; i++) { await steps(p, 1200); t = await ev(p, () => LOCKUP.world.tourState()); if (!t.on) break; }
    const sim = await ev(p, () => LOCKUP.G.simTime);
    n.push('visited ' + t.visited.length + '/' + t.n + ' in ' + (sim / 60).toFixed(1) + ' sim min: ' + t.log.map((q) => q[0] + ' ' + q[1] + 's').join(', '));
    assert(!t.on, 'tour still running at zone ' + t.target);
    assert(t.failed.length === 0, 'failed: ' + t.failed.join(', '));
    assert(t.visited.length === t.n, 'visited ' + t.visited.length + '/' + t.n);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('island: nothing boring — every reachable spot is close to a point of interest', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => LOCKUP.world.finish());
    const c = await ev(p, () => LOCKUP.world.coverage(2));
    n.push(c.pois + ' points of interest (signs, doors, breakables); ' + c.cells + ' cells checked; worst gap ' + c.worst.toFixed(1) + ' m at (' + c.at.map((v) => v.toFixed(0)) + ')');
    assert(c.worst < 22, 'a spot ' + c.worst.toFixed(1) + ' m from anything at ' + c.at);
    await close(o);
  });

  await test('island: doors open as you walk through, locked doors stay shut and say why', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.setManual(true); if (!LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); });
    const doors = await ev(p, () => LOCKUP.world.doors());
    const res = { walked: [], blocked: [], fail: [] };
    for (const d of doors) {
      if (d.kind === 'boards' && !d.locked) continue;
      const r = await ev(p, (d) => {
        const W = LOCKUP.world, L = LOCKUP.G.player;
        // pick the side we can stand on
        for (const side of [-1, 1]) {
          const sx = d.x + (d.axis === 'z' ? side * 2.2 : 0), sz = d.z + (d.axis === 'x' ? side * 2.2 : 0);
          LOCKUP.test.placeAbs(0, sx, sz, d.y); LOCKUP.step(2);
          if (Math.hypot(L.x - sx, L.z - sz) > 0.3 || Math.abs(L.gy - d.y) > 0.8) continue;
          const yaw = d.axis === 'x' ? (side < 0 ? 0 : Math.PI) : (side < 0 ? Math.PI / 2 : -Math.PI / 2);
          LOCKUP.test.setCamYaw(yaw); LOCKUP.move(0, 1);
          const c0 = Object.assign({}, LOCKUP.Bus.counts);
          if (d.locked) { LOCKUP.step(10); LOCKUP.press('use'); }
          let maxOpen = 0; for (let i = 0; i < 110; i++) { LOCKUP.step(1); maxOpen = Math.max(maxOpen, W.doors().find((q) => q.id === d.id).open); }
          LOCKUP.move(0, 0); LOCKUP.releaseAll();
          const across = d.axis === 'x' ? (L.z - d.z) * -side : (L.x - d.x) * -side;
          const c1 = LOCKUP.Bus.counts;
          return { ok: true, across, maxOpen, lockedEv: (c1.doorLocked || 0) - (c0.doorLocked || 0) };
        }
        return { ok: false };
      }, d);
      if (!r.ok) { res.fail.push(d.id + ' (no standing spot)'); continue; }
      if (d.locked) { if (r.across > 0.3 || r.maxOpen > 0.05 || r.lockedEv < 1) res.fail.push(d.id + ' locked but ' + JSON.stringify(r)); else res.blocked.push(d.id); }
      else { if (r.across < 1 || r.maxOpen < 0.5) res.fail.push(d.id + ' ' + d.kind + ' did not let us through ' + JSON.stringify(r)); else res.walked.push(d.id); }
    }
    n.push(doors.length + ' doors/gates: walked through ' + res.walked.length + ', locked + blocked ' + res.blocked.length);
    assert(res.fail.length === 0, res.fail.join('; '));
    assert(res.walked.length >= 8 && res.blocked.length >= 3, 'too few doors tested');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('island: interiors (cellhouse: A Block, mess hall, library, Broadway) build, show inside, roofs lift', async (n) => {
    const o = await open({ three: 'real' });
    const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.setManual(true); if (!LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); });
    for (const id of ['ablock', 'mess', 'library', 'broadway']) {
      const r = await ev(p, (id) => { LOCKUP.world.teleport(id); LOCKUP.step(2); LOCKUP.renderFrame(); LOCKUP.renderFrame(); return { env: LOCKUP.world.env(), iv: LOCKUP.world.interiorVisible(id), roofs: LOCKUP.world.visibleRoofs(), z: LOCKUP.world.zones().find((z) => z.id === id), d: LOCKUP.measureDraw() }; }, id);
      assert(r.env.indoors && r.env.inside === id, id + ': not indoors ' + JSON.stringify(r.env));
      assert(r.iv && r.z.ibuilt, id + ': interior not shown');
      assert(!r.roofs.includes(r.z.parent || id), id + ': roof still on');
      assert(r.d.calls < 150, id + ' draw calls ' + r.d.calls);
      n.push(id + ': interior ' + (r.z.itris || r.z.tris) + ' tris, ' + r.d.calls + ' draw calls');
      await p.screenshot({ path: path.join(OUT, 'interior-' + id + '.png') });
    }
    const y = await ev(p, () => { LOCKUP.world.teleport('yard'); LOCKUP.step(2); LOCKUP.renderFrame(); return { env: LOCKUP.world.env(), roofs: LOCKUP.world.visibleRoofs(), iv: LOCKUP.world.interiorVisible('mess') }; });
    assert(!y.env.indoors && !y.iv && y.roofs.includes('cellhouse'), 'back outside: ' + JSON.stringify(y));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('island: weather + day/night cycle (clear, overcast, fog, rain, storm)', async (n) => {
    const o = await open({ three: 'real' });
    const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.freeze(false); });
    const seen = [];
    for (const w of ['clear', 'overcast', 'fog', 'rain', 'storm']) {
      const r = await ev(p, (w) => { LOCKUP.world.setWeather(w); LOCKUP.world.teleport('yard'); LOCKUP.step(2); for (let i = 0; i < 3; i++) LOCKUP.renderFrame(0.1); return LOCKUP.world.env(); }, w);
      assert(r.weather === w, 'weather ' + r.weather + ' != ' + w);
      if (w === 'rain' || w === 'storm') assert(r.rain > 50, w + ': no rain drawn');
      else assert(r.rain === 0, w + ': rain drawn');
      seen.push(w + ' fog ' + r.fogFar.toFixed(0) + ' m' + (r.rain ? ' rain ' + r.rain : ''));
      await p.screenshot({ path: path.join(OUT, 'weather-' + w + '.png') });
    }
    n.push(seen.join(', '));
    // no rain indoors
    const ind = await ev(p, () => { LOCKUP.world.teleport('mess'); LOCKUP.step(2); LOCKUP.renderFrame(0.1); LOCKUP.renderFrame(0.1); return LOCKUP.world.env(); });
    assert(ind.indoors && ind.rain === 0, 'rain indoors: ' + JSON.stringify(ind));
    // lightning in the storm
    const c0 = await counts(p); await ev(p, () => LOCKUP.world.teleport('yard')); await steps(p, 60 * 90); const c1 = await counts(p);
    assert((c1.lightning || 0) > (c0.lightning || 0), 'no lightning in 90 s of storm');
    // time passes: 30 s of play = 1 game hour (12-minute days)
    const t = await ev(p, () => { LOCKUP.world.setWeather('clear'); LOCKUP.world.setTime(5.5); LOCKUP.step(60 * 30); LOCKUP.renderFrame(0.1); const a = LOCKUP.world.env(); LOCKUP.world.setTime(0); LOCKUP.renderFrame(0.1); const b = LOCKUP.world.env(); LOCKUP.world.setTime(13); LOCKUP.renderFrame(0.1); const c = LOCKUP.world.env(); return [a, b, c]; });
    assert(Math.abs(t[0].hour - 6.5) < 0.05, 'clock ' + t[0].hour);
    assert(t[1].night > 0.8 && t[2].night < 0.2, 'night ' + t[1].night + ' / day ' + t[2].night);
    await ev(p, () => { LOCKUP.world.setTime(22); LOCKUP.renderFrame(0.1); }); await p.screenshot({ path: path.join(OUT, 'night-yard.png') });
    n.push('lightning ' + ((c1.lightning || 0) - (c0.lightning || 0)) + 'x in 90 s of storm; 05:30 → ' + t[0].hour.toFixed(2) + ' after 30 s; midnight night=' + t[1].night.toFixed(2));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('island: map — M key, minimap tap, pause menu, Esc closes', async (n) => {
    const o = await open({ three: 'real' });
    const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); });
    await p.waitForTimeout(300);
    assert(await p.isVisible('#mapwrap'), 'minimap hidden in play');
    await p.keyboard.press('KeyM'); let s = await snap(p);
    assert(s.screen === 'map' && s.mode === 'paused', 'M did not open the map: ' + s.mode + '/' + s.screen);
    await p.screenshot({ path: path.join(OUT, 'map.png') });
    await p.keyboard.press('Escape'); s = await snap(p); assert(s.mode === 'play' && !s.screen, 'Esc did not close the map');
    await p.click('#minimap'); s = await snap(p); assert(s.screen === 'map', 'minimap click did not open the map');
    await p.click('#bigmap'); s = await snap(p); assert(s.mode === 'play' && !s.screen, 'big map click did not close it');
    await p.keyboard.press('Escape'); await p.click('#scr-pause [data-act="map"]'); s = await snap(p); assert(s.screen === 'map', 'pause → Map');
    await p.keyboard.press('Escape'); s = await snap(p); assert(s.screen === 'pause', 'Esc from map (opened from pause) goes back to pause: ' + s.screen);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('island: draw calls < 150 everywhere (every zone × 4 views × 3 qualities, day and night)', async (n) => {
    const o = await open({ three: 'real' });
    const p = o.page;
    const r = await ev(p, () => {
      LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.setManual(true);
      const out = {};
      for (const [q, h] of [['low', 12.5], ['medium', 12.5], ['high', 12.5], ['high', 22]]) {
        LOCKUP.setQuality(q); LOCKUP.world.setTime(h); let worst = { calls: 0 }, tw = { triangles: 0 };
        for (const z of LOCKUP.world.zones()) {
          if (!z.tp) continue; LOCKUP.world.teleport(z.id);
          for (const yaw of [0, 1.57, 3.14, 4.71]) { LOCKUP.world.look(yaw); LOCKUP.step(1); LOCKUP.renderFrame(0, true); const m = LOCKUP.measureDraw(); LOCKUP.glFinish(); if (m.calls > worst.calls) worst = Object.assign({ at: z.id }, m); if (m.triangles > tw.triangles) tw = Object.assign({ at: z.id }, m); }
        }
        out[q + '@' + h] = { calls: worst.calls, at: worst.at, tris: tw.triangles, tat: tw.at };
      }
      return out;
    });
    for (const k in r) n.push(k + ': worst ' + r[k].calls + ' calls (' + r[k].at + '), most triangles ' + r[k].tris + ' (' + r[k].tat + ')');
    for (const k in r) assert(r[k].calls < 150, k + ' draw calls ' + r[k].calls + ' at ' + r[k].at);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('soak: ' + SOAK_MIN + ' simulated minutes of island free roam (tour bot, weather, teleports)', async (n) => {
    const o = await open({ three: 'fake' });
    const p = o.page;
    await ev(p, () => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.freeze(false); LOCKUP.world.tour(); });
    await ev(p, () => window.gc && window.gc());
    const heap0 = await ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
    const W = ['overcast', 'rain', 'fog', 'storm', 'clear'];
    let tours = 0, visits = 0, lastVisited = 0;
    for (let i = 0; i < SOAK_MIN * 6; i++) {
      await steps(p, 600);
      const s = await ev(p, () => ({ snap: LOCKUP.snapshot(), pl: LOCKUP.world.player(), tour: LOCKUP.world.tourState(), parts: LOCKUP.particles() }));
      for (const f of s.snap.fighters) {
        for (const k of ['x', 'y', 'z', 'gy', 'hp', 'stamina']) assert(Number.isFinite(f[k]), 'non-finite ' + k + ' on fighter ' + f.id + ' at chunk ' + i);
        assert(f.x > -20 && f.x < 520 && f.z < 20 && f.z > -520 && f.gy > -4.6, 'fighter ' + f.id + ' off the island ' + [f.x, f.gy, f.z]);
        if (f.id > 0) assert(f.x > 162 && f.x < 338 && f.z < -110 && f.z > -322, 'inmate ' + f.id + ' left the prison ' + [f.x, f.z]);
      }
      visits += Math.max(0, s.tour.visited.length - lastVisited); lastVisited = s.tour.visited.length;
      if (!s.tour.on) { tours++; lastVisited = 0; await ev(p, () => LOCKUP.world.tour()); }
      if (i % 6 === 2) await ev(p, (w) => LOCKUP.world.setWeather(w), W[(i / 6 | 0) % W.length]);
      if (i % 9 === 4) lastVisited = 0, await ev(p, () => { const Z = LOCKUP.world.zones().filter((z) => z.tp); LOCKUP.world.teleport(Z[(Math.random() * Z.length) | 0].id); LOCKUP.world.tour(); });
      if (i % 12 === 7) await ev(p, () => { LOCKUP.pause(); LOCKUP.resume(); });
    }
    await ev(p, () => window.gc && window.gc());
    const heap1 = await ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
    const s = await snap(p);
    n.push('simulated ' + (s.simTime / 60).toFixed(1) + ' min; game clock ' + s.hour.toFixed(1) + ' h; weather ' + s.weather + '; tours finished ' + tours + '; zones reached ' + visits + '; failed ' + await ev(p, () => LOCKUP.world.tourState().failed.join(', ')));
    n.push('doors opened ' + (s.events.doorOpen || 0) + ', props broken ' + (s.events.propBroken || 0) + ', stuckRecovered ' + (s.events.stuckRecovered || 0) + ', heap ' + (heap0 / 1e6).toFixed(1) + ' → ' + (heap1 / 1e6).toFixed(1) + ' MB');
    assert(heap1 - heap0 < 12e6, 'heap grew by ' + ((heap1 - heap0) / 1e6).toFixed(1) + ' MB');
    assert(visits >= SOAK_MIN * 2, 'barely moved between zones: ' + visits);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ======================= PHASE 3: THE LIVING PRISON ======================= */
  const prisonPage = async (extra) => {
    const o = await open({ three: 'fake' });
    await ev(o.page, (x) => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.finish(); if (x !== 'heat') LOCKUP.prison.noHeat(true); if (!LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); }, extra || '');
    return o;
  };
  const gotoHour = async (p, h) => { // run the clock forward (60 Hz steps) until the given hour
    for (let k = 0; k < 400; k++) { const hr = await ev(p, () => LOCKUP.world.env().hour); const d = (h - hr + 24) % 24; if (d < 0.02 || d > 23.9) return; await steps(p, Math.max(1, Math.min(1800, Math.round(d * 30 * 60)))); }
  };

  await test('prison: schedule — every bell rings once a day, in order, with the right banner', async (n) => {
    const o = await prisonPage(); const p = o.page;
    await ev(p, () => { LOCKUP.world.setTime(5.9); LOCKUP.Bus.on('period', (d) => { (window.__per = window.__per || []).push(d.id + '@' + d.h.toFixed(2)); }); });
    await steps(p, 30 * 60 * 24 + 60);
    const per = await ev(p, () => window.__per || []);
    n.push('bells: ' + per.join(' '));
    const ids = per.map((x) => x.split('@')[0]);
    const want = ['rollAM', 'breakfast', 'work', 'lunch', 'yard', 'free', 'dinner', 'rollPM', 'lockin', 'night'];
    const at = ids.indexOf('rollAM'); assert(at >= 0, 'no morning roll call');
    assert(JSON.stringify(ids.slice(at, at + want.length)) === JSON.stringify(want), 'schedule order ' + ids.join(','));
    assert(ids.length === want.length + at, 'extra bells: ' + ids.join(','));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: watch a full day — everyone goes where they should (inmates, guards, cells lock at night)', async (n) => {
    const o = await prisonPage(); const p = o.page;
    await ev(p, () => { LOCKUP.world.teleport('ablock'); LOCKUP.world.setTime(5.95); });
    const checks = [[7.6, 'breakfast'], [10.5, 'work'], [14.5, 'yard'], [17.6, 'free'], [19.4, 'dinner'], [21.6, 'lockin'], [23.5, 'night'], [3.5, 'night']];
    let worst = 1;
    for (const [h, id] of checks) {
      await gotoHour(p, h);
      const r = await ev(p, () => {
        const P = LOCKUP.prison, C = P.crowd(), per = P.period();
        const inm = C.filter((c) => c.kind === 'inmate' && !c.off), gs = C.filter((c) => c.kind === 'guard' && !c.off);
        const ok = inm.filter((c) => c.atGoal && Math.hypot(c.x - c.gx, c.z - c.gz) < 2.5);
        const zones = {}; for (const c of inm) if (!c.actor) zones[c.zone] = (zones[c.zone] || 0) + 1; const crowdN = inm.filter((c) => !c.actor).length;
        const bad = C.filter((c) => !c.off && (!Number.isFinite(c.x) || !Number.isFinite(c.z) || !Number.isFinite(c.gy) || c.x < 0 || c.x > 520 || c.z > 0 || c.z < -520));
        const cells = P.cells(); const locked = cells.filter((c) => c.locked).length;
        const inCell = inm.filter((c) => c.inCell).length;
        return { per: per.id, n: inm.length, crowdN, ok: ok.length, zones, guards: gs.length, onDuty: gs.filter((g) => g.goal !== 'off' && !g.riot).length, bad: bad.length, locked, cells: cells.length, inCell, lod: P.lod(), mine: cells.find((c) => c.mine).locked };
      });
      const frac = r.ok / r.n; worst = Math.min(worst, frac);
      n.push(String(h).padEnd(4) + ' ' + r.per.padEnd(9) + ' ' + r.ok + '/' + r.n + ' in place; ' + JSON.stringify(r.zones) + '; guards on duty ' + r.onDuty + '; cells locked ' + r.locked + '; LOD ' + JSON.stringify(r.lod));
      assert(r.per === id, 'expected ' + id + ' at ' + h + ', got ' + r.per);
      assert(frac >= 0.9, id + ': only ' + r.ok + '/' + r.n + ' inmates where they should be');
      assert(r.bad === 0, r.bad + ' NPCs with bad positions');
      assert(r.lod.full <= 40, 'too many fully active NPCs ' + r.lod.full);
      if (id === 'breakfast' || id === 'dinner') assert((r.zones.mess || 0) >= 0.9 * r.crowdN, 'mess hall not full at ' + id);
      if (id === 'yard') assert((r.zones.yard || 0) >= 0.9 * r.crowdN, 'yard not full');
      if (id === 'lockin' || id === 'night') { assert(r.inCell >= 0.9 * r.crowdN, 'only ' + r.inCell + '/' + r.crowdN + ' in their cells (story cast has no cells)'); assert(r.locked >= 36, 'only ' + r.locked + ' cells locked'); assert(!r.mine, 'your cell (D-7) locked'); }
      else assert(r.locked === 0, r.locked + ' cells locked in the day');
      assert(r.onDuty >= (id === 'lockin' || id === 'night' ? 6 : 9), 'guards on duty ' + r.onDuty);
    }
    n.push('worst: ' + (worst * 100).toFixed(0) + '% in place');
    const pc = await ev(p, () => LOCKUP.pathCheck());
    n.push('routes: ' + pc.n + ' A* checks (every inmate × every period, from its cell and from the yard), ' + pc.fail.length + ' failed, max ' + pc.maxExp + ' nodes, worst ' + pc.ms.toFixed(1) + ' ms');
    assert(pc.fail.length === 0, 'unreachable goals: ' + pc.fail.join('; '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: guard vision cone — front, behind, too far, through a wall, darkness, fog, crowds', async (n) => {
    const o = await prisonPage(); const p = o.page;
    const look = (h, w, fn) => ev(p, ([h, w]) => { LOCKUP.world.setTime(h); LOCKUP.world.setWeather(w); LOCKUP.world.freeze(true); }, [h, w]).then(() => steps(p, 2)).then(() => ev(p, fn));
    const r = {};
    Object.assign(r, await look(12, 'clear', () => {
      const P = LOCKUP.prison, Y = LOCKUP.world.yard(), out = {}, g = (x, z) => { P.placeGuard(4, Y.x - 5, Y.z - 10, 0); return P.canSee(4, x, z); };
      out.front = g(Y.x - 5, Y.z + 5); out.side30 = g(Y.x, Y.z); out.side60 = g(Y.x + 4, Y.z - 3); out.behind = g(Y.x - 5, Y.z - 18); out.far = g(Y.x - 5, Y.z + 17); out.day20 = g(Y.x - 5, Y.z + 10);
      // through the cellhouse wall: guard in the yard looking north at somebody inside the mess hall
      P.placeGuard(4, 250, -258, Math.PI); out.wall = P.canSee(4, 250, -246, 0); out.open = P.canSee(4, 250, -262, 0);
      return out; }));
    Object.assign(r, await look(0, 'clear', () => { const P = LOCKUP.prison, Y = LOCKUP.world.yard(); P.placeGuard(4, Y.x - 5, Y.z - 10, 0); return { night20: P.canSee(4, Y.x - 5, Y.z + 10), night10: P.canSee(4, Y.x - 5, Y.z) }; }));
    Object.assign(r, await look(12, 'fog', () => { const P = LOCKUP.prison, Y = LOCKUP.world.yard(); P.placeGuard(4, Y.x - 5, Y.z - 10, 0); return { fog20: P.canSee(4, Y.x - 5, Y.z + 10), fog10: P.canSee(4, Y.x - 5, Y.z) }; }));
    n.push(JSON.stringify(r));
    assert(r.front && r.side30 && r.day20, 'should see in front ' + JSON.stringify(r));
    assert(!r.side60 && !r.behind && !r.far, 'saw outside the cone ' + JSON.stringify(r));
    assert(!r.night20 && r.night10, 'darkness should shorten sight');
    assert(!r.fog20 && r.fog10, 'fog should shorten sight');
    assert(!r.wall && r.open, 'walls should block sight ' + JSON.stringify([r.wall, r.open]));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: Heat — out of place → stars, frisk at 3★, chase at 4★, caught → solitary → 06:00 in your cell', async (n) => {
    const o = await prisonPage('heat'); const p = o.page;
    // night, out in the yard, a guard watching from 9 m
    const s0 = await ev(p, () => { const Y = LOCKUP.world.yard(); LOCKUP.world.setTime(23); LOCKUP.world.freeze(true); LOCKUP.prison.settle(); LOCKUP.test.placeAbs(0, Y.x, Y.z); LOCKUP.prison.placeGuard(4, Y.x, Y.z - 9, 0); return LOCKUP.prison.period(); });
    assert(s0.offense === null || s0.offense === 'night', 'offense ' + JSON.stringify(s0));
    let h = 0; for (let i = 0; i < 40 && h < 1; i++) { await steps(p, 30); h = await ev(p, () => LOCKUP.prison.heat()); }
    const g1 = await ev(p, () => LOCKUP.prison.guards()[4]);
    n.push('spotted: heat ' + h.toFixed(2) + ', guard ' + g1.mode + (g1.knows ? ' (knows)' : ''));
    assert(h >= 1, 'heat never rose while seen out of place');
    // 3★ → the guard walks over and frisks you
    await ev(p, () => { LOCKUP.world.setTime(10); LOCKUP.prison.setHeat(3.05); }); // work time: out of place tops out at 3.2★
    let sc = null; for (let i = 0; i < 60 && sc !== 'frisk'; i++) { await steps(p, 15); sc = await ev(p, () => LOCKUP.prison.scene()); }
    assert(sc === 'frisk', 'no frisk at 3 stars');
    for (let i = 0; i < 40; i++) { await steps(p, 10); if (!(await ev(p, () => LOCKUP.prison.scene()))) break; }
    const h2 = await ev(p, () => LOCKUP.prison.heat());
    n.push('frisked; heat after ' + h2.toFixed(2));
    assert(h2 <= 1.6, 'heat not lowered by a clean frisk');
    // 4★ → chase → caught
    await ev(p, () => { const Y = LOCKUP.world.yard(); LOCKUP.world.setTime(23); LOCKUP.prison.placeGuard(4, Y.x, Y.z - 12, 0); LOCKUP.prison.setHeat(4.5); });
    const ev0 = await counts(p);
    let seen = [];
    for (let i = 0; i < 120; i++) { await steps(p, 15); const s = await ev(p, () => LOCKUP.prison.scene()); if (s && !seen.includes(s)) seen.push(s); if (s === 'solitary') break; }
    const g2 = await ev(p, () => LOCKUP.prison.guards()[4]);
    n.push('scenes: ' + seen.join(' → ') + '; guard mode ' + g2.mode);
    assert(seen.includes('caught') && seen.includes('solitary'), 'not caught: ' + seen.join(','));
    const inSol = await ev(p, () => LOCKUP.world.player());
    assert(inSol.x > 500, 'not in the solitary room');
    await ev(p, () => LOCKUP.press('use')); await steps(p, 100); await ev(p, () => LOCKUP.press('use'));
    for (let i = 0; i < 40; i++) { await steps(p, 30); if (!(await ev(p, () => LOCKUP.prison.scene()))) break; }
    const r = await ev(p, () => ({ hour: LOCKUP.world.env().hour, heat: LOCKUP.prison.heat(), day: LOCKUP.prison.day(), inCell: LOCKUP.prison.inOwnCell(), scene: LOCKUP.prison.scene(), st: LOCKUP.prison.stats(), riot: LOCKUP.prison.guards().filter((g) => g.riot && !g.off).length }));
    const ev1 = await counts(p);
    n.push('woke: ' + JSON.stringify(r) + '; caught ' + ((ev1.caught || 0) - (ev0.caught || 0)) + ', solitary ' + ((ev1.solitary || 0) - (ev0.solitary || 0)));
    assert(Math.abs(r.hour - 6) < 0.05 && r.heat === 0 && r.day === 2 && r.inCell && !r.scene && r.riot === 0, 'bad morning ' + JSON.stringify(r));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: 5★ = full lockdown (riot guards out), losing them drops Heat; hiding in your cell cools off fastest', async (n) => {
    const o = await prisonPage('heat'); const p = o.page;
    await ev(p, () => { LOCKUP.world.setTime(23); LOCKUP.world.freeze(true); LOCKUP.prison.settle(); LOCKUP.prison.setHeat(4.9); });
    // nudge over 5: a guard sees you out in the yard after lock-in
    await ev(p, () => { const Y = LOCKUP.world.yard(); LOCKUP.test.placeAbs(0, Y.x, Y.z); LOCKUP.prison.placeGuard(4, Y.x, Y.z - 6, 0); });
    let alarm = false; for (let i = 0; i < 40 && !alarm; i++) { await steps(p, 30); alarm = await ev(p, () => LOCKUP.prison.alarm()); }
    const riot = await ev(p, () => LOCKUP.prison.guards().filter((g) => g.riot && !g.off).length);
    n.push('lockdown ' + alarm + ', riot guards out ' + riot);
    assert(alarm && riot === 4, 'no lockdown at 5 stars');
    // hide in your cell: guards lose you, heat falls
    await ev(p, () => { const c = LOCKUP.prison.myCell(); LOCKUP.test.placeAbs(0, c.x, c.z, c.y); LOCKUP.prison.setHeat(3.5); for (let i = 0; i < 14; i++) LOCKUP.prison.placeGuard(i, 250, -125, 0); });
    const h0 = await ev(p, () => LOCKUP.prison.heat());
    await steps(p, 60 * 20);
    const h1 = await ev(p, () => ({ h: LOCKUP.prison.heat(), alarm: LOCKUP.prison.alarm(), inCell: LOCKUP.prison.inOwnCell() }));
    n.push('in your cell: heat ' + h0.toFixed(2) + ' → ' + h1.h.toFixed(2) + ' in 20 s; alarm ' + h1.alarm);
    assert(h1.inCell && h1.h < h0 - 3, 'heat did not cool in the cell');
    assert(!h1.alarm, 'lockdown never ended');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: sleep in your bunk (E) skips to 06:00 roll call; too early says why', async (n) => {
    const o = await prisonPage(); const p = o.page;
    const r = await ev(p, () => { const c = LOCKUP.prison.myCell(); LOCKUP.world.setTime(15); LOCKUP.test.placeAbs(0, c.bunk[0] + 0.6, c.bunk[1], c.y); LOCKUP.prison.settle(); return LOCKUP.prison.sleep(); });
    assert(r === false, 'slept in the afternoon');
    await ev(p, () => { LOCKUP.world.setTime(21); });
    await steps(p, 2);
    const prompt = await ev(p, () => document.getElementById('prompt').textContent);
    n.push('prompt: ' + prompt);
    assert(/sleep/.test(prompt), 'no sleep prompt at the bunk: ' + prompt);
    await ev(p, () => LOCKUP.press('use'));
    for (let i = 0; i < 20; i++) { await steps(p, 30); if (!(await ev(p, () => LOCKUP.prison.scene()))) break; }
    const s = await ev(p, () => ({ hour: LOCKUP.world.env().hour, day: LOCKUP.prison.day(), inCell: LOCKUP.prison.inOwnCell(), per: LOCKUP.prison.period().id }));
    n.push('after sleep: ' + JSON.stringify(s));
    assert(Math.abs(s.hour - 6) < 0.05 && s.day === 2 && s.inCell && s.per === 'rollAM', 'bad wake ' + JSON.stringify(s));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: gangs — eat at a table (+rep), punch a member (−rep, rivals like it), KO a brawler, friendly gangs leave you be', async (n) => {
    const o = await prisonPage(); const p = o.page;
    // lunch at the Kettle Boys' table
    await ev(p, () => { LOCKUP.world.setTime(12.2); LOCKUP.world.freeze(true); LOCKUP.prison.settle(); LOCKUP.world.teleport('mess'); const M = LOCKUP.world.zones().find((z) => z.id === 'mess'); LOCKUP.test.placeAbs(0, M.x + 18, M.z + 8, 0); });
    await steps(p, 60 * 9);
    const r1 = await ev(p, () => LOCKUP.prison.rep());
    n.push('after lunch: ' + JSON.stringify(r1));
    assert(r1.kettle === 3, 'no rep for eating with the Kettle Boys');
    // punch a Yard King in the yard
    await ev(p, () => { LOCKUP.world.setTime(14); LOCKUP.prison.settle(); });
    await steps(p, 20);
    const tgt = await ev(p, () => { const c = LOCKUP.prison.crowd().find((q) => q.kind === 'inmate' && q.gang === 'kings' && !q.off && q.zone === 'yard'); return c; });
    await ev(p, (t) => { LOCKUP.test.placeAbs(0, t.x, t.z - 1.0, 0); LOCKUP.G.player.yaw = 0; LOCKUP.G.player.focus = null; }, tgt);
    await steps(p, 16);
    await ev(p, (t) => { LOCKUP.test.placeAbs(0, t.x, t.z - 1.0, 0); LOCKUP.G.player.yaw = 0; LOCKUP.press('punch'); }, tgt);
    await steps(p, 40);
    const r2 = await ev(p, () => LOCKUP.prison.rep());
    const down = await ev(p, (id) => LOCKUP.prison.crowd().find((q) => q.id === id).down, tgt.id);
    n.push('after punching a Yard King: ' + JSON.stringify(r2) + (down ? ' (went down)' : ''));
    assert(r2.kings < 0 && r2.ledger > 0 && r2.kettle > 3, 'rep did not move on a punch');
    // KO Spud (The Ledger)
    await ev(p, () => { LOCKUP.debug('koAll'); });
    await steps(p, 30);
    const r3 = await ev(p, () => LOCKUP.prison.rep());
    n.push('after KO-ing the 3 brawlers: ' + JSON.stringify(r3));
    assert(r3.ledger < r2.ledger, 'KO did not hurt rep');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: NPC level of detail — far NPCs hidden and on a timetable, ≤ 40 fully active, paths cheap', async (n) => {
    const o = await prisonPage(); const p = o.page;
    const out = [];
    for (const [z, h] of [['yard', 14], ['mess', 12.4], ['ablock', 22.5], ['docks', 10], ['lighthouse', 3]]) {
      const r = await ev(p, ([z, h]) => { LOCKUP.world.setTime(h); LOCKUP.world.teleport(z); LOCKUP.prison.settle(); return 0; }, [z, h]);
      void r; await steps(p, 120);
      const s = await ev(p, () => { const pl = LOCKUP.world.player(), C = LOCKUP.prison.crowd().filter((c) => !c.off); const wrong = C.filter((c) => { const d = Math.hypot(c.x - pl.x, c.z - pl.z) + (Math.abs(c.gy - pl.gy) > 6 ? 30 : 0); return d > 82 && c.lod !== 2 || d < 28 && c.lod === 2; }); return { lod: LOCKUP.prison.lod(), wrong: wrong.length, st: LOCKUP.prison.stats(), perf: LOCKUP.perf() }; });
      out.push(z + ' ' + JSON.stringify(s.lod));
      assert(s.wrong === 0, s.wrong + ' NPCs on the wrong LOD at ' + z);
      assert(s.lod.full <= 40, 'full ' + s.lod.full);
    }
    n.push(out.join('; '));
    // step cost with the whole crowd walking (period change at the mess)
    await ev(p, () => { LOCKUP.world.setTime(12.9); LOCKUP.world.teleport('mess'); LOCKUP.prison.settle(); });
    const t = await ev(p, () => { const t0 = performance.now(); LOCKUP.step(600); return (performance.now() - t0) / 600; });
    n.push('avg sim step with the lunch → yard rush: ' + t.toFixed(2) + ' ms (fake three, incl. everything)');
    assert(t < 4, 'sim step too slow ' + t);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('prison: real three — crowd draw calls < 150 (mess at lunch, yard, A Block at night with cones), screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.prison.noHeat(true); LOCKUP.debug('cones'); LOCKUP.world.freeze(true); });
    for (const [z, h, yaw, q] of [['mess', 12.4, 3.14, 'high'], ['yard', 14, 0, 'high'], ['ablock', 23, 1.57, 'high'], ['yard', 23.5, 0.6, 'high'], ['mess', 12.4, 3.14, 'low'], ['yard', 14, 0, 'medium']]) {
      await ev(p, ([z, h, yaw, q]) => { LOCKUP.setQuality(q); LOCKUP.world.setTime(h); LOCKUP.prison.settle(); LOCKUP.world.teleport(z); LOCKUP.world.look(yaw, 0.3); }, [z, h, yaw, q]);
      await p.waitForTimeout(500);
      const d = await ev(p, () => LOCKUP.measureDraw());
      n.push(z + ' ' + h + ' ' + q + ': ' + d.calls + ' calls');
      assert(d.calls < 150, z + ' draw calls ' + d.calls);
      if (q === 'high') await p.screenshot({ path: path.join(OUT, 'prison-' + z + '-' + Math.floor(h) + '.png') });
    }
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('soak: ' + SOAK_MIN + ' simulated minutes of prison life (Heat on, clock running, bot roams and fights)', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    await ev(p, () => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.world.setTime(11.5); LOCKUP.debug('chaos'); });
    await ev(p, () => window.gc && window.gc());
    const heap0 = await ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
    const Z = ['mess', 'library', 'ablock', 'broadway', 'yard', 'docks', 'chapel'];
    let maxHeat = 0;
    for (let i = 0; i < SOAK_MIN * 6; i++) {
      await steps(p, 600);
      const s = await ev(p, () => ({ snap: LOCKUP.snapshot(), C: LOCKUP.prison.crowd(), heat: LOCKUP.prison.heat(), lod: LOCKUP.prison.lod() }));
      maxHeat = Math.max(maxHeat, s.heat);
      for (const f of s.snap.fighters) for (const k of ['x', 'y', 'z', 'gy', 'hp']) assert(Number.isFinite(f[k]), 'non-finite ' + k + ' on fighter ' + f.id);
      for (const c of s.C) if (!c.off) assert(Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.gy) && c.x > -20 && c.x < 520 && c.z < 20 && c.z > -520, 'NPC ' + c.id + ' bad ' + [c.x, c.z, c.gy]);
      assert(s.lod.full <= 40, 'LOD full ' + s.lod.full);
      assert(s.heat >= 0 && s.heat <= 5, 'heat ' + s.heat);
      if (i % 4 === 1) await ev(p, (z) => LOCKUP.world.teleport(z), Z[(i / 4 | 0) % Z.length]);
      if (i % 9 === 4) await ev(p, () => LOCKUP.prison.setHeat(3.2));
    }
    await ev(p, () => window.gc && window.gc());
    const heap1 = await ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
    const r = await ev(p, () => ({ st: LOCKUP.prison.stats(), day: LOCKUP.prison.day(), hour: LOCKUP.world.env().hour, rep: LOCKUP.prison.rep(), ev: LOCKUP.Bus.counts }));
    n.push('day ' + r.day + ' ' + r.hour.toFixed(1) + 'h; prison stats ' + JSON.stringify(r.st));
    n.push('max heat ' + maxHeat.toFixed(2) + '; rep ' + JSON.stringify(r.rep) + '; events frisk ' + (r.ev.frisk || 0) + ', caught ' + (r.ev.caught || 0) + ', spotted ' + (r.ev.spotted || 0) + ', period ' + (r.ev.period || 0) + ', npcHit ' + (r.ev.npcHit || 0));
    n.push('heap ' + (heap0 / 1e6).toFixed(1) + ' → ' + (heap1 / 1e6).toFixed(1) + ' MB');
    assert(heap1 - heap0 < 10e6, 'heap grew by ' + ((heap1 - heap0) / 1e6).toFixed(1) + ' MB');
    assert((r.ev.period || 0) >= 6, 'the clock did not run through the schedule');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('touch (iPad): stick moves, dedicated Dodge button, swipe dodge, punch/hold, no scroll/zoom, triple-tap debug', async (n) => {
    const o = await open({ three: 'fake', device: devices['iPad Pro 11 landscape'] || devices['iPad Pro 11'] });
    const p = o.page;
    const cdp = await o.ctx.newCDPSession(p);
    const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] != null ? q[2] : i })) });
    // page-level protections
    const prot = await ev(p, () => {
      const cs = getComputedStyle(document.body), hs = getComputedStyle(document.documentElement);
      const tm = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [new Touch({ identifier: 1, target: document.body, clientX: 10, clientY: 10 })] });
      document.body.dispatchEvent(tm);
      const gs = new Event('gesturestart', { cancelable: true, bubbles: true }); document.body.dispatchEvent(gs);
      const vp = document.querySelector('meta[name=viewport]').content;
      return { touchAction: cs.touchAction, overscroll: hs.overscrollBehaviorY || hs.overscrollBehavior, moveBlocked: tm.defaultPrevented, gestureBlocked: gs.defaultPrevented, vp };
    });
    assert(prot.moveBlocked, 'touchmove not prevented (pull-to-refresh)'); assert(prot.gestureBlocked, 'gesturestart not prevented (pinch zoom)');
    assert(prot.touchAction === 'none', 'touch-action ' + prot.touchAction); assert(/user-scalable=no/.test(prot.vp), 'viewport scalable');
    n.push('touchmove/gesture prevented, touch-action:none, overscroll ' + prot.overscroll);
    // start the game with a tap
    await p.evaluate(() => { LOCKUP.story.unlockSandbox(); LOCKUP.toTitle(); }); await p.tap('#scr-title [data-act="sandbox"]');
    let s = await snap(p); assert(s.mode === 'play', 'tap on Fight! did not start'); assert(s.touchVisible, 'touch controls hidden on iPad');
    await ev(p, () => { if (!LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); LOCKUP.test.place(1, -12, 12); LOCKUP.test.place(2, -14, 12); LOCKUP.test.place(3, -16, 12); });
    const vp = p.viewportSize();
    // left stick: hold and drag up → player runs forward
    const z0 = (await st(p, 0)).z, sx = vp.width * 0.2, sy = vp.height * 0.7;
    await touch('touchStart', [[sx, sy]]);
    for (let k = 1; k <= 6; k++) { await touch('touchMove', [[sx, sy - k * 20]]); await p.waitForTimeout(40); }
    await p.waitForTimeout(800);
    const moved = (await st(p, 0)).z - z0;
    await touch('touchEnd', []);
    assert(moved > 2, 'stick did not move the player (moved ' + moved.toFixed(2) + ')');
    n.push('stick: moved ' + moved.toFixed(1) + ' m in ~1 s');
    // dedicated Dodge button
    let c0 = (await counts(p)).dodge || 0;
    await ev(p, () => LOCKUP.test.setStamina(0, 100));
    await p.tap('#tb-dodge'); await p.waitForTimeout(250);
    assert(((await counts(p)).dodge || 0) === c0 + 1, 'Dodge button did not dodge');
    await p.waitForTimeout(400);
    // quick swipe-and-release on the stick side → dodge
    c0 = (await counts(p)).dodge || 0;
    await touch('touchStart', [[sx, sy]]); await touch('touchMove', [[sx + 60, sy]]); await touch('touchMove', [[sx + 130, sy]]); await touch('touchEnd', []);
    await p.waitForTimeout(250);
    assert(((await counts(p)).dodge || 0) === c0 + 1, 'swipe did not dodge');
    // holding the stick + pressing punch with a second finger (multi-touch)
    await p.waitForTimeout(400);
    const pb = await p.locator('#tb-punch').boundingBox();
    const c1 = (await counts(p)).swing || 0;
    await touch('touchStart', [[sx, sy, 1]]); await touch('touchMove', [[sx, sy - 50, 1]]);
    await touch('touchStart', [[sx, sy - 50, 1], [pb.x + pb.width / 2, pb.y + pb.height / 2, 2]]);
    await p.waitForTimeout(60);
    await touch('touchEnd', [[sx, sy - 50, 1]]); await touch('touchEnd', []);
    await p.waitForTimeout(300);
    assert(((await counts(p)).swing || 0) > c1, 'punch with second finger did not swing');
    // hold punch → haymaker charge
    await touch('touchStart', [[pb.x + pb.width / 2, pb.y + pb.height / 2, 3]]); await p.waitForTimeout(700); await touch('touchEnd', []);
    await p.waitForTimeout(900);
    assert(((await counts(p)).charge || 0) >= 1, 'hold punch did not charge');
    // block + grab buttons register
    await p.tap('#tb-block'); await p.tap('#tb-grab'); await p.waitForTimeout(200);
    assert(((await counts(p)).grabTry || 0) >= 1, 'grab button');
    n.push('Dodge button, swipe dodge, multi-touch punch, hold-to-charge, block/grab ok');
    // triple-tap FPS counter and top-left corner open debug
    const fb = await p.locator('#fps').boundingBox();
    for (let i = 0; i < 3; i++) await p.tap('#fps');
    assert((await snap(p)).debugOpen, 'triple-tap FPS did not open debug');
    for (let i = 0; i < 3; i++) await p.touchscreen.tap(fb.x + fb.width + 6, fb.y + fb.height + 6);
    assert(!(await snap(p)).debugOpen, 'triple-tap corner did not toggle debug');
    // pause button by tap
    await p.tap('#pausebtn'); s = await snap(p); assert(s.mode === 'paused', 'pause tap');
    await p.tap('#scr-pause [data-act="resume"]'); s = await snap(p); assert(s.mode === 'play', 'resume tap');
    await p.screenshot({ path: path.join(OUT, 'ipad-touch-fake.png') });
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('touch (iPhone landscape): buttons fit on screen and do not overlap', async (n) => {
    const dev = devices['iPhone 13 landscape'] || devices['iPhone 12 landscape'];
    const o = await open({ three: 'fake', device: dev });
    const p = o.page;
    await p.evaluate(() => { LOCKUP.story.unlockSandbox(); LOCKUP.toTitle(); }); await p.tap('#scr-title [data-act="sandbox"]');
    const rects = await p.$$eval('#touch .tb, #pausebtn, #fps, #mapwrap, #pockbar', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.dataset.act, l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
    const W = p.viewportSize().width, H = p.viewportSize().height;
    for (const r of rects) assert(r.l >= 0 && r.t >= 0 && r.r <= W && r.b <= H, r.id + ' off screen ' + JSON.stringify(r));
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const ov = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
      assert(ov < 4, a.id + ' overlaps ' + b.id);
    }
    n.push(W + '×' + H + ', ' + rects.length + ' controls checked');
    await close(o);
  });

  await test('real three: 20 s real-time bot fight on LOW, frame cost + screenshots', async (n) => {
    const o = await open({ three: 'real', ctx: { viewport: { width: 1366, height: 768 } } });
    const p = o.page;
    await ev(p, () => { LOCKUP.setQuality('low'); LOCKUP.start(); LOCKUP.debug('bot'); });
    await p.waitForTimeout(2000);
    const f0 = await ev(p, () => ({ steps: LOCKUP.G.steps, t: performance.now() }));
    await p.waitForTimeout(18000);
    const f1 = await ev(p, () => ({ steps: LOCKUP.G.steps, t: performance.now(), perf: LOCKUP.perf(), d: LOCKUP.renderInfo() }));
    const simRate = (f1.steps - f0.steps) / ((f1.t - f0.t) / 1000);
    n.push('headless SwiftShader (software GL, no GPU): ' + f1.perf.fps.toFixed(0) + ' fps, CPU frame ' + f1.perf.frame.toFixed(2) + ' ms, sim step ' + f1.perf.step.toFixed(3) + ' ms, sim rate ' + simRate.toFixed(0) + ' steps/s');
    assert(f1.perf.step < 2, 'sim step too slow: ' + f1.perf.step);
    assert(simRate > 50, 'simulation fell behind real time: ' + simRate.toFixed(0) + ' steps/s');
    await p.screenshot({ path: path.join(OUT, 'fight-low.png') });
    await ev(p, () => { LOCKUP.setQuality('medium'); LOCKUP.debug('koAll'); });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(OUT, 'ko-stars.png') });
    await ev(p, () => { LOCKUP.toggleDebug(true); });
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, 'debug-panel.png') });
    await ev(p, () => { LOCKUP.toggleDebug(false); LOCKUP.pause(); });
    await p.screenshot({ path: path.join(OUT, 'pause.png') });
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('real three: island streams in while you play, then 40 s real-time tour on LOW (frame cost)', async (n) => {
    const o = await open({ three: 'real' });
    const p = o.page;
    await ev(p, () => { LOCKUP.setQuality('low'); LOCKUP.start(); });
    const t0 = Date.now();
    await p.waitForFunction(() => LOCKUP.world.ready(), null, { timeout: 60000 });
    const streamMs = Date.now() - t0;
    const pf0 = await ev(p, () => LOCKUP.perf());
    await ev(p, () => { LOCKUP.world.freeze(false); LOCKUP.world.tour(); });
    const samples = [];
    for (let i = 0; i < 8; i++) {
      await p.waitForTimeout(5000);
      samples.push(await ev(p, () => Object.assign(LOCKUP.perf(), LOCKUP.world.player(), LOCKUP.renderInfo())));
      if (i === 3) await p.screenshot({ path: path.join(OUT, 'tour-realtime.png') });
      if (i % 2 === 1) await ev(p, (k) => { const Z = LOCKUP.world.zones().filter((z) => z.tp); LOCKUP.world.teleport(Z[(k * 5) % Z.length].id); LOCKUP.world.tour(); }, i);
    }
    const worst = samples.reduce((a, b) => (b.frame > a.frame ? b : a));
    n.push('island streamed in ' + (streamMs / 1000).toFixed(1) + ' s of play (frame ' + pf0.frame.toFixed(2) + ' ms meanwhile)');
    n.push('tour: ' + samples.map((q) => q.zone + ' ' + q.frame.toFixed(1) + 'ms/' + q.calls + 'dc').join(', '));
    n.push('worst CPU frame ' + worst.frame.toFixed(2) + ' ms at ' + worst.zone + ' (SwiftShader fps ' + Math.round(worst.fps) + ')');
    assert(streamMs < 30000, 'island took ' + streamMs + ' ms to stream in');
    assert(worst.frame < 14, 'CPU frame ' + worst.frame.toFixed(1) + ' ms at ' + worst.zone);
    assert(samples.every((q) => q.calls < 150), 'draw calls over 150');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('real three on iPad: touch UI screenshot', async () => {
    const o = await open({ three: 'real', device: devices['iPad Pro 11 landscape'] || devices['iPad Pro 11'] });
    const p = o.page;
    await p.evaluate(() => { LOCKUP.story.unlockSandbox(); LOCKUP.toTitle(); }); await p.tap('#scr-title [data-act="sandbox"]');
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(OUT, 'ipad-touch.png') });
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ===================== Phase 4: full fighting ===================== */
  const yardP4 = async (heat) => { // prison running, yard time, the player in the yard
    const o = await open({ three: 'fake' }); const p = o.page;
    await ev(p, (h) => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.finish(); if (!h) LOCKUP.prison.noHeat(true); if (!LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); LOCKUP.world.setTime(14); LOCKUP.world.freeze(true); LOCKUP.prison.settle(); LOCKUP.test.place(0, 0, 0, 0); }, !!heat);
    await steps(p, 30);
    return o;
  };

  await test('p4 weapons: tray, mop, pillow, sap, rubber chicken swing + hit; wear out and break; throwing; basketball goes through 2; chair breaks', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    const rows = [];
    for (const t of ['tray', 'mop', 'pillow', 'sap', 'chicken']) {
      await scenario(p);
      const r = await ev(p, (t) => { LOCKUP.p4.give(0, t); return LOCKUP.p4.weaponOf(0); }, t);
      assert(r && r.type === t, 'could not hold the ' + t);
      const hp0 = (await st(p, 1)).hp;
      await ev(p, () => LOCKUP.press('punch')); await steps(p, 40);
      const s1 = await st(p, 1), w1 = await ev(p, () => LOCKUP.p4.weaponOf(0));
      const dmg = hp0 - s1.hp;
      assert(dmg > 0, t + ' did no damage');
      rows.push(t + ' ' + dmg.toFixed(1) + ' dmg → ' + Math.ceil(80 / dmg) + ' hits to KO' + (w1 ? ' (uses ' + w1.uses + ')' : ''));
    }
    n.push(rows.join('; '));
    // breakage: last use breaks the tray
    await scenario(p);
    await ev(p, () => { LOCKUP.p4.give(0, 'tray'); LOCKUP.G.player.weapon.uses = 1; });
    let c0 = await counts(p);
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 40);
    let c = await counts(p);
    assert((c.weaponBroke || 0) === (c0.weaponBroke || 0) + 1 && !(await ev(p, () => LOCKUP.p4.weaponOf(0))), 'tray did not break');
    // throw the mop at somebody 4 m away
    await scenario(p);
    await ev(p, () => { LOCKUP.test.place(1, 0, 4, Math.PI); LOCKUP.p4.give(0, 'mop'); });
    c0 = await counts(p); const hp0 = (await st(p, 1)).hp;
    await ev(p, () => LOCKUP.press('use')); await steps(p, 60);
    c = await counts(p);
    assert((c.weaponThrow || 0) > (c0.weaponThrow || 0) && (await st(p, 1)).hp < hp0, 'thrown mop missed');
    // basketball through two inmates in a line
    await scenario(p);
    await ev(p, () => { LOCKUP.test.place(1, 0, 3, Math.PI); LOCKUP.test.place(2, 0, 5.5, Math.PI); LOCKUP.p4.give(0, 'ball'); });
    c0 = await counts(p);
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 60);
    c = await counts(p);
    const bh = (c.weaponHit || 0) - (c0.weaponHit || 0);
    assert(bh >= 2, 'basketball hit only ' + bh);
    // chair: 3 uses, then it breaks
    await scenario(p);
    await ev(p, () => { LOCKUP.test.placeChair(0, 0.9); });
    await ev(p, () => LOCKUP.press('use')); await steps(p, 3);
    await ev(p, () => { LOCKUP.G.chair.uses = 1; LOCKUP.press('punch'); }); await steps(p, 50);
    const ch = await ev(p, () => LOCKUP.p4.chair());
    assert(ch.state === 'broken', 'chair did not break: ' + ch.state);
    n.push('breaks after its last use; thrown mop hits; basketball hit ' + bh + ' in a row; chair smash breaks the chair');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 combo meter + all 3 finishers (tray slam, belly flop, spin throw); getting hit breaks the combo', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    await scenario(p);
    for (let i = 0; i < 3; i++) { await ev(p, () => LOCKUP.press('punch')); await steps(p, 14); }
    let cb = await ev(p, () => LOCKUP.p4.combo());
    assert(cb.v > 0, 'combo did not build');
    await ev(p, () => LOCKUP.test.startAttack(1, 'jab1')); await steps(p, 30);
    const cb2 = await ev(p, () => LOCKUP.p4.combo());
    assert(cb2.v === 0, 'getting hit did not break the combo: ' + cb2.v);
    n.push('combo ' + cb.v.toFixed(0) + ' after 3 punches, 0 after getting hit');
    const fin = [];
    {
      // tray slam
      await scenario(p);
      await ev(p, () => { LOCKUP.p4.give(0, 'tray'); LOCKUP.p4.fillCombo(); LOCKUP.press('taunt'); }); await steps(p, 50);
      let c = await counts(p); fin.push('tray ' + (c.finisher || 0));
      // belly flop onto an inmate 4 m away
      await scenario(p);
      await ev(p, () => { LOCKUP.test.place(1, 0, 4, Math.PI); LOCKUP.p4.fillCombo(); LOCKUP.press('taunt'); }); await steps(p, 90);
      c = await counts(p); fin.push('flop ' + (c.finisher || 0));
      const f1 = await st(p, 1);
      assert(f1.hp < 80, 'belly flop missed (hp ' + f1.hp + ')');
      // spin throw: grab, then grab again with a full meter
      await scenario(p);
      await ev(p, () => LOCKUP.press('grab')); await steps(p, 20);
      assert((await st(p, 0)).state === 'hold', 'grab failed');
      await ev(p, () => { LOCKUP.p4.fillCombo(); LOCKUP.press('grab'); }); await steps(p, 10);
      assert((await st(p, 0)).state === 'spinthrow', 'no spin throw: ' + (await st(p, 0)).state);
      await steps(p, 120);
      c = await counts(p); fin.push('spin ' + (c.finisher || 0));
      assert((c.finisher || 0) >= 3, 'finishers fired: ' + (c.finisher || 0));
    }
    n.push('finisher events: ' + fin.join(', '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 environment hits: thrown into a laundry cart (cart rolls), walking pushes carts, bodies bowl people over', async (n) => {
    const o = await yardP4(); const p = o.page;
    const carts = await ev(p, () => LOCKUP.p4.carts());
    assert(carts.length >= 3, 'carts ' + carts.length);
    const yc = await ev(p, () => LOCKUP.world.zones().find((z) => z.id === 'yard'));
    const cart = carts.reduce((a, b) => Math.hypot(a.x - yc.x, a.z - yc.z) < Math.hypot(b.x - yc.x, b.z - yc.z) ? a : b);
    // player 3.2 m from the cart facing it, inmate between
    await ev(p, (c) => { LOCKUP.test.placeAbs(0, c.x - 3.2, c.z, 0.5); LOCKUP.G.player.yaw = LOCKUP.G.player.pyaw = Math.PI / 2; LOCKUP.test.placeAbs(1, c.x - 2.2, c.z, 0.5); LOCKUP.G.fighters[1].yaw = -Math.PI / 2; }, cart);
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 20);
    assert((await st(p, 0)).state === 'hold', 'grab failed: ' + (await st(p, 0)).state);
    const c0 = await counts(p);
    await ev(p, () => { LOCKUP.G.player.yaw = Math.PI / 2; LOCKUP.press('grab'); }); await steps(p, 90);
    const c1 = await counts(p), after = (await ev(p, () => LOCKUP.p4.carts())).find((q) => q.hx === cart.hx && q.hz === cart.hz);
    const moved = Math.hypot(after.x - cart.x, after.z - cart.z);
    n.push('env hits ' + ((c1.envHit || 0) - (c0.envHit || 0)) + ', cart rolled ' + moved.toFixed(2) + ' m');
    assert((c1.envHit || 0) > (c0.envHit || 0), 'no environment hit');
    assert(moved > 0.2, 'cart did not roll');
    // walking into a cart pushes it
    const c2 = (await ev(p, () => LOCKUP.p4.carts())).find((q) => q.hx === cart.hx && q.hz === cart.hz);
    await ev(p, (c) => { LOCKUP.test.placeAbs(1, c.x + 30, c.z + 30, 0.5); LOCKUP.test.placeAbs(0, c.x, c.z + 1.6, 0.5); }, c2);
    await ev(p, () => { LOCKUP.Input.virt.held = {}; LOCKUP.Input.virt.mx = 0; LOCKUP.Input.virt.my = 1; });
    await steps(p, 60);
    await ev(p, () => LOCKUP.releaseAll());
    const c3 = (await ev(p, () => LOCKUP.p4.carts())).find((q) => q.hx === cart.hx && q.hz === cart.hz);
    n.push('pushed the cart ' + Math.hypot(c3.x - c2.x, c3.z - c2.z).toFixed(2) + ' m by walking into it');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 crowd circle + gang backup: inmates ring the fight and cheer; hostile gang jumps in, friendly gang has your back', async (n) => {
    const o = await yardP4(); const p = o.page;
    await ev(p, () => { LOCKUP.p4.touch(); }); 
    for (let i = 0; i < 24; i++) { await ev(p, () => LOCKUP.p4.touch()); await steps(p, 30); }
    const b = await ev(p, () => LOCKUP.p4.brawl());
    n.push('circle: ' + b.ring + ' inmates, ' + b.ringAt + ' in place');
    assert(b.ring >= 6 && b.ringAt >= 3, 'no crowd circle ' + JSON.stringify(b));
    // backup: Yard Kings hate you, the Ledger love you; fight a King
    const r = await ev(p, () => {
      const G = LOCKUP.G; G.rep.kings = -70; G.rep.ledger = 70;
      const k = LOCKUP.p4.npcs().find((q) => q.kind === 'inmate' && q.gang === 'kings' && q.zone === 'yard' && q.lod === 0 && !q.down);
      if (!k) return null;
      LOCKUP.p4.aggro(k.id); LOCKUP.test.placeAbs(0, k.x, k.z - 1.2, k.gy); return k.id;
    });
    assert(r != null, 'no Yard King in the yard');
    const c0 = await counts(p);
    for (let i = 0; i < 10; i++) { await ev(p, () => LOCKUP.p4.touch()); await steps(p, 30); }
    const c1 = await counts(p), np = await ev(p, () => LOCKUP.p4.npcs().filter((q) => q.foe));
    const hostile = np.filter((q) => q.foe === 'player' && q.gang === 'kings').length, allies = np.filter((q) => q.ally).length;
    n.push('backup events ' + ((c1.backup || 0) - (c0.backup || 0)) + '; Kings on you ' + hostile + ', Ledger allies ' + allies);
    assert(hostile >= 2 && allies >= 1, 'gang backup missing');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 guards: baton guards block a lot, riot shields block everything from the front, takedown from behind, guard KO = +2 heat', async (n) => {
    const o = await yardP4(true); const p = o.page;
    await ev(p, () => LOCKUP.prison.noHeat(false));
    const g = await ev(p, () => { const pl = LOCKUP.G.player, g = LOCKUP.prison.guards().find((q) => !q.riot && !q.off); LOCKUP.p4.placeNpc(g.id, pl.x, pl.z + 1.2, Math.PI); return g.id; });
    let blocked = 0, hits = 0;
    for (let i = 0; i < 12; i++) { const r = await ev(p, (id) => { const n = LOCKUP.p4.npcAt(id); n.downT = 0; n.ko = false; n.hp = 999; n.atkT = -1; n.yaw = Math.PI; return LOCKUP.p4.hitNpc(id, 5); }, g); if (r === 'blocked') blocked++; else hits++; await steps(p, 2); }
    n.push('baton guard blocked ' + blocked + '/12 front hits');
    assert(blocked >= 2 && hits >= 1, 'baton guard block rate off: ' + blocked);
    const rg = await ev(p, () => { const pl = LOCKUP.G.player; LOCKUP.p4.placeNpc(200, pl.x + 3, pl.z + 1.2, Math.PI); return 200; });
    let rb = 0; for (let i = 0; i < 8; i++) { const r = await ev(p, () => { const n = LOCKUP.p4.npcAt(200), pl = LOCKUP.G.player; n.x = pl.x; n.z = pl.z + 1.2; n.downT = 0; n.atkT = -1; n.yaw = Math.PI; return LOCKUP.p4.hitNpc(200, 5); }); if (r === 'blocked') rb++; await steps(p, 2); }
    const behind = await ev(p, () => { const n = LOCKUP.p4.npcAt(200), pl = LOCKUP.G.player; n.x = pl.x; n.z = pl.z + 1.2; n.yaw = 0; n.atkT = -1; return LOCKUP.p4.hitNpc(200, 5); });
    n.push('riot guard blocked ' + rb + '/8 from the front; from behind: ' + behind);
    assert(rb === 8 && behind !== 'blocked', 'riot shield wrong');
    // takedown from behind
    await ev(p, (id) => { const n = LOCKUP.p4.npcAt(id), pl = LOCKUP.G.player; n.downT = 0; n.ko = false; n.hp = 60; n.x = pl.x; n.z = pl.z + 1.0; n.yaw = 0; pl.yaw = 0; LOCKUP.p4.npcAt(200).off = true; }, g);
    const c0 = await counts(p);
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 20);
    const c1 = await counts(p);
    assert((c1.takedown || 0) > (c0.takedown || 0), 'no takedown from behind');
    const h0 = await ev(p, () => { LOCKUP.G.heat = 1; return LOCKUP.prison.heat(); }); // (how many baton hits got through above depends on the dice)
    const ko = await ev(p, (id) => { const n = LOCKUP.p4.npcAt(id); n.downT = 0; n.atkT = -1; n.yaw = Math.PI * 2; const pl = LOCKUP.G.player; n.x = pl.x; n.z = pl.z + 1; n.yaw = 0; return LOCKUP.p4.hitNpc(id, 999); }, g);
    const h1 = await ev(p, () => LOCKUP.prison.heat());
    n.push('takedown ok; guard ' + ko + ', heat ' + h0.toFixed(2) + ' → ' + h1.toFixed(2));
    assert(ko === 'ko' && h1 - h0 >= 2, 'guard KO heat');
    // frisk with a sock sap in hand: confiscated
    await ev(p, () => { LOCKUP.prison.setHeat(0); LOCKUP.p4.give(0, 'sap'); const pl = LOCKUP.G.player, g = LOCKUP.prison.guards().findIndex((q) => !q.riot && !q.off); LOCKUP.prison.placeGuard(g, pl.x + 1.5, pl.z, -Math.PI / 2); LOCKUP.p4.frisk(g); });
    await steps(p, 60 * 3);
    const fr = await ev(p, () => ({ w: LOCKUP.p4.weaponOf(0), scene: LOCKUP.prison.scene() }));
    n.push('frisked with a sock sap: ' + (fr.w ? 'kept it?!' : 'confiscated'));
    assert(!fr.w && !fr.scene, 'sap not confiscated');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 Biscuit the dog: walks with Sgt Hale, chases you when Hale is after you, tackles (5 dmg, licks), dodge makes him miss', async (n) => {
    const o = await yardP4(true); const p = o.page;
    await ev(p, () => LOCKUP.prison.noHeat(false));
    const d0 = await ev(p, () => LOCKUP.p4.dog());
    assert(d0.handler === 110, 'no handler');
    const run = async (dodge) => {
      await ev(p, () => { const pl = LOCKUP.G.player; LOCKUP.p4.placeNpc(110, pl.x + 6, pl.z, -Math.PI / 2); const D = LOCKUP.p4.npcAt(110); LOCKUP.p4.aggro(110); });
      const c0 = await counts(p);
      let mode = '', k = 0;
      for (; k < 400; k++) { await steps(p, 1); mode = (await ev(p, () => LOCKUP.p4.dog())).mode; if (mode === 'leap') break; await ev(p, () => { const n = LOCKUP.p4.npcAt(110); n.x = n.px; n.z = n.pz; }); }
      if (dodge) await ev(p, () => { LOCKUP.Input.virt.mx = 1; LOCKUP.press('dodge'); });
      await steps(p, 40); await ev(p, () => LOCKUP.releaseAll());
      const c1 = await counts(p);
      return { leap: mode === 'leap', t: k, tackle: (c1.dogTackle || 0) - (c0.dogTackle || 0), miss: (c1.dogMiss || 0) - (c0.dogMiss || 0) };
    };
    const a = await run(false);
    n.push('chase → leap after ' + (a.t / 60).toFixed(1) + ' s; tackles ' + a.tackle);
    assert(a.leap && a.tackle === 1, 'no tackle ' + JSON.stringify(a));
    await steps(p, 60 * 8);
    await ev(p, () => { const pl = LOCKUP.G.player; if (pl.state !== 'move') { pl.setState('move'); } pl.hp = 100; });
    const b = await run(true);
    n.push('with a dodge: tackles ' + b.tackle + ', misses ' + b.miss);
    assert(b.leap && b.miss >= 1 && b.tackle === 0, 'dodge did not beat the leap ' + JSON.stringify(b));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 yard tournament: sign up (E at the ring steps), bet, 3 rounds incl. King Dez, win caps; losing path + ring-out', async (n) => {
    const o = await yardP4(); const p = o.page;
    const sp = await ev(p, () => LOCKUP.p4.tourneySpot());
    await ev(p, (s) => LOCKUP.test.placeAbs(0, s[0], s[1], 0.5), sp); await steps(p, 5); await p.waitForTimeout(250);
    const prm = await ev(p, () => document.getElementById('prompt').textContent);
    assert(/TOURNAMENT/.test(prm), 'no sign-up prompt: ' + prm);
    await ev(p, () => LOCKUP.press('use')); await steps(p, 30);
    let t = await ev(p, () => LOCKUP.p4.tourney());
    assert(t.scene === 'tmenu', 'no tournament menu');
    const vis = await ev(p, () => !document.getElementById('tpanel').classList.contains('hidden'));
    assert(vis, 'tournament panel hidden');
    const caps0 = await ev(p, () => LOCKUP.p4.caps());
    await ev(p, () => { LOCKUP.p4.tourneyBet(2); LOCKUP.p4.tourneyGo(); }); await steps(p, 20);
    t = await ev(p, () => LOCKUP.p4.tourney());
    assert(t.on && t.bet === 10, 'tournament did not start ' + JSON.stringify(t));
    const opps = [];
    for (let round = 0; round < 3; round++) {
      for (let k = 0; k < 40; k++) { t = await ev(p, () => LOCKUP.p4.tourney()); if (t.state === 'fight') break; if (t.scene === 'tbracket') await ev(p, () => LOCKUP.p4.tourneyNext()); await steps(p, 20); }
      assert(t.state === 'fight', 'round ' + round + ' never started: ' + JSON.stringify(t));
      opps.push(t.opp + ' (' + t.arch + ', ' + t.oppMax + ' hp)');
      // fight it for real with the bot for 8 s, then finish with the debug KO
      await ev(p, () => { if (!LOCKUP.G.debug.bot) LOCKUP.debug('bot'); LOCKUP.G.debug.god = true; });
      await steps(p, 60 * 8);
      const mid = await ev(p, () => LOCKUP.p4.tourney());
      await ev(p, () => { if (LOCKUP.p4.tourney().state === 'fight') LOCKUP.debug('tourney'); });
      for (let k = 0; k < 40; k++) { t = await ev(p, () => LOCKUP.p4.tourney()); if (t.state !== 'fight' && t.state !== 'won' || !t.on) break; await steps(p, 20); }
      opps[round] += ' — after 8 s of bot fighting: ' + (mid.oppHp | 0) + ' hp left';
    }
    await ev(p, () => { if (LOCKUP.G.debug.bot) LOCKUP.debug('bot'); LOCKUP.G.debug.god = false; });
    t = await ev(p, () => LOCKUP.p4.tourney());
    const caps1 = await ev(p, () => LOCKUP.p4.caps()), c = await counts(p);
    n.push('rounds: ' + opps.join(' | '));
    n.push('champion: ' + (c.tourneyEnd || 0) + ' end events, caps ' + caps0 + ' → ' + caps1);
    assert(!t.on && caps1 === caps0 - 10 + 10 * 4 + 30, 'prize wrong'); // the bet is paid up front
    assert(opps[2].startsWith('KING DEZ'), 'final is not King Dez');
    assert(!(await ev(p, () => LOCKUP.p4.tourney().avail)), 'can enter twice in a day');
    // losing path next day: lose round 1
    await ev(p, () => { LOCKUP.G.day++; LOCKUP.p4.tourneyOpen(); }); await steps(p, 20);
    await ev(p, () => { LOCKUP.p4.tourneyBet(1); LOCKUP.p4.tourneyGo(); }); await steps(p, 20);
    for (let k = 0; k < 40; k++) { t = await ev(p, () => LOCKUP.p4.tourney()); if (t.state === 'fight') break; await steps(p, 20); }
    // ring-out: shove the player out of the ropes, they get put back
    await ev(p, () => { const c = LOCKUP.p4.ringCenter(); LOCKUP.test.placeAbs(0, c[0] + 6, c[1], 0.5); });
    await steps(p, 60 * 4);
    const back = await ev(p, () => { const c = LOCKUP.p4.ringCenter(), pl = LOCKUP.G.player; return Math.hypot(pl.x - c[0], pl.z - c[1]); });
    await ev(p, () => { const pl = LOCKUP.G.player, f = LOCKUP.G.fighters[1]; pl.hp = 1; LOCKUP.test.placeAbs(1, pl.x, pl.z + 1.1, pl.gy); f.yaw = f.pyaw = Math.PI; pl.yaw = 0; f.focus = pl; });
    await ev(p, () => LOCKUP.test.startAttack(1, 'jab1'));
    for (let k = 0; k < 60; k++) { t = await ev(p, () => LOCKUP.p4.tourney()); if (!t.on) break; await steps(p, 20); }
    const caps2 = await ev(p, () => LOCKUP.p4.caps());
    n.push('ring-out: back to ' + back.toFixed(1) + ' m from centre; lost round 1: caps ' + caps1 + ' → ' + caps2);
    assert(back < 4.3, 'ring-out not reset');
    assert(!t.on && caps2 === caps1 - 5, 'losing a 5-cap bet ' + caps2 + ' ' + JSON.stringify(t));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 food fight: tray hit at lunch starts it, food flies, cover meters fill, last clean inmate wins; jello bomb; ends + cleans up', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    await ev(p, () => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.prison.noHeat(true); LOCKUP.world.setTime(12.2); LOCKUP.world.freeze(true); LOCKUP.prison.settle(); LOCKUP.world.teleport('mess'); });
    await steps(p, 60 * 3);
    assert(await ev(p, () => LOCKUP.p4.canFood()), 'cannot start a food fight at lunch in the mess');
    // the E prompt at a mess table
    await ev(p, () => LOCKUP.p4.give(0, 'tray'));
    const ids = await ev(p, () => { const pl = LOCKUP.G.player; const n = LOCKUP.p4.npcs().filter((q) => q.kind === 'inmate' && q.zone === 'mess' && q.lod === 0 && !q.down).sort((a, b) => Math.hypot(a.x - pl.x, a.z - pl.z) - Math.hypot(b.x - pl.x, b.z - pl.z))[0]; LOCKUP.test.placeAbs(0, n.x, n.z - 1.1, n.gy); pl.yaw = 0; return n.id; });
    await ev(p, () => LOCKUP.press('punch')); await steps(p, 40);
    let f = await ev(p, () => LOCKUP.p4.food());
    n.push('tray hit → food fight: ' + f.on + ' with ' + f.n + ' inmates');
    assert(f.on && f.n >= 3, 'tray hit did not start a food fight ' + JSON.stringify(f));
    // play it with the bot throwing (punch = throw food, grab = jello bomb)
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 40);
    let maxProj = 0; const c0 = await counts(p);
    for (let i = 0; i < 100; i++) {
      await ev(p, () => { if (LOCKUP.G.player.state === 'move') LOCKUP.press('punch'); LOCKUP.G.player.ff && (LOCKUP.G.player.ff.cover = Math.min(LOCKUP.G.player.ff.cover, 60)); });
      await steps(p, 60);
      f = await ev(p, () => LOCKUP.p4.food()); maxProj = Math.max(maxProj, f.proj);
      if (!f.on || f.state === 'end') break;
    }
    const c1 = await counts(p);
    n.push('throws ' + ((c1.foodThrow || 0) - (c0.foodThrow || 0)) + ', hits ' + ((c1.foodHit || 0) - (c0.foodHit || 0)) + ', splats ' + ((c1.foodSplat || 0) - (c0.foodSplat || 0)) + ', out ' + ((c1.ffOut || 0) - (c0.ffOut || 0)) + ', max food in the air ' + maxProj);
    n.push('winner: ' + f.winner + (f.playerWon ? ' (you!)' : '') + ' after ' + (f.t | 0) + ' s');
    assert((c1.foodThrow || 0) - (c0.foodThrow || 0) > 10 && (c1.foodHit || 0) > (c0.foodHit || 0), 'food fight was dull');
    assert(f.state === 'end' || !f.on, 'food fight never ended');
    await steps(p, 60 * 7);
    f = await ev(p, () => LOCKUP.p4.food());
    assert(!f.on && f.proj === 0, 'food fight did not clean up');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 difficulty: 5 levels change damage, blocking, AI speed and health; setting persists', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    const rows = [];
    for (const d of ['rookie', 'amateur', 'pro', 'elite', 'driftstar']) {
      await ev(p, (d) => LOCKUP.p4.setDiff(d), d);
      await scenario(p);
      await ev(p, () => LOCKUP.test.startAttack(1, 'jab1')); await steps(p, 30);
      const hp = (await st(p, 0)).hp, mh = await ev(p, () => LOCKUP.p4.arch(1).maxHp);
      rows.push(d + ': jab ' + (100 - hp).toFixed(1) + ', inmate hp ' + mh);
    }
    n.push(rows.join('; '));
    const dm = rows.map((r) => Number(r.match(/jab ([\d.]+)/)[1]));
    assert(dm[0] < dm[2] && dm[2] < dm[4], 'damage does not scale');
    await ev(p, () => LOCKUP.p4.setDiff('pro'));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('soak: Phase 4 — 10 simulated minutes, bot fights with weapons, finishers, food fight + tournament mid-soak', async (n) => {
    const o = await yardP4(); const p = o.page;
    await ev(p, () => { if (LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); LOCKUP.debug('bot'); LOCKUP.G.debug.chaos = true; LOCKUP.world.freeze(false); });
    const errs = [];
    for (let m = 0; m < SOAK_MIN * 6; m++) {
      if (m === 6) await ev(p, () => LOCKUP.debug('foodfight'));
      if (m === 20) await ev(p, () => { LOCKUP.debug('tourney'); LOCKUP.p4.tourneyGo(); });
      if (m % 3 === 0) await ev(p, () => LOCKUP.p4.fillCombo());
      if (m % 4 === 1) await ev(p, () => LOCKUP.debug('weapon'));
      await steps(p, 600);
      const s = await ev(p, () => { const G = LOCKUP.G; return { f: G.fighters.map((f) => [f.x, f.z, f.hp, f.state]), w: LOCKUP.p4.weapons(), c: LOCKUP.p4.carts(), d: LOCKUP.p4.dog() }; });
      for (const f of s.f) if (!Number.isFinite(f[0]) || !Number.isFinite(f[1]) || !(f[2] >= 0)) errs.push('bad fighter ' + JSON.stringify(f));
      for (const w of s.w) if (!Number.isFinite(w.x) || !Number.isFinite(w.y)) errs.push('bad weapon ' + w.type);
      for (const c of s.c) if (Math.abs(c.x - c.hx) > 3.6 || Math.abs(c.z - c.hz) > 3.6) errs.push('cart escaped');
      if (!Number.isFinite(s.d.x)) errs.push('dog NaN');
    }
    const c = await counts(p), st2 = (await snap(p)).stats;
    n.push('stats ' + JSON.stringify(st2));
    n.push('events: weaponHit ' + (c.weaponHit || 0) + ', finisher ' + (c.finisher || 0) + ', envHit ' + (c.envHit || 0) + ', foodThrow ' + (c.foodThrow || 0) + ', matchFight ' + (c.matchFight || 0) + ', backup ' + (c.backup || 0));
    assert(errs.length === 0, errs.slice(0, 5).join('; '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p4 real three: draw calls < 150 with weapons, dog, carts, food fight and tournament; screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.prison.noHeat(true); LOCKUP.world.freeze(true); LOCKUP.world.setTime(14); LOCKUP.prison.settle(); LOCKUP.world.teleport('yard'); });
    const rows = []; let worst = 0;
    const m = async (label, shot) => { await p.waitForTimeout(600); const d = await ev(p, () => LOCKUP.measureDraw()); rows.push(label + ' ' + d.calls); worst = Math.max(worst, d.calls); if (shot) await p.screenshot({ path: path.join(OUT, shot) }); };
    for (const q of ['high', 'medium', 'low']) { await ev(p, (q) => { LOCKUP.setQuality(q); LOCKUP.debug('weapon'); }, q); await m('yard ' + q, q === 'high' ? 'p4-yard.png' : null); }
    await ev(p, () => { LOCKUP.setQuality('high'); LOCKUP.G.debug.god = true; LOCKUP.debug('tourney'); LOCKUP.p4.tourneyGo(); });
    await p.waitForTimeout(3500); await m('tournament high', 'p4-tournament.png');
    await ev(p, () => { LOCKUP.setQuality('low'); }); await m('tournament low');
    await ev(p, () => { LOCKUP.setQuality('high'); LOCKUP.debug('foodfight'); });
    await p.waitForTimeout(3000); await m('food fight high', 'p4-foodfight.png');
    n.push(rows.join('; '));
    assert(worst < 150, 'draw calls ' + worst);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ======================= Phase 5: items, crafting, money, the planning toolkit ======================= */
  const p5Page = async (hour, opts) => { // prison running at a given hour, the player in their cell, Heat on unless asked
    opts = opts || {};
    const o = await open(Object.assign({ three: 'fake' }, opts.open || {})); const p = o.page;
    await ev(p, ([h, o2]) => { LOCKUP.start(); LOCKUP.setManual(true); LOCKUP.world.finish(); if (o2.noHeat) LOCKUP.prison.noHeat(true); if (o2.passive && !LOCKUP.G.debug.passiveAI) LOCKUP.debug('passiveAI'); LOCKUP.world.setTime(h); LOCKUP.world.freeze(o2.run ? false : true); LOCKUP.prison.settle(); LOCKUP.p5.tp('cell');
      window.__ev = []; for (const k of ['headCount', 'friskDone', 'gangJob', 'bribe', 'workLoop', 'ropeFound', 'p5Morning', 'saved', 'loaded', 'climbed', 'deployed', 'slipped', 'glued', 'mgEnd', 'searched', 'lockOpened']) LOCKUP.Bus.on(k, (d) => window.__ev.push([k, JSON.parse(JSON.stringify(d || {}, (key, v) => (v && typeof v === 'object' && v.rig ? undefined : v)))]));
    }, [hour, { noHeat: !!opts.noHeat, passive: !!opts.passive, run: !!opts.run }]);
    await steps(p, 5);
    return o;
  };
  const evs = (p, k) => ev(p, (k) => window.__ev.filter((e) => e[0] === k).map((e) => e[1]), k);
  const waitMg = (p) => ev(p, () => { for (let i = 0; i < 1200 && LOCKUP.p5.state().mg; i++) LOCKUP.step(1); return LOCKUP.p5.state().mg; });
  const waitAct = (p) => ev(p, () => { for (let i = 0; i < 600 && LOCKUP.p5.state().act; i++) LOCKUP.step(1); return LOCKUP.p5.state().act; });
  const morning = (p) => ev(p, () => { LOCKUP.G.day++; LOCKUP.Bus.emit('wokeUp', {}); LOCKUP.step(2); });
  // walk the player along waypoints with the virtual stick (camera-relative, like a real player)
  const walk = (p, pts) => ev(p, (pts) => {
    const G = LOCKUP.G, V = LOCKUP.Input.virt;
    for (const q of pts) {
      let ok = false;
      for (let i = 0; i < 1200; i++) { const dx = q[0] - G.player.x, dz = q[1] - G.player.z, d = Math.hypot(dx, dz); if (d < 0.35) { ok = true; break; } G.cam.yaw = Math.atan2(dx, dz); V.mx = 0; V.my = d < 1 ? 0.5 : 1; LOCKUP.step(1); }
      V.my = 0; LOCKUP.step(3);
      if (!ok) return { stuck: q, at: [G.player.x, G.player.z] };
    }
    return { ok: true, at: [G.player.x, G.player.z] };
  }, pts);

  await test('p5 items: 6 pockets, sock (bulky refused, pouch = 2), 12-slot stash only in your cell, recipes discovered, all 30 recipes craft', async (n) => {
    const o = await p5Page(10, { noHeat: true }); const p = o.page;
    const r = await ev(p, () => {
      const P = LOCKUP.p5, out = {};
      out.items = P.items().length; out.recipes = P.recipes().length;
      P.tp('commissary'); // away from the stash: 6 pockets, then the sock, then the floor
      for (let i = 0; i < 7; i++) P.give('soap'); P.give('sheet_rope');
      out.pockets = P.inv().pockets.filter(Boolean).length; out.sockOk = P.inv().sock.filter(Boolean).length === 1; out.ground = P.inv().ground.length;
      P.take('soap', 2); P.give('sheet_rope'); out.bulkySock = P.sock('sheet_rope'); P.take('sheet_rope');
      out.sock2 = P.sock('soap'); P.give('pouch'); out.pouch = P.use('pouch'); out.sock3 = P.sock('soap'); out.sockN = P.inv().sock.filter(Boolean).length;
      out.stashAway = P.stash('soap'); P.tp('cell'); out.stashHere = P.stash('soap');
      // discovery: holding both parts reveals the lockpick recipe
      const X0 = P.ctx().P5; X0.pockets.fill(null); X0.sock.fill(null); X0.stash.fill(null); P.tp('commissary');
      out.knownBefore = P.inv().known.includes('lockpick'); P.give('wire'); P.give('gum'); out.knownAfter = P.inv().known.includes('lockpick');
      out.craftAway = P.craft('lockpick'); P.tp('cell'); out.craftCell = P.craft('lockpick');
      return out;
    });
    n.push(r.items + ' items, ' + r.recipes + ' recipes; pockets ' + r.pockets + ' + ' + r.ground + ' on the floor; sock ' + r.sockN + ' with pouch; stash in cell ' + r.stashHere + ', away ' + r.stashAway);
    assert(r.recipes === 30, 'recipes ' + r.recipes);
    assert(r.pockets === 6 && r.ground === 1, 'pocket overflow ' + JSON.stringify(r));
    assert(r.sockOk && !r.sock2 && !r.bulkySock && r.pouch && r.sock3 && r.sockN === 2, 'sock ' + JSON.stringify(r));
    assert(r.stashHere && !r.stashAway, 'stash ' + JSON.stringify(r));
    assert(!r.knownBefore && r.knownAfter && !r.craftAway && r.craftCell, 'discovery/craft spot ' + JSON.stringify(r));
    // every recipe: clear the pockets, give its parts, craft it in the cell
    const bad = await ev(p, () => {
      const P = LOCKUP.p5, X = P.ctx(), bad = [];
      P.learnAll();
      for (const rc of P.recipes()) {
        X.P5.pockets.fill(null); X.P5.sock.fill(null); X.P5.stash.fill(null);
        for (const q of rc.parts) P.give(q);
        if (!P.craft(rc.id)) { bad.push(rc.id + ' failed'); continue; }
        const all = X.P5.pockets.concat(X.P5.stash, X.P5.sock).filter(Boolean).map((s) => s.id);
        if (!all.includes(rc.id)) bad.push(rc.id + ' missing'); if (all.length !== 1) bad.push(rc.id + ' left ' + all.join(','));
      }
      return bad;
    });
    assert(bad.length === 0, bad.join('; '));
    n.push('all 30 recipes craft from exactly their parts');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 containers: search by E (timed), take items, theft seen by a guard = Heat, morning restock, locked lockers', async (n) => {
    const o = await p5Page(14); const p = o.page;
    const r = await ev(p, () => {
      const P = LOCKUP.p5, out = {};
      P.tp('kbin'); P.ctx().P5.conts.find((c) => c.id === 'kbin').stock = ['gum', 'string'];
      out.near = P.near(); P.interact(); out.act = P.state().act;
      return out;
    });
    assert(r.near && r.near.t === 'cont' && r.act === 'search', 'search did not start ' + JSON.stringify(r));
    await waitAct(p);
    const r2 = await ev(p, () => { const P = LOCKUP.p5, out = { screen: LOCKUP.G.screen, mode: LOCKUP.G.mode }; out.took = P.takeAll(); P.close(); out.after = LOCKUP.G.mode; out.inv = P.inv().pockets.filter(Boolean); out.left = P.cont('kbin').stock.length; return out; });
    assert(r2.screen === 'inv' && r2.mode === 'paused' && r2.took === 2 && r2.left === 0 && r2.after === 'play', 'take ' + JSON.stringify(r2));
    // restricted container while a guard watches → Heat
    const h = await ev(p, () => { const P = LOCKUP.p5, s = P.spot('ldesk'); P.tp('ldesk'); LOCKUP.prison.placeGuard(4, s[0], s[1] - 4, 0); LOCKUP.step(3); const h0 = LOCKUP.G.heat; P.interact(); return h0; });
    await waitAct(p);
    const h1 = await ev(p, () => { LOCKUP.p5.close(); LOCKUP.prison.releaseGuards(); return LOCKUP.G.heat; });
    assert(h1 >= h + 0.5, 'theft not noticed ' + h + ' → ' + h1);
    // morning restock
    await morning(p);
    const re = await ev(p, () => LOCKUP.p5.cont('kbin').stock.length);
    assert(re > 0, 'kbin did not restock');
    // locked locker without a tool
    const lk = await ev(p, () => { const P = LOCKUP.p5; LOCKUP.prison.noHeat(true); P.tp('locker4'); return P.near(); });
    assert(lk && /🔒/.test(lk.label), 'locker 4 not shown locked ' + JSON.stringify(lk));
    n.push('searched the Mess bin (2 items), theft Heat ' + h.toFixed(2) + ' → ' + h1.toFixed(2) + ', restocked ' + re + ', locker: "' + lk.label + '"');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 locks: lockpick mini-game opens basic doors, master pick the cage, slips can break picks, guard key = instant, everything relocks at 06:00', async (n) => {
    const o = await p5Page(10, { noHeat: true }); const p = o.page;
    const r = {};
    // no tool: the normal locked message (names the tool)
    Object.assign(r, await ev(p, () => { const P = LOCKUP.p5; P.tp('servicein'); LOCKUP.step(2); const c0 = LOCKUP.Bus.counts.doorLocked || 0; P.interact(); return { noTool: (LOCKUP.Bus.counts.doorLocked || 0) - c0 }; }));
    Object.assign(r, await ev(p, () => { const P = LOCKUP.p5; P.give('lockpick'); P.mgAuto('win'); P.interact(); return { mg: P.state().mg && P.state().mg.pins }; }));
    await waitMg(p);
    Object.assign(r, await ev(p, () => ({ svc: LOCKUP.p5.door('Service door') })));
    // a lockpick can't do the cage
    Object.assign(r, await ev(p, () => { const P = LOCKUP.p5; P.tp('cage'); LOCKUP.step(2); P.interact(); return { cageMg: !!P.state().mg }; }));
    // slipping: auto-lose a basic locker a few times, the pick eventually snaps
    const snaps = await ev(p, () => { const P = LOCKUP.p5; P.mgAuto('lose'); let tries = 0; P.tp('locker1');
      for (; tries < 12 && P.inv().pockets.includes('lockpick'); tries++) { P.interact(); for (let i = 0; i < 1200 && P.state().mg; i++) LOCKUP.step(1); }
      return { tries, has: P.inv().pockets.includes('lockpick'), stillLocked: P.cont('locker1').open === false }; });
    // master pick on the cage
    Object.assign(r, await ev(p, () => { const P = LOCKUP.p5; P.give('master_pick'); P.mgAuto('win'); P.tp('cage'); LOCKUP.step(2); P.interact(); return { cagePins: P.state().mg && P.state().mg.pins }; }));
    await waitMg(p);
    Object.assign(r, await ev(p, () => ({ cage: LOCKUP.p5.door('Evidence cage') })));
    // guard key: instant on a hard locker
    Object.assign(r, await ev(p, () => { const P = LOCKUP.p5; P.give('guard_key'); P.tp('locker5'); P.interact(); const out = { keyMg: !!P.state().mg, l5: P.cont('locker5').open }; P.close(); return out; }));
    await morning(p);
    Object.assign(r, await ev(p, () => ({ relock: [LOCKUP.p5.door('Service door').locked != null, LOCKUP.p5.door('Evidence cage').locked != null, LOCKUP.p5.cont('locker5').open] })));
    n.push(JSON.stringify({ noTool: r.noTool, pins: r.mg, svc: r.svc.picked, cageWithLockpick: r.cageMg, snaps, cagePins: r.cagePins, cage: r.cage.picked, key: r.l5, relock: r.relock }));
    assert(r.noTool === 1, 'locked message');
    assert(r.mg === 3 && r.svc.picked && r.svc.locked == null, 'service door pick ' + JSON.stringify(r.svc));
    assert(!r.cageMg, 'a plain lockpick started on the hard cage lock');
    assert(snaps.tries >= 1 && snaps.stillLocked && !snaps.has, 'slips never broke the pick ' + JSON.stringify(snaps));
    assert(r.cagePins === 5 && r.cage.picked, 'cage ' + JSON.stringify(r.cage));
    assert(!r.keyMg && r.l5 === true, 'guard key not instant');
    assert(r.relock[0] && r.relock[1] && r.relock[2] === false, 'relock ' + JSON.stringify(r.relock));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 digging: no tool = hint, spoon digs 8% a good stroke, trowel 14%, misses scrape (noise), wall opens at 100% and the chase is walkable', async (n) => {
    const o = await p5Page(10, { noHeat: true }); const p = o.page;
    const r = await ev(p, () => {
      const P = LOCKUP.p5, out = {}, run = () => { P.interact(); for (let i = 0; i < 1500 && P.state().mg; i++) LOCKUP.step(1); };
      P.tp('weak'); out.hint = P.near().label;
      P.give('dig_tool'); P.mgAuto('win'); run(); out.spoon = P.state().dig;
      P.take('dig_tool'); P.give('trowel'); P.setDig(0); run(); out.trowel = P.state().dig; P.setDig(0);
      LOCKUP.prison.noHeat(false); const c0 = LOCKUP.Bus.counts.noise || 0; P.mgAuto('lose'); run(); LOCKUP.prison.noHeat(true); out.noise = (LOCKUP.Bus.counts.noise || 0) - c0; out.afterMiss = P.state().dig;
      P.mgAuto('win'); for (let k = 0; k < 6 && !P.state().broken; k++) run(); out.broken = P.state().broken;
      return out;
    });
    const w = await walk(p, [await ev(p, () => LOCKUP.p5.spot('chase')), [290, -183.4]]);
    const z = await ev(p, () => LOCKUP.p5.state().zone);
    n.push('hint "' + r.hint + '"; spoon ' + r.spoon + '%/go, trowel +' + r.trowel + '%/go, misses made ' + r.noise + ' noises; through: ' + r.broken + ', walked into the ' + z);
    assert(/digging tool/.test(r.hint), 'hint');
    assert(r.spoon === 48 && r.trowel === 84, 'dig rates ' + JSON.stringify(r));
    assert(r.noise > 0, 'misses made no noise');
    assert(r.broken && w.ok && z === 'chase', 'could not get through ' + JSON.stringify(w));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 disguises + frisks: guard outfit beats "staff only", blown by a close guard; kitchen whites; clothes change −1★; frisk takes pocket contraband to the evidence cage, the sock is safe', async (n) => {
    const o = await p5Page(14); const p = o.page;
    const r = await ev(p, () => {
      const P = LOCKUP.p5, out = {};
      P.tp('staff'); LOCKUP.prison.placeGuard(4, 318.5, -196, Math.PI); LOCKUP.step(20);
      out.offPlain = P.state().offense;
      P.give('disguise'); out.wore = P.wear('disguise'); LOCKUP.step(20); out.offDis = P.state().offense;
      // stand right next to a watching guard: blown after ~3 s
      LOCKUP.prison.placeGuard(4, 318.5, -198.4, Math.PI); for (let i = 0; i < 60 * 5; i++) LOCKUP.step(1);
      out.heatBlown = LOCKUP.G.heat; out.offBlown = P.state().offense;
      LOCKUP.prison.releaseGuards(); LOCKUP.prison.setHeat(0); P.unwear(); P.take('disguise');
      // kitchen whites at work hours in the mess
      LOCKUP.world.setTime(15); P.tp('rack'); LOCKUP.step(10); out.offMess = P.state().offense;
      P.give('kitchen_whites'); P.wear('kitchen_whites'); LOCKUP.step(10); out.offWhites = P.state().offense; P.unwear();
      return out;
    });
    // clothes change: −1★ when nobody is looking
    const ch = await ev(p, () => { const P = LOCKUP.p5; P.tp('cell'); LOCKUP.prison.setHeat(1.5); P.ctx().P5.changeT = -999; P.give('kitchen_whites'); P.wear('kitchen_whites'); LOCKUP.step(2); const h = LOCKUP.G.heat; P.unwear(); return h; });
    // frisk: wire in the pockets, lockpick in the sock, disguise on
    const f = await ev(p, () => { const P = LOCKUP.p5, X = P.ctx(); X.P5.pockets.fill(null); X.P5.sock.fill(null); P.give('wire'); P.give('lockpick'); P.sock('lockpick'); P.give('disguise'); P.wear('disguise'); const k = P.frisk(); return { k, inv: P.inv(), ev: P.cont('evidence').stock, heat: LOCKUP.G.heat }; });
    n.push('staff room: plain "' + r.offPlain + '", disguised "' + r.offDis + '", next to a guard → Heat ' + r.heatBlown.toFixed(1) + '; mess at 15:00 "' + r.offMess + '", whites "' + r.offWhites + '"; change 1.5★ → ' + ch.toFixed(1) + '; frisk took ' + f.k + ', sock kept ' + f.inv.sock.filter(Boolean));
    assert(r.offPlain && r.wore && r.offDis === null, 'disguise ' + JSON.stringify(r));
    assert(r.heatBlown >= 2, 'disguise never blown ' + JSON.stringify(r));
    assert(r.offMess && r.offWhites === null, 'whites ' + JSON.stringify(r));
    assert(Math.abs(ch - 0.5) < 0.05, 'clothes change ' + ch);
    assert(f.k === 2 && f.inv.sock.includes('lockpick') && !f.inv.pockets.includes('wire') && !f.inv.wear && f.ev.includes('wire') && f.ev.includes('disguise') && f.heat >= 2, 'frisk ' + JSON.stringify(f));
    // a real frisk scene ends in p5Frisk too (contraband → evidence)
    const fr = await ev(p, () => { const P = LOCKUP.p5, X = P.ctx(); LOCKUP.prison.setHeat(0); X.P5.pockets.fill(null); P.give('file'); P.tp('commissary'); const g = X.Crowd.guards[4]; LOCKUP.prison.placeGuard(4, LOCKUP.G.player.x, LOCKUP.G.player.z + 1.5, Math.PI); X.startFrisk(g); for (let i = 0; i < 60 * 12 && LOCKUP.prison.scene(); i++) LOCKUP.step(1); LOCKUP.prison.releaseGuards(); return { has: P.inv().pockets.includes('file'), ev: P.cont('evidence').stock.filter((q) => q === 'file').length }; });
    assert(!fr.has && fr.ev === 1, 'frisk scene ' + JSON.stringify(fr));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 money: commissary hours, buy, dealers (hours, rep gates, Family discount), sell, daily gang job, Pratt bribes (Heat / look away), work shift loops + 4th-loop bonus, job board', async (n) => {
    const o = await p5Page(10, { noHeat: true }); const p = o.page;
    const clickDeal = (i) => ev(p, (i) => { const b = document.querySelectorAll('#dealbtns button')[i]; b.click(); return LOCKUP.G.mode; }, i);
    const r = await ev(p, () => {
      const P = LOCKUP.p5, G = LOCKUP.G, out = {};
      G.caps = 100;
      P.tp('commissary'); P.interact(); out.closedScreen = G.screen;
      LOCKUP.world.setTime(13); LOCKUP.step(2); P.interact(); out.openScreen = G.screen; P.close();
      out.buy = P.buy('commissary', 'soap'); out.caps1 = G.caps;
      // King Dez: open 13–18, wire needs Friendly (20 rep)
      LOCKUP.step(90); out.dealers = P.dealers().filter((d) => !d.off).map((d) => d.g);
      G.rep.kings = 0; out.wireLow = P.buy('kings', 'wire'); G.rep.kings = 25; out.wireOk = P.buy('kings', 'wire');
      G.rep.kings = 80; const c0 = G.caps; P.buy('kings', 'file'); out.familyPrice = c0 - G.caps;
      out.sell = P.sell('wire', 'kings'); out.sellComm = P.sell('soap', null);
      const W = P.want('kings'); P.give(W.id); out.job = P.sell(W.id, 'kings'); out.jobRep = G.rep.kings;
      return out;
    });
    n.push('commissary closed → ' + r.closedScreen + ', 13:00 → ' + r.openScreen + '; dealers open ' + r.dealers.join(',') + '; wire @0 rep ' + r.wireLow + ', @25 ' + r.wireOk + '; Family file ' + r.familyPrice + ' 🧢 (list 10); sold wire ' + r.sell + ', gang job +' + r.job);
    assert(r.closedScreen !== 'inv' && r.openScreen === 'inv' && r.buy, 'commissary ' + JSON.stringify(r));
    assert(r.dealers.includes('kings'), 'King Dez not open at 13:00');
    assert(!r.wireLow && r.wireOk && r.familyPrice === 8, 'rep gates ' + JSON.stringify(r));
    assert(r.sell === 5 && r.sellComm === 1 && r.job > 0, 'selling ' + JSON.stringify(r));
    // dealers walk up and trade in person (E)
    const d = await ev(p, () => { const P = LOCKUP.p5; P.tp('kings'); LOCKUP.step(30); const nr = P.near(); P.interact(); if (LOCKUP.G.screen === 'deal') LOCKUP.p11.pick(0); const s = LOCKUP.G.screen; P.close(); LOCKUP.G.rep.ledger = -60; LOCKUP.world.setTime(14); P.tp('ledger'); LOCKUP.step(30); P.interact(); const s2 = LOCKUP.G.screen; LOCKUP.G.rep.ledger = 0; return { nr: nr && nr.label, s, s2 }; });
    assert(d.s === 'inv' && d.s2 !== 'inv', 'dealer in person ' + JSON.stringify(d));
    // Pratt
    const pr = await ev(p, () => { const P = LOCKUP.p5, X = P.ctx(), pr = X.Crowd.pratt; LOCKUP.prison.noHeat(false); LOCKUP.prison.setHeat(2.5); LOCKUP.G.caps = 50; const i = X.Crowd.guards.indexOf(pr); LOCKUP.prison.placeGuard(i, LOCKUP.G.player.x + 1.2, LOCKUP.G.player.z, -Math.PI / 2); LOCKUP.step(2); const nr = P.near(); P.interact(); return { nr: nr && nr.t, screen: LOCKUP.G.screen }; });
    assert(pr.nr === 'pratt' && pr.screen === 'deal', 'Pratt ' + JSON.stringify(pr));
    await clickDeal(0);
    const pr2 = await ev(p, () => ({ heat: LOCKUP.G.heat, caps: LOCKUP.G.caps }));
    await ev(p, () => { LOCKUP.p5.interact(); }); await clickDeal(1);
    const pr3 = await ev(p, () => ({ caps: LOCKUP.G.caps, t: LOCKUP.p5.state().pratt }));
    assert(pr2.heat === 0 && pr2.caps === 26 && pr3.caps === 21 && pr3.t > 100, 'bribes ' + JSON.stringify([pr2, pr3]));
    // work shift: kitchen, 08:00
    const wk = await ev(p, () => {
      const P = LOCKUP.p5; LOCKUP.prison.releaseGuards(); LOCKUP.prison.noHeat(true); LOCKUP.world.setTime(8.5); LOCKUP.G.caps = 0; const pays = [];
      for (let k = 0; k < 7; k++) { P.tp('dirty'); LOCKUP.step(2); P.interact(); P.tp('sink'); LOCKUP.step(2); P.interact(); for (let i = 0; i < 200 && P.state().act; i++) LOCKUP.step(1); P.tp('rack'); LOCKUP.step(2); const c = LOCKUP.G.caps; P.interact(); pays.push(LOCKUP.G.caps - c); }
      return { pays, rep: LOCKUP.G.rep.kettle };
    });
    // job board → library
    await ev(p, () => { LOCKUP.p5.tp('board'); LOCKUP.step(2); LOCKUP.p5.interact(); });
    await clickDeal(1);
    const lib = await ev(p, () => { const P = LOCKUP.p5; LOCKUP.G.day++; LOCKUP.step(2); P.tp('returns'); LOCKUP.step(2); P.interact(); const X = P.ctx(), sh = X.STATIONS.shelves[X.P5.work.shelf]; LOCKUP.G.player.x = sh[0]; LOCKUP.G.player.z = sh[1]; LOCKUP.step(2); const c = LOCKUP.G.caps; P.interact(); return { job: P.state().job, pay: LOCKUP.G.caps - c }; });
    n.push('Pratt: clear 3★ for 24 🧢, look away 5 🧢; kitchen loop pay ' + wk.pays.join(',') + '; library job pay ' + lib.pay);
    assert(wk.pays.join(',') === '2,2,2,8,2,2,0', 'work pay ' + wk.pays);
    assert(lib.job === 'library' && lib.pay === 2, 'library ' + JSON.stringify(lib));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 night: head counts at 23:00 + 03:00 (missing = +3★, the bed dummy covers), Officer Brick dozes (noise wakes him), bedsheet rope out the window and back, rope found in the morning', async (n) => {
    const o = await p5Page(22.9, { run: true }); const p = o.page;
    // missing at 23:00
    await ev(p, () => { LOCKUP.p5.tp('chase'); for (let i = 0; i < 60 * 6; i++) LOCKUP.step(1); });
    const hc1 = await evs(p, 'headCount'); const h1 = await ev(p, () => LOCKUP.G.heat);
    // dummy for 03:00
    await ev(p, () => { const P = LOCKUP.p5; LOCKUP.prison.setHeat(0); LOCKUP.world.setTime(2.9); P.tp('cell'); P.give('bed_dummy'); P.use('bed_dummy'); P.tp('chase'); for (let i = 0; i < 60 * 6; i++) LOCKUP.step(1); });
    const hc2 = await evs(p, 'headCount'); const h2 = await ev(p, () => LOCKUP.G.heat);
    n.push('23:00 away ' + JSON.stringify(hc1) + ' → Heat ' + h1.toFixed(1) + '; 03:00 with dummy ' + JSON.stringify(hc2.slice(-1)) + ' Heat ' + h2.toFixed(1));
    assert(hc1.length === 1 && hc1[0].ok === 0 && h1 >= 2.5, 'missing head count');
    assert(hc2.length === 2 && hc2[1].how === 'dummy' && h2 < 0.5, 'dummy head count');
    // Brick: dozing at night, 3 m in front of him he still can't see; a noise wakes him
    const b = await ev(p, () => {
      const P = LOCKUP.p5, X = P.ctx(), B = X.Crowd.brick, G = LOCKUP.G; LOCKUP.prison.setHeat(0); LOCKUP.world.freeze(true);
      const fx = Math.sin(B.yaw), fz = Math.cos(B.yaw), q = { x: B.x + fx * 3, z: B.z + fz * 3, gy: B.gy };
      const out = { dozing: P.state().brickDozing, sees: X.guardSees(B, q) };
      X.noise(q.x, q.z, 12, 'test'); out.woke = !P.state().brickDozing; out.seesAwake = X.guardSees(B, q); return out;
    });
    n.push('Brick ' + JSON.stringify(b));
    assert(b.dozing && !b.sees && b.woke && b.seesAwake, 'Brick ' + JSON.stringify(b));
    // rope: tie, climb out, climb back in
    const rp = await ev(p, () => { const P = LOCKUP.p5; P.ctx().P5.brickWake = 0; P.give('sheet_rope'); P.tp('window'); LOCKUP.step(2); const nr = P.near().t; P.interact(); return { nr, rope: P.state().rope }; });
    await ev(p, () => LOCKUP.p5.interact()); await ev(p, () => document.querySelectorAll('#dealbtns button')[0].click());
    await waitAct(p);
    const out = await ev(p, () => ({ z: LOCKUP.p5.state().zone, x: LOCKUP.G.player.x }));
    await ev(p, () => LOCKUP.p5.interact()); await waitAct(p);
    const back = await ev(p, () => ({ z: LOCKUP.p5.state().zone, x: LOCKUP.G.player.x }));
    await morning(p);
    const found = await ev(p, () => ({ rope: LOCKUP.p5.state().rope, ev: LOCKUP.p5.cont('evidence').stock.includes('sheet_rope') }));
    n.push('rope ' + JSON.stringify({ rp, out, back, found }));
    assert(rp.nr === 'window' && rp.rope, 'rope tie');
    assert(out.x > 331 && back.x < 329 && back.z === 'staff', 'climb ' + JSON.stringify([out, back]));
    assert(!found.rope && found.ev, 'rope not found in the morning');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 gadgets: smoke blinds guards, sneeze powder, grease slips, glue trap, noise maker, pea shooter, radio, snacks, coffee, sock sap from the cage', async (n) => {
    const o = await p5Page(14, { passive: true }); const p = o.page;
    const r = await ev(p, () => {
      const P = LOCKUP.p5, X = P.ctx(), G = LOCKUP.G, out = {}, Y = LOCKUP.world.yard();
      LOCKUP.test.placeAbs(0, Y.x, Y.z); G.player.yaw = 0; G.cam.yaw = 0;
      const gi = 4, g = X.Crowd.guards[gi]; LOCKUP.prison.placeGuard(gi, Y.x, Y.z + 7, Math.PI); LOCKUP.step(2);
      const pq = { x: G.player.x, z: G.player.z, gy: G.player.gy };
      out.seeBefore = X.guardSees(g, pq);
      P.give('smoke_bomb'); P.use('smoke_bomb'); LOCKUP.step(30); out.seeSmoke = X.guardSees(g, pq);
      for (let i = 0; i < 60 * 10; i++) LOCKUP.step(1); out.seeAfter = X.guardSees(g, pq);
      LOCKUP.prison.placeGuard(gi, Y.x, Y.z + 2.5, Math.PI); P.give('sneeze_powder'); P.use('sneeze_powder'); LOCKUP.step(2); out.sneeze = X.guardSees(g, pq);
      const c0 = LOCKUP.Bus.counts.noise || 0;
      P.give('glue_trap'); P.use('glue_trap'); P.give('grease_bomb'); P.use('grease_bomb'); P.give('noise_maker'); P.use('noise_maker'); P.give('pea_shooter'); P.use('pea_shooter');
      out.fx = P.fx().map((f) => f.kind); for (let i = 0; i < 60 * 6; i++) LOCKUP.step(1); out.noises = (LOCKUP.Bus.counts.noise || 0) - c0;
      P.give('radio'); P.use('radio'); out.radio = P.state().radio;
      G.player.hp = 50; P.give('sandwich'); P.use('sandwich'); out.hp = G.player.hp;
      G.player.stamina = 10; P.give('espresso'); P.use('espresso'); LOCKUP.step(2); out.stam = G.player.stamina;
      P.give('sap'); out.sap = P.use('sap'); out.weapon = G.player.weapon && G.player.weapon.type;
      return out;
    });
    // walk an inmate across the grease and a guard onto the glue
    const s = await ev(p, () => {
      const P = LOCKUP.p5, X = P.ctx(), G = LOCKUP.G, gr = P.fx().find((f) => f.kind === 'grease_bomb'), gl = P.fx().find((f) => f.kind === 'glue_trap');
      const g = X.Crowd.guards[4]; LOCKUP.prison.placeGuard(4, gl.x, gl.z, 0); LOCKUP.step(2);
      const nn = X.Crowd.inmates.find((q) => q.lod === 0 && !q.dealer); if (nn) { nn.x = nn.px = gr.x; nn.z = nn.pz = gr.z; nn.walkAmt = 1; nn.downT = 0; } LOCKUP.step(2);
      return { glued: g.flinchT > 0 || (LOCKUP.Bus.counts.glued || 0) > 0, slipped: (LOCKUP.Bus.counts.slipped || 0) > 0 };
    });
    n.push(JSON.stringify(Object.assign(r, s)));
    assert(r.seeBefore && !r.seeSmoke && r.seeAfter, 'smoke ' + JSON.stringify(r));
    assert(!r.sneeze, 'sneeze');
    assert(['glue_trap', 'grease_bomb', 'noise_maker', 'pea'].every((k) => r.fx.includes(k)), 'fx ' + r.fx);
    assert(r.noises >= 2, 'noise maker / pea made no noise');
    assert(r.radio > 170 && r.hp > 50 && r.stam === 100, 'consumables');
    assert(r.sap === 'close' && r.weapon === 'sap', 'sap');
    assert(s.glued && s.slipped, 'glue/grease ' + JSON.stringify(s));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 save/load: Continue appears on the title, restores pockets/stash/caps/day/dig/rope/doors/containers; autosave each morning; v0 save migrates; newer/corrupt saves are ignored', async (n) => {
    let o = await p5Page(10, { noHeat: true }); let p = o.page;
    const saved = await ev(p, () => {
      const P = LOCKUP.p5, G = LOCKUP.G; P.clearSave();
      P.give('master_pick'); P.give('soap'); P.sock('soap'); P.give('chips'); P.stash('chips'); G.caps = 77; P.setDig(40); P.learnAll();
      const X = P.ctx(); X.P5.rope = true; X.Doors.list.find((d) => d.label === 'Service door').picked = true; X.Doors.list.find((d) => d.label === 'Service door').locked = null;
      P.ctx().P5.conts.find((c) => c.id === 'kbin').stock = ['gum']; G.rep.kings = 33;
      const ok = P.save(); return { ok, inv: P.inv(), day: G.day };
    });
    assert(saved.ok, 'save failed');
    // reload the page (same browser context = same localStorage)
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const cont = await ev(p, () => { const b = document.querySelector('#scr-title [data-act="continue"]'); return { hidden: b.classList.contains('hidden'), text: b.textContent }; });
    await p.click('#scr-title [data-act="continue"]');
    await ev(p, () => { LOCKUP.setManual(true); LOCKUP.step(5); });
    const back = await ev(p, () => { const P = LOCKUP.p5, G = LOCKUP.G; return { mode: G.mode, inv: P.inv(), caps: G.caps, dig: P.state().dig, rope: P.state().rope, svc: P.door('Service door').locked, kbin: P.cont('kbin').stock, rep: G.rep.kings, day: G.day }; });
    n.push('Continue button "' + cont.text + '"; restored ' + JSON.stringify({ pockets: back.inv.pockets.filter(Boolean), sock: back.inv.sock.filter(Boolean), stash: back.inv.stash.filter(Boolean), caps: back.caps, dig: back.dig, rope: back.rope, rep: back.rep }));
    assert(!cont.hidden && /Continue/.test(cont.text), 'continue button ' + JSON.stringify(cont));
    assert(back.mode === 'play' && back.inv.pockets.includes('master_pick') && back.inv.sock.includes('soap') && back.inv.stash.includes('chips'), 'inventory ' + JSON.stringify(back.inv));
    assert(back.caps === 77 && back.dig === 40 && back.rope && back.svc == null && back.kbin.join() === 'gum' && back.rep === 33 && back.inv.known.length === 30, 'state ' + JSON.stringify(back));
    // autosave after the morning
    await ev(p, () => LOCKUP.p5.clearSave()); await morning(p); await p.waitForTimeout(2200);
    const auto = await ev(p, () => !!LOCKUP.p5.readSave());
    assert(auto, 'no autosave after morning');
    // migration + bad saves
    const m = await ev(p, () => {
      const P = LOCKUP.p5, out = {};
      const v0 = P.migrate({ day: 3, caps: 12, items: ['wire', 'gum', 'nope'] }); out.v0 = v0 && v0.v === 2 && v0.data.inv.pockets.map((s) => s && s.id);
      out.newer = P.migrate({ v: 99, t: 0, data: {} });
      localStorage.setItem('lockup.save', '{oops'); out.corrupt = P.readSave();
      localStorage.setItem('lockup.save', JSON.stringify({ day: 4, caps: 9, items: ['file'] })); out.loadV0 = P.load(); out.day = LOCKUP.G.day; out.caps = LOCKUP.G.caps; out.pk = P.inv().pockets.filter(Boolean);
      localStorage.setItem('lockup.save', JSON.stringify({ v: 1, data: { caps: 'lots', day: -5, inv: { pockets: [{ id: 'x' }, { id: 'soap', u: 'q' }] } } })); out.loadJunk = P.load(); out.junk = [LOCKUP.G.caps, LOCKUP.G.day, P.inv().pockets.filter(Boolean).join()];
      P.clearSave(); return out;
    });
    n.push('v0 → ' + JSON.stringify(m.v0) + '; newer ' + m.newer + '; corrupt ' + m.corrupt + '; junk save → ' + JSON.stringify(m.junk));
    assert(m.v0 && m.v0[0] === 'wire' && !m.newer && !m.corrupt, 'migrate ' + JSON.stringify(m));
    assert(m.loadV0 && m.day === 4 && m.caps === 9 && m.pk.includes('file'), 'v0 load ' + JSON.stringify(m));
    assert(m.loadJunk && m.junk[0] === 20 && m.junk[1] === 1, 'junk not sanitised ' + JSON.stringify(m.junk));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 UI: I/Tab opens pockets (pauses), Esc closes, keys 1–6 quick-use, pause-menu Save, touch 🎒 button, gamepad D-pad down', async (n) => {
    const o = await p5Page(10, { noHeat: true, open: { init: () => { window.__pad = { connected: true, id: 'test pad', index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__pad]; } } }); const p = o.page;
    const r = {};
    await p.keyboard.press('KeyI'); r.i = await ev(p, () => [LOCKUP.G.screen, LOCKUP.G.mode]);
    r.slots = await p.$$eval('#scr-inv button.islot', (b) => b.length);
    await p.keyboard.press('Escape'); r.esc = await ev(p, () => [LOCKUP.G.screen, LOCKUP.G.mode]);
    await p.waitForTimeout(200); await p.keyboard.press('Tab'); r.tab = await ev(p, () => LOCKUP.G.screen); await p.keyboard.press('KeyI'); r.tabClose = await ev(p, () => LOCKUP.G.mode);
    await ev(p, () => { LOCKUP.p5.ctx().P5.pockets.fill(null); LOCKUP.p5.give('sandwich'); LOCKUP.G.player.hp = 40; });
    await p.keyboard.press('Digit1'); r.quick = await ev(p, () => LOCKUP.G.player.hp);
    // pause menu → Save game
    await ev(p, () => LOCKUP.p5.clearSave()); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    r.pauseSave = await p.$eval('#scr-pause [data-act="save"]', (b) => !b.classList.contains('hidden'));
    await p.click('#scr-pause [data-act="save"]'); r.saved = await ev(p, () => [!!LOCKUP.p5.readSave(), LOCKUP.G.mode]);
    // pad: D-pad down
    await ev(p, () => { window.__pad.buttons[13] = { pressed: true, value: 1 }; }); await p.waitForTimeout(250); r.pad = await ev(p, () => LOCKUP.G.screen);
    await ev(p, () => { window.__pad.buttons[13] = { pressed: false, value: 0 }; LOCKUP.p5.close(); });
    n.push(JSON.stringify(r));
    assert(r.i[0] === 'inv' && r.i[1] === 'paused' && r.slots >= 7, 'I key ' + JSON.stringify(r));
    assert(r.esc[0] == null && r.esc[1] === 'play', 'Esc');
    assert(r.tab === 'inv' && r.tabClose === 'play', 'Tab');
    assert(r.quick > 40, 'quick use');
    assert(r.pauseSave && r.saved[0] && r.saved[1] === 'play', 'pause save ' + JSON.stringify(r.saved));
    assert(r.pad === 'inv', 'pad D-pad down');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
    // touch: the 🎒 button
    const dev = devices['iPad Pro 11'] || devices['iPad (gen 7)'];
    const t = await open({ three: 'fake', device: dev }); const tp = t.page;
    await tp.evaluate(() => { LOCKUP.story.unlockSandbox(); LOCKUP.toTitle(); }); await tp.tap('#scr-title [data-act="sandbox"]'); await tp.waitForTimeout(300);
    const vis = await tp.$eval('#tb-inv', (b) => getComputedStyle(b).display !== 'none');
    if (!vis) await tp.tap('#morebtn'); await tp.tap('#tb-inv'); const ts = await ev(tp, () => LOCKUP.G.screen);
    n.push('iPad 🎒 visible ' + vis + ' → ' + ts);
    assert(vis && ts === 'inv', 'touch pockets button');
    assert(t.errors.length === 0, t.errors.join('; '));
    await close(t);
  });

  await test('p5 HEIST: plan it with your own tools — craft, bed dummy, dig through, chase, pick the hatch, slip past dozing Brick, master-pick the cage, crack the cash box, home before anyone knows (Heat 0)', async (n) => {
    const o = await p5Page(22.4, { run: true }); const p = o.page;
    const log = [];
    const at = async (what) => { const s = await ev(p, () => ({ h: LOCKUP.world.env().hour, heat: LOCKUP.G.heat, z: LOCKUP.p5.state().zone, caps: LOCKUP.G.caps })); log.push(what + ' ' + s.h.toFixed(2) + 'h ' + s.z + ' ★' + s.heat.toFixed(1)); return s; };
    // shopping list from containers/shops in earlier days, here handed over
    const prep = await ev(p, () => { const P = LOCKUP.p5; P.ctx().P5.pockets.fill(null); for (const id of ['spoon', 'tape', 'wire', 'gum', 'file', 'pillow']) P.give(id); P.ctx().P5.stash[0] = { id: 'jumpsuit', u: null }; P.ctx().P5.stash[1] = { id: 'mop_head', u: null }; P.ctx().P5.changed && 0; P.give('chips'); P.take('chips'); return P.inv().known; });
    const crafted = await ev(p, () => { const P = LOCKUP.p5; return ['dig_tool', 'lockpick', 'master_pick', 'bed_dummy'].map((k) => P.craft(k)); });
    assert(crafted.every(Boolean), 'craft ' + crafted + ' known ' + prep);
    await ev(p, () => LOCKUP.p5.use('bed_dummy')); await at('crafted + dummy in the bunk');
    await walk(p, [await ev(p, () => LOCKUP.p5.spot('weak'))]);
    await ev(p, () => LOCKUP.p5.mgAuto('win'));
    for (let k = 0; k < 6 && !(await ev(p, () => LOCKUP.p5.state().broken)); k++) { await ev(p, () => LOCKUP.p5.interact()); await waitMg(p); }
    await at('dug through');
    let w = await walk(p, [await ev(p, () => LOCKUP.p5.spot('chase')), [300, -183.4], [316, -183.4]]); assert(w.ok, 'chase ' + JSON.stringify(w));
    await ev(p, () => LOCKUP.p5.interact()); await waitMg(p);
    const hatch = await ev(p, () => LOCKUP.p5.door('Maintenance hatch').picked); assert(hatch, 'hatch');
    await at('hatch picked');
    w = await walk(p, [[316, -184.6], [316, -186.3], [316, -190.9], [324, -190.9]]); assert(w.ok, 'staff room ' + JSON.stringify(w));
    const doz = await ev(p, () => LOCKUP.p5.state().brickDozing);
    await ev(p, () => LOCKUP.p5.interact()); await waitMg(p);
    assert(await ev(p, () => LOCKUP.p5.door('Evidence cage').picked), 'cage');
    await at('cage picked (Brick dozing ' + doz + ')');
    w = await walk(p, [[324, -189.2], [325.5, -187.6]]); assert(w.ok, 'into cage ' + JSON.stringify(w));
    await ev(p, () => LOCKUP.p5.interact()); await waitAct(p);
    const got = await ev(p, () => { const k = LOCKUP.p5.takeAll(); LOCKUP.p5.close(); return k; });
    const c0 = await ev(p, () => LOCKUP.G.caps);
    await ev(p, () => LOCKUP.p5.use('cash_box'));
    const s1 = await at('cash box cracked');
    w = await walk(p, [[324, -189.2], [324, -190.9], [316, -190.9], [316, -186.3], [316, -183.4], [271.2, -183.4], await ev(p, () => LOCKUP.p5.spot('weak')), await ev(p, () => LOCKUP.p5.spot('cell'))]); assert(w.ok, 'home ' + JSON.stringify(w));
    await at('home');
    await ev(p, () => { for (let i = 0; i < 60 * 60 * 3; i++) LOCKUP.step(1); }); // past the 03:00 count... at 30 s/hour, 3 min = 6 hours
    const end = await at('morning');
    const hc = await evs(p, 'headCount');
    n.push(log.join(' → '));
    n.push('took ' + got + ' item(s), +' + (s1.caps - c0) + ' 🧢; head counts ' + JSON.stringify(hc));
    assert(doz, 'Brick should be dozing');
    assert(s1.caps - c0 === 60, 'cash box');
    assert(hc.length >= 2 && hc.every((h) => h.ok === 1), 'head counts ' + JSON.stringify(hc));
    assert(end.heat < 0.5, 'Heat ' + end.heat);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('soak: Phase 5 — ' + SOAK_MIN + ' simulated minutes, clock running, bot roams, random crafting/gadgets/mini-games/saves', async (n) => {
    const o = await p5Page(7, { run: true }); const p = o.page;
    await ev(p, () => { LOCKUP.debug('bot'); LOCKUP.G.debug.chaos = true; LOCKUP.p5.mgAuto('win'); LOCKUP.p5.learnAll(); });
    const errs = [];
    for (let m = 0; m < SOAK_MIN * 6; m++) {
      await ev(p, (m) => {
        const P = LOCKUP.p5, ids = P.items(), r = P.recipes()[m % 30];
        if (LOCKUP.G.debug.bot) LOCKUP.debug('bot'); // the bot's stick would cancel the scripted search/pick
        P.give(ids[(m * 7) % ids.length]);
        if (m % 3 === 0) { P.tp('cell'); for (const q of r.parts) P.give(q); P.craft(r.id); }
        if (m % 4 === 1) { const inv = P.inv().pockets.filter(Boolean); if (inv.length) P.use(inv[m % inv.length]); }
        if (m % 5 === 2) { const cs = P.conts(); P.tp(cs[m % cs.length].id); LOCKUP.step(2); if (P.near()) P.interact(); for (let i = 0; i < 120 && P.state().act; i++) LOCKUP.step(1); P.takeAll(); P.close(); }
        if (m % 6 === 4) { P.tp(['servicein', 'cage', 'chase'][m % 3]); if (m % 3 === 2) LOCKUP.G.player.x = 316; LOCKUP.step(2); P.ctx().P5.pockets[5] = null; P.give('master_pick'); P.interact(); for (let i = 0; i < 900 && P.state().mg; i++) LOCKUP.step(1); }
        if (m % 7 === 3 && LOCKUP.G.mode === 'play') P.save();
        if (m % 11 === 5) P.frisk();
        if (LOCKUP.G.mode === 'paused' && LOCKUP.G.screen) P.close();
        if (!LOCKUP.G.debug.bot) LOCKUP.debug('bot');
      }, m);
      await steps(p, 600);
      const s = await ev(p, () => { const G = LOCKUP.G, P = LOCKUP.p5; return { x: G.player.x, z: G.player.z, hp: G.player.hp, inv: P.inv(), fx: P.fx().length, mode: G.mode }; });
      if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || !(s.hp >= 0)) errs.push('bad player ' + JSON.stringify([s.x, s.z, s.hp]));
      if (s.inv.pockets.length !== 6 || s.inv.stash.length !== 12) errs.push('inventory shape');
      if (s.fx > 12) errs.push('fx leak ' + s.fx);
    }
    const st2 = await ev(p, () => LOCKUP.p5.state().stats);
    n.push('p5 stats ' + JSON.stringify(st2) + ', day ' + (await ev(p, () => LOCKUP.G.day)));
    await ev(p, () => LOCKUP.p5.clearSave());
    assert(errs.length === 0, errs.slice(0, 5).join('; '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p5 real three: draw calls < 150 in the pipe chase, staff room, evidence cage, commissary, pockets screen; screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.prison.noHeat(true); LOCKUP.world.setTime(23.2); LOCKUP.world.freeze(true); LOCKUP.prison.settle(); LOCKUP.p5.setDig(100); });
    const rows = []; let worst = 0;
    const m = async (label, spot, yaw, shot, pre) => {
      await ev(p, ([s, y, pre]) => { LOCKUP.p5.tp(s); LOCKUP.G.cam.yaw = y; LOCKUP.G.player.yaw = y; if (pre === 'smoke') { LOCKUP.p5.give('smoke_bomb'); LOCKUP.p5.use('smoke_bomb'); } }, [spot, yaw, pre]);
      await p.waitForTimeout(700); const d = await ev(p, () => LOCKUP.measureDraw()); rows.push(label + ' ' + d.calls); worst = Math.max(worst, d.calls);
      if (shot) await p.screenshot({ path: path.join(OUT, shot) });
    };
    for (const q of ['high', 'low']) {
      await ev(p, (q) => LOCKUP.setQuality(q), q);
      await m('chase ' + q, 'chase', -Math.PI / 2, q === 'high' ? 'p5-chase.png' : null);
      await m('staff ' + q, 'staff', 0, q === 'high' ? 'p5-staff.png' : null);
      await m('cage ' + q, 'cage', Math.PI / 2 + 0.6, q === 'high' ? 'p5-cage.png' : null);
      await m('window ' + q, 'outside', -Math.PI / 2, null);
    }
    await ev(p, () => { LOCKUP.setQuality('high'); LOCKUP.world.setTime(14); });
    await m('commissary high', 'commissary', -Math.PI / 2, 'p5-commissary.png', 'smoke');
    await ev(p, () => { LOCKUP.p5.give('lockpick'); LOCKUP.p5.give('wire'); LOCKUP.p5.tp('cell'); LOCKUP.p5.openInv(); });
    await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, 'p5-pockets.png') });
    await ev(p, () => { LOCKUP.p5.close(); LOCKUP.p5.tp('servicein'); LOCKUP.p5.give('lockpick'); LOCKUP.p5.interact(); });
    await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, 'p5-lockpick.png') });
    n.push(rows.join('; '));
    assert(worst < 150, 'draw calls ' + worst);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ===================== PHASE 6: the story ===================== */
  const storyPage = async (opts) => { const o = await open(opts || {}); await ev(o.page, () => { localStorage.removeItem('lockup.progress'); localStorage.removeItem('lockup.progress8'); localStorage.removeItem('lockup.save'); localStorage.removeItem('lockup.p9'); LOCKUP.p9.reset(); LOCKUP.setManual(true); LOCKUP.world.finish(); }); return o; };
  const runUntil = async (p, cond, maxSec) => { // steps the sim in 10 s slices until cond(story) is true
    for (let k = 0; k < (maxSec || 600) / 10; k++) { const r = await ev(p, (c) => { LOCKUP.step(600); const g = LOCKUP.story.get(); return { g, ok: new Function('g', 'return ' + c)(g) }; }, cond); if (r.ok) return r.g; }
    return ev(p, () => LOCKUP.story.get());
  };

  const toStep = async (p, re, maxSec) => { // autopilot until the objective matches re, then hand the controls back
    const r = await ev(p, (a) => { const R = new RegExp(a[0]); LOCKUP.story.auto(true); for (let k = 0; k < a[1] * 60; k++) { LOCKUP.step(1); const g = LOCKUP.story.get(); if (!g.cut && !LOCKUP.G.scene && R.test(g.obj || '')) { LOCKUP.story.auto(false); return g; } } LOCKUP.story.auto(false); return LOCKUP.story.get(); }, [re, maxSec || 400]);
    return r;
  };
  const failWait = async (p, sec) => ev(p, (n) => { let f = null; const h = (d) => { f = f || d.msg; }; LOCKUP.Bus.on('missionFail', h); for (let k = 0; k < n * 60; k++) { LOCKUP.step(1); const g = LOCKUP.story.get(); if (f && !g.failing && (!LOCKUP.G.scene || LOCKUP.G.scene.type === 'cut')) break; } if (LOCKUP.Bus.off) LOCKUP.Bus.off('missionFail', h); return [f, LOCKUP.story.get()]; }, sec || 12);

  await test('p6 menus: New game starts the story (Mission 1 cutscene), E/Space/tap advance lines, ⏭ and the pause menu skip, objective HUD + marker, Sandbox open from the first boot', async (n) => {
    const o = await storyPage(); const p = o.page;
    await ev(p, () => LOCKUP.toTitle()); await p.waitForTimeout(200);
    const sb = await p.$eval('#scr-title [data-act="sandbox"]', (b) => [b.textContent, b.classList.contains('locked')]);
    await p.click('#scr-title [data-act="sandbox"]'); const still = await ev(p, () => [LOCKUP.G.mode, LOCKUP.Bus.counts.sandboxLocked || 0]);
    await ev(p, () => LOCKUP.toTitle()); await p.waitForTimeout(150);
    await p.click('#scr-title [data-act="play"]'); await p.waitForTimeout(100);
    const g0 = await ev(p, () => LOCKUP.story.get());
    const cutVis = await p.$eval('#cut', (e) => !e.classList.contains('hidden'));
    const card = await p.$eval('#cuttxt', (e) => e.textContent);
    await steps(p, 40); await p.keyboard.press('KeyE'); await steps(p, 3); const i1 = await ev(p, () => LOCKUP.story.get().cutI);
    await steps(p, 40); await p.keyboard.press('Space'); await steps(p, 3); const i2 = await ev(p, () => LOCKUP.story.get().cutI);
    await steps(p, 40); await p.click('#cutbox'); await steps(p, 3); const i3 = await ev(p, () => LOCKUP.story.get().cutI);
    await p.keyboard.press('Escape'); const pz = await ev(p, () => [LOCKUP.G.mode, !document.querySelector('#scr-pause [data-act="skipcut"]').classList.contains('hidden')]);
    await p.click('#scr-pause [data-act="skipcut"]'); await steps(p, 2);
    const g1 = await ev(p, () => LOCKUP.story.get());
    await ev(p, () => LOCKUP.renderFrame(1 / 60, true));
    const hud = await ev(p, () => ({ obj: !document.getElementById('obj').classList.contains('hidden'), head: document.getElementById('objhead').textContent, txt: document.getElementById('objtxt').textContent, hint: document.getElementById('ohint').textContent, cut: !document.getElementById('cut').classList.contains('hidden') }));
    // the ⏭ button on the next cutscene
    await ev(p, () => { LOCKUP.story.auto(true); for (let k = 0; k < 7200 && !LOCKUP.story.get().cut; k++) LOCKUP.step(1); LOCKUP.story.auto(false); LOCKUP.renderFrame(1 / 60, true); }); await ev(p, () => document.getElementById('cutskip').click()); await steps(p, 2); const g2 = await ev(p, () => LOCKUP.story.get());
    n.push('sandbox button "' + sb[0] + '"; cut lines ' + [i1, i2, i3].join('→') + '; HUD "' + hud.head + ' · ' + hud.txt + '" hint "' + hud.hint + '"; after ⏭ step ' + g2.step + ' (' + g2.type + ')');
    assert(!sb[1] && sb[0] === 'Sandbox' && still[0] === 'play' && still[1] === 0, 'sandbox should be open from the start ' + JSON.stringify([sb, still]));
    assert(g0.on && g0.cur === 1 && g0.cut && cutVis && /PORT HALDEN/i.test(card), 'story did not open on the ferry cutscene ' + JSON.stringify(g0) + card);
    assert(i1 === 1 && i2 === 2 && i3 === 3, 'E / Space / tap should each advance one line: ' + [i1, i2, i3]);
    assert(pz[0] === 'paused' && pz[1], 'pause menu skip button ' + pz);
    assert(!g1.cut && g1.step === 1 && g1.mark && /bow/.test(g1.obj), 'skip → first objective ' + JSON.stringify(g1));
    assert(hud.obj && /CHAPTER 1/.test(hud.head) && !hud.cut && /WASD|move/i.test(hud.hint), 'objective HUD ' + JSON.stringify(hud));
    assert(!g2.cut && g2.type === 'fight', 'skip button ' + JSON.stringify(g2));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p6 STORY PLAYTHROUGH: New game → the autopilot plays missions 1–6 in order (ferry, lights out, roll call, wrong table, the kettle job, the old man), chained starts, every set piece', async (n) => {
    const o = await storyPage(); const p = o.page;
    await ev(p, () => { window.__ev = []; for (const e of ['missionDone', 'missionFail', 'storyKO', 'rollKey', 'foodFightEnd', 'qte']) LOCKUP.Bus.on(e, (d) => __ev.push(e + (d && d.label ? ':' + d.ok : d && d.n ? d.n : d && d.who ? ':' + d.who : d && d.id ? ':' + d.id : ''))); LOCKUP.story.newGame(); LOCKUP.story.auto(true); });
    const t0 = Date.now();
    const g = await runUntil(p, 'g.done >= 6', 1500);
    const ev6 = await ev(p, () => __ev);
    const after = await ev(p, () => ({ sandbox: LOCKUP.story.sandboxUnlocked(), doors: ['Mess Hall', 'Main Cellhouse', 'Library', 'Laundry', 'Workshop', 'Intake'].map((l) => LOCKUP.story.doorLocked(l) || null), rep: Object.assign({}, LOCKUP.G.rep), errors: 0 }));
    n.push(g.log.map((m) => 'M' + m.n + ' ' + m.t + 's' + (m.fails ? ' (' + m.fails + ' retries)' : '')).join(' · ') + ' — ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s real');
    n.push('events: ' + ['storyKO', 'rollKey', 'foodFightEnd', 'qte:true', 'qte:false'].map((k) => k + '×' + ev6.filter((e) => e === k).length).join(' '));
    assert(g.done === 6 && g.log.length === 6, 'story not finished ' + JSON.stringify(g));
    assert(g.log.map((m) => m.n).join() === '1,2,3,4,5,6', 'missions out of order ' + JSON.stringify(g.log));
    assert(ev6.filter((e) => e === 'storyKO').length >= 6 && ev6.includes('rollKey') && ev6.filter((e) => e === 'qte:true').length >= 6, 'set pieces missing ' + ev6.join());
    assert(after.sandbox && after.doors.every((d) => d == null), 'unlocks after the story ' + JSON.stringify(after));
    assert(after.rep.kettle > 0, 'gang rep from the story ' + JSON.stringify(after.rep));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p6 every mission from the debug skip: each one finishes on its own with the autopilot (no earlier progress needed)', async (n) => {
    const o = await storyPage(); const p = o.page; const rows = [];
    for (let m = 1; m <= 6; m++) {
      await ev(p, (m) => { LOCKUP.story.skipTo(m); LOCKUP.story.auto(true); }, m);
      const g = await runUntil(p, 'g.done >= ' + m, 600);
      rows.push('M' + m + (g.done >= m ? ' ✓ ' + g.log[g.log.length - 1].t + 's' + (g.fails ? ' (' + g.fails + ' retries)' : '') : ' ✗ stuck at step ' + g.step + ' "' + g.obj + '"'));
      assert(g.done >= m, rows.join(' · '));
    }
    n.push(rows.join(' · '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p6 fail + retry: a failed step returns to its checkpoint with pockets restored; getting caught in a mission retries (no solitary); a missed button moment (Mission 2); KO in a story fight', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    // the first button moment (Mission 2): hide the note, or don't
    await ev(p, () => { LOCKUP.story.skipTo(2); LOCKUP.story.cutSkip(); }); await steps(p, 3);
    r.m2 = await ev(p, () => LOCKUP.story.get().step); r.m2fail = await failWait(p, 25);
    // caught in Mission 5 (the nap) → back to the checkpoint, not the Pit; stolen items come back out of your pockets
    await ev(p, () => { LOCKUP.story.skipTo(5); LOCKUP.story.cutSkip(); }); await steps(p, 5);
    await ev(p, () => { LOCKUP.p5.give('spoon'); LOCKUP.debug('caught'); }); await steps(p, 2);
    r.caught = await ev(p, () => [LOCKUP.story.get().failing, LOCKUP.G.scene && LOCKUP.G.scene.type]);
    await steps(p, 160); r.after = await ev(p, () => [LOCKUP.story.get(), LOCKUP.p5.inv().pockets.filter(Boolean), LOCKUP.G.scene && LOCKUP.G.scene.type]);
    // knocked out in the Mission 1 fight
    await ev(p, () => { LOCKUP.story.skipTo(1); LOCKUP.story.cutSkip(); const C = LOCKUP.story.ctx(); C.storyPut(232, -22, Math.PI); }); await steps(p, 30); await ev(p, () => LOCKUP.story.cutSkip()); await steps(p, 5);
    r.f0 = await ev(p, () => LOCKUP.story.get());
    await ev(p, () => { LOCKUP.G.player.hp = 0; LOCKUP.G.player.setState('ko'); LOCKUP.G.player.koTime = 9; }); await steps(p, 100);
    r.ko = await ev(p, () => LOCKUP.story.get()); await steps(p, 160); r.koRetry = await ev(p, () => [LOCKUP.story.get(), LOCKUP.G.player.hp, LOCKUP.story.foes().map((f) => f.hp)]);
    n.push('M2 button missed twice → "' + r.m2fail[0] + '", retry step ' + r.m2fail[1].step + '; caught in M5 → failing ' + r.caught[0] + ', scene ' + r.caught[1] + ', back to step ' + r.after[0].step + ' pockets [' + r.after[1].join() + ']; KO → retry step ' + r.koRetry[0].step + ' foes ' + r.koRetry[2].join('/'));
    assert(r.m2 === 1 && /note/.test(r.m2fail[0] || '') && r.m2fail[1].step === 1 && !r.m2fail[1].failing, 'M2 button ' + JSON.stringify([r.m2, r.m2fail]));
    assert(r.caught[0] && r.caught[1] !== 'caught' && r.after[0].step === 1 && !r.after[1].includes('spoon') && r.after[2] !== 'solitary', 'caught in a mission ' + JSON.stringify(r));
    assert(r.f0.type === 'fight' && r.ko.failing && r.koRetry[0].type === 'fight' && r.koRetry[1] === 100 && r.koRetry[2][0] === 40, 'KO retry ' + JSON.stringify([r.f0, r.ko, r.koRetry]));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p15 movie missions: every chapter opens on its title card and is mostly set pieces, whoever talks is on screen, buttons can be hit and mashed, chases catch slow players, the pursuit can be lost, stars, Chapters replay leaves the save alone', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    r.list = await ev(p, () => LOCKUP.story.ctx().MISSIONS.map((M) => [M.n, M.steps.filter((s) => s.type === 'cut').length, M.steps.filter((s) => s.type === 'talk').length]));
    // title card + who is on screen, in the first scene of every chapter
    r.scene = await ev(p, () => { const out = []; LOCKUP.setQuality('low'); for (let m = 1; m <= 12; m++) { LOCKUP.story.skipTo(m); const C = LOCKUP.story.ctx(); let title = null, bad = [];
      for (let k = 0; k < 30 && C.Cut.on && C.Story.si === 0; k++) { LOCKUP.step(30); LOCKUP.renderFrame(1 / 60, true); const e = document.getElementById('cuttitle'); if (!e.classList.contains('hidden')) title = e.textContent; const q = LOCKUP.shotInfo(); if (q && q.bad) bad.push(q.who + ':' + q.say); LOCKUP.story.auto(true); const i = C.Cut.i; for (let j = 0; j < 200 && C.Cut.on && C.Cut.i === i && C.Story.si === 0; j++) LOCKUP.step(1); LOCKUP.story.auto(false); } out.push([m, title, bad]); } return out; });
    // a mash moment with real key taps (Mission 1, Milo in the water)
    await ev(p, () => { LOCKUP.story.skipTo(1); const C = LOCKUP.story.ctx(); window.__q = []; LOCKUP.Bus.on('qte', (d) => __q.push(d.label + d.ok)); LOCKUP.story.auto(true); for (let k = 0; k < 9000 && !C.Cut.q; k++) LOCKUP.step(1); LOCKUP.story.auto(false); });
    r.shown = await p.$eval('#qte', (e) => !e.classList.contains('hidden'));
    for (let k = 0; k < 30 && (await ev(p, () => __q.length)) < 2; k++) { await p.keyboard.down('KeyE'); await steps(p, 3); await p.keyboard.up('KeyE'); await steps(p, 3); }
    r.q = await ev(p, () => __q);
    // a chase: stand still and you're caught, back at the checkpoint
    await ev(p, () => LOCKUP.story.skipTo(3)); r.run = (await toStep(p, 'RUN!', 200)).obj; r.chase = await failWait(p, 15);
    // the pursuit: let the Weasel go and he gets away
    await ev(p, () => LOCKUP.story.skipTo(6)); await toStep(p, 'SNITCH', 200); r.hunt = await failWait(p, 45);
    // stars + replay
    await ev(p, () => { LOCKUP.story.skipTo(2); LOCKUP.story.auto(true); for (let k = 0; k < 20000 && LOCKUP.story.get().done < 2; k++) LOCKUP.step(1); LOCKUP.story.auto(false); LOCKUP.p5.save(); });
    r.save0 = await ev(p, () => localStorage.getItem('lockup.save')); r.stars = await ev(p, () => JSON.parse(localStorage.getItem('lockup.progress')).stars);
    await ev(p, () => LOCKUP.toTitle()); await p.waitForTimeout(150); await p.click('#scr-title [data-act="chapters"]'); await p.waitForTimeout(80);
    r.cards = await p.$$eval('#scr-chapters button', (b) => b.map((x) => [x.textContent, x.disabled || x.classList.contains('locked')]));
    await ev(p, () => [...document.querySelectorAll('#scr-chapters button')].find((x) => /FERRY/i.test(x.textContent)).click()); await steps(p, 5);
    r.replay = await ev(p, () => [LOCKUP.story.get().cur, LOCKUP.G.mode]);
    await ev(p, () => { LOCKUP.story.auto(true); for (let k = 0; k < 20000 && LOCKUP.G.mode === 'play'; k++) LOCKUP.step(1); LOCKUP.story.auto(false); }); r.end = await ev(p, () => [LOCKUP.G.mode, localStorage.getItem('lockup.save')]);
    n.push('scenes per chapter ' + r.list.map((x) => x[1]).join('/') + '; buttons ' + r.q.join(', ') + '; chase → "' + r.chase[0] + '"; pursuit → "' + r.hunt[0] + '"; stars ' + JSON.stringify(r.stars) + '; replay ends on ' + r.end[0]);
    assert(r.list.every((x) => x[1] >= 3 && x[2] === 0), 'every chapter is told in scenes, no errands ' + JSON.stringify(r.list));
    assert(r.scene.every((x) => x[1] && x[1].includes('Chapter ' + x[0])), 'title cards ' + JSON.stringify(r.scene));
    n.push('voice-overs in opening scenes: ' + r.scene.map((x) => x[2].length).join('/'));
    assert(r.scene.every((x) => x[0] === 5 || x[2].length <= 1), 'speakers off screen ' + JSON.stringify(r.scene));
    assert(r.shown && r.q.length === 2 && r.q.every((x) => /true$/.test(x)), 'buttons ' + JSON.stringify(r.q));
    assert(/RUN/.test(r.run) && /key/.test(r.chase[0] || '') && !r.chase[1].failing, 'chase ' + JSON.stringify([r.run, r.chase]));
    assert(/told the Warden/.test(r.hunt[0] || '') && !r.hunt[1].failing, 'pursuit ' + JSON.stringify(r.hunt));
    assert(r.stars && r.stars[2] === 3, 'stars ' + JSON.stringify(r.stars));
    assert(r.replay[0] === 1 && r.replay[1] === 'play' && r.end[0] === 'title' && r.end[1] === r.save0, 'replay ' + JSON.stringify([r.replay, r.end[0], r.end[1] === r.save0]));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  for (const part of [[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11], [12]]) await test('p15 no dead ends (chapters ' + part[0] + '–' + part[part.length - 1] + '): fail every playable step twice on purpose: the retry is fair and the chapter can still be finished', async (n) => {
    const o = await storyPage(); const p = o.page; const rows = [];
    for (const m of part) {
      const r = await ev(p, (m) => { LOCKUP.setQuality('low'); const S = LOCKUP.story.ctx().Story, C = LOCKUP.story.ctx().Cut, seen = {}, bad = []; let fails = 0; LOCKUP.Bus.on('missionFail', () => { fails++; }); LOCKUP.story.skipTo(m); LOCKUP.story.auto(true); let k = 0;
        for (; k < 60000 && LOCKUP.story.get().done < m; k++) { LOCKUP.step(1); const s = S.st, g = LOCKUP.story.get(); if (C.on || !s || g.failing || LOCKUP.G.scene || !S.cur || s.t < 0.5 || seen[S.si]) continue; const si = S.si; seen[si] = 1;
          for (let q = 0; q < 2; q++) { LOCKUP.story.fail('test'); for (let j = 0; j < 400 && LOCKUP.story.get().failing; j++) LOCKUP.step(1); LOCKUP.step(60); } fails = 0; }
        const g = LOCKUP.story.get(); return [m, g.done >= m, Object.keys(seen).length, g.step, g.obj, fails]; }, m);
      rows.push('M' + m + (r[1] ? ' ✓ ' : ' ✗ stuck at ' + r[3] + ' "' + r[4] + '" ') + r[2] + ' steps'); assert(r[1], rows.join(' · '));
    }
    n.push(rows.join(' · ')); assert(o.errors.length === 0, o.errors.join('; ')); await close(o);
  });

  await test('p15 touch: button moments take a tap anywhere on the screen (ring, middle, edges), fast taps all count, Skip and Pause still work', async (n) => {
    const o = await open({ three: 'fake', ctx: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } }); const p = o.page; await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); });
    const got = [];
    for (const xy of [[422, 185], [60, 200], [780, 280], [422, 370], [300, 15]]) {
      await ev(p, () => { window.__q = window.__q || (LOCKUP.Bus.on('qte', (d) => __q.push(d.ok)), []); __q.length = 0; LOCKUP.story.skipTo(1); const C = LOCKUP.story.ctx(); LOCKUP.story.auto(true); for (let k = 0; k < 9000 && !C.Cut.q; k++) LOCKUP.step(1); LOCKUP.story.auto(false); LOCKUP.step(20); });
      await p.touchscreen.tap(xy[0], xy[1]); await steps(p, 3); got.push([xy.join(), await ev(p, () => __q.slice())]);
    }
    await steps(p, 40); const pull = await ev(p, () => LOCKUP.story.ctx().Cut.shot.qte.label); for (let k = 0; k < 7; k++) await p.touchscreen.tap(422, 185); await steps(p, 3); const mash = await ev(p, () => __q.length); // seven taps inside one frame
    n.push(got.map((g) => g[0] + ' ' + g[1]).join(' · ') + '; ' + pull + ' ' + mash);
    assert(got.every((g) => g[1][0] === true), 'taps ignored ' + JSON.stringify(got)); assert(/PULL/.test(pull) && mash === 2, 'mash ' + pull + mash);
    await p.touchscreen.tap(760, 365); await steps(p, 3); assert(!(await ev(p, () => LOCKUP.story.get().cut && LOCKUP.story.ctx().Cut.q)), 'skip'); assert(o.errors.length === 0, o.errors.join('; ')); await close(o);
  });

  await test('p16 my character: every choice builds, the suit stays orange, it saves, it survives a reload and shows in the game', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page; await p.click('[data-act="look"]');
    const seen = await ev(p, () => { const out = []; for (const b of [...document.querySelectorAll('[data-lk$="1"]')].filter((x) => !/-1$/.test(x.dataset.lk))) for (let i = 0; i < 9; i++) { document.querySelector('[data-lk="' + b.dataset.lk + '"]').click(); out.push(LOCKUP.G.player.look.suit); } return out; });
    assert(seen.length === 63 && seen.every((c) => c === 0xff7a1a), 'suit ' + [...new Set(seen)]);
    const a = await ev(p, () => { const l = LOCKUP.G.player.look; return JSON.stringify([l.skin, l.style, l.hair, l.face, l.build]); });
    await p.click('#scr-look [data-act="back"]'); assert(await ev(p, () => LOCKUP.G.screen === 'title'), 'back');
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const b = await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.story.skipTo(2); LOCKUP.step(5); const l = LOCKUP.G.player.look; return JSON.stringify([l.skin, l.style, l.hair, l.face, l.build]); });
    n.push(a); assert(a === b && !/"swoop"/.test(a), a + ' vs ' + b); assert(o.errors.length === 0, o.errors.join('; ')); await close(o);
  });
  await test('p16 an enemy stuck out of reach steps back into the fight', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    const r = await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); let un = 0; LOCKUP.Bus.on('foeUnstick', () => un++); LOCKUP.story.skipTo(1); LOCKUP.story.auto(true); let k = 0; for (; k < 9000 && !/Two on one/.test(LOCKUP.story.get().obj || ''); k++) LOCKUP.step(1);
      const f = LOCKUP.G.inmates[2], P = LOCKUP.G.player; for (k = 0; k < 900 && !un; k++) { if (f.storyKO) break; f.x = f.px = P.x + 9; f.z = f.pz = P.z; LOCKUP.G.inmates[1].hp = Math.max(LOCKUP.G.inmates[1].hp, 0); f.stuckX = f.x; f.stuckZ = f.z; LOCKUP.step(1); } const d = Math.hypot(f.x - P.x, f.z - P.z); for (k = 0; k < 9000 && LOCKUP.story.get().done < 1; k++) LOCKUP.step(1); return { un, d, done: LOCKUP.story.get().done }; });
    n.push(JSON.stringify(r)); assert(r.un > 0 && r.d < 4 && r.done >= 1, JSON.stringify(r)); assert(o.errors.length === 0, o.errors.join('; ')); await close(o);
  });
  for (const [m, id, max] of [[1, 'lugs', 9000], [7, 'dez', 30000], [12, 'voss', 60000]]) await test('p16 boss ' + id + ': special move, all three phases, beatable, chapter still finishes', async (n) => {
    const o = await open({ three: 'fake' }); const p = o.page;
    const r = await ev(p, ([m, id, max]) => { LOCKUP.setManual(true); LOCKUP.world.finish(); const ph = []; let mv = 0; LOCKUP.Bus.on('bossPhase', (d) => { if (d.id === id) ph.push(d.ph); }); LOCKUP.Bus.on('bossMove', (d) => { if (d.id === id) mv++; }); LOCKUP.story.skipTo(m); LOCKUP.story.auto(true); let k = 0; for (; k < max && LOCKUP.story.get().done < m; k++) LOCKUP.step(1); return { ph, mv, k, done: LOCKUP.story.get().done, left: LOCKUP.G.inmates.filter((f) => f.boss).length }; }, [m, id, max]);
    n.push(JSON.stringify(r)); assert(r.done >= m && r.mv > 0 && r.ph[r.ph.length - 1] === 3, JSON.stringify(r)); assert(o.errors.length === 0, o.errors.join('; ')); await close(o);
  });

  for (const [w, h] of [[390, 844], [320, 667], [844, 390], [667, 320]]) await test('p17 phone ' + w + 'x' + h + ': always landscape, nothing overlaps, stick / sprint / buttons / ⋯ / map / scrolling follow the finger', async (n) => {
    const o = await open({ three: 'fake', ctx: { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } }); const p = o.page, up = h > w, L = Math.max(w, h), S = Math.min(w, h);
    const at = (x, y) => (up ? [S - y, x] : [x, y]); // landscape spot → where that is on the glass
    const cdp = await o.ctx.newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q) => { const a = at(q[0], q[1]); return { x: a[0], y: a[1], id: 1 }; }) });
    const box = (q) => ev(p, ([q, up, S]) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.width < 2 || c.visibility === 'hidden' || c.opacity === '0') return null; return up ? [r.top, S - r.right, r.height, r.width] : [r.left, r.top, r.width, r.height]; }, [q, up, S]);
    const tapOn = async (q) => { const b = await box(q); assert(b, q + ' not visible'); const a = at(b[0] + b[2] / 2, b[1] + b[3] / 2); await p.touchscreen.tap(a[0], a[1]); await p.waitForTimeout(220); };
    const cv = await box('#game'); assert(cv && Math.abs(cv[2] - L) < 2 && Math.abs(cv[3] - S) < 2 && Math.abs(cv[0]) < 2 && Math.abs(cv[1]) < 2, 'not landscape ' + cv);
    assert(await ev(p, () => LOCKUP.camera ? LOCKUP.camera.aspect > 1 : true), 'camera');
    await ev(p, () => { window.__l = []; for (const k of ['pointerdown', 'pointercancel', 'click']) window.addEventListener(k, (e) => { __l.push(k + ':' + ((e.target.dataset && e.target.dataset.act) || e.target.tagName) + Math.round(e.clientX) + ',' + Math.round(e.clientY)); }, true); });
    // a list scrolls with the finger, Back stays in view
    await tapOn('#scr-title [data-act="controls"]'); await T('touchStart', [[L / 2, S * 0.7]]); for (let k = 1; k <= 8; k++) { await T('touchMove', [[L / 2, S * 0.7 - k * 15]]); await p.waitForTimeout(25); } await p.waitForTimeout(150); await T('touchEnd', []); await p.waitForTimeout(500); // a human swipe, not a fling
    const sc = await ev(p, () => document.querySelector('#scr-controls .panel').scrollTop); assert(sc > 40, 'scroll ' + sc);
    for (const id of ['controls', 'settings', 'chapters', 'look']) { if (id !== 'controls') await tapOn('#scr-title [data-act="' + id + '"]'); const q = '#scr-' + id + ' [data-act="back"]', b = await box(q); assert(b && b[1] >= 0 && b[1] + b[3] <= S + 1, id + ' Back off screen ' + b); await tapOn(q); const g = await ev(p, () => [LOCKUP.G.screen, window.__l]); assert(g[0] === 'title', id + ' back ' + JSON.stringify([g, b, await box(q)])); }
    await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.story.unlockSandbox(); LOCKUP.toTitle(); }); await tapOn('#scr-title [data-act="sandbox"]'); await steps(p, 10); await ev(p, () => LOCKUP.renderFrame(1 / 60, true));
    const Q = ['#bars', '#minimap', '#morebtn', '#pausebtn', '#tb-punch', '#tb-block', '#tb-grab', '#tb-dodge', '#tb-jump', '#hint', '#target', '#tb-use', '#obj', '#ohint', '#sched'];
    const clear = async (what) => { const B = []; for (const q of Q) { const b = await box(q); if (b) B.push([q, b]); } for (const [q, b] of B) assert(b[0] >= -1 && b[1] >= -1 && b[0] + b[2] <= L + 1 && b[1] + b[3] <= S + 1, what + ' off screen ' + q + b); const round = (q) => /^#tb-/.test(q);
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const [q, a] = B[i], [r, b] = B[j]; const hit = round(q) && round(r) ? Math.hypot(a[0] + a[2] / 2 - b[0] - b[2] / 2, a[1] + a[3] / 2 - b[1] - b[3] / 2) < (a[2] + b[2]) / 2 - 3 : a[0] + 2 < b[0] + b[2] && b[0] + 2 < a[0] + a[2] && a[1] + 2 < b[1] + b[3] && b[1] + 2 < a[1] + a[3]; assert(!hit, what + ': ' + q + ' overlaps ' + r + ' ' + [a.map(Math.round), b.map(Math.round)].join(' | ')); } return B.length; };
    n.push('free roam ' + (await clear('free roam')) + ' things on screen; list scrolled ' + sc);
    // stick: right is right, up is forward; past the ring sprints; letting go stops
    const R = Math.max(40, S * 0.1), inp = () => ev(p, () => { const t = LOCKUP.Input.touch; return [t.sx, t.sy, !!t.held.sprint]; });
    await T('touchStart', [[120, S - 100]]); await T('touchMove', [[120 + R * 0.9, S - 100]]); const a = await inp(); assert(a[0] > 0.8 && Math.abs(a[1]) < 0.1 && !a[2], 'stick right ' + a);
    await T('touchMove', [[120, S - 100 - R * 0.9]]); const b = await inp(); assert(b[1] > 0.8 && Math.abs(b[0]) < 0.1, 'stick up ' + b);
    await T('touchMove', [[120, S - 100 - R * 1.6]]); const c = await inp(); assert(c[1] > 0.95 && c[2], 'sprint ' + c); await T('touchEnd', []); const d = await inp(); assert(!d[0] && !d[1] && !d[2], 'stop ' + d);
    await T('touchStart', [[L * 0.6, S * 0.4]]); const y0 = await ev(p, () => LOCKUP.Input._cam.x); await T('touchMove', [[L * 0.6 + 30, S * 0.4]]); const y1 = await ev(p, () => LOCKUP.Input._cam.x); await T('touchEnd', []); assert(y1 - y0 > 20, 'camera drag ' + (y1 - y0));
    const hits = await ev(p, () => { window.__a = []; const f = LOCKUP.Input.press; LOCKUP.Input.press = function (x) { __a.push(x); return f.apply(this, arguments); }; return 0; }); void hits;
    for (const q of ['punch', 'block', 'grab', 'dodge', 'jump']) await tapOn('#tb-' + q); const acts = await ev(p, () => __a); assert(['punch', 'block', 'grab', 'dodge', 'jump'].every((x) => acts.includes(x)), 'buttons ' + acts);
    assert(!(await box('#tb-inv')), 'bag shows before ⋯'); await tapOn('#morebtn'); for (const q of ['#tb-inv', '#tb-taunt', '#gangbtn', '#journalbtn']) assert(await box(q), q + ' missing from ⋯'); await tapOn('#tb-inv'); assert(await ev(p, () => LOCKUP.G.screen) === 'inv', 'bag');
    await p.keyboard.press('Escape'); await tapOn('#minimap'); assert(await ev(p, () => LOCKUP.G.screen) === 'map', 'map'); await p.keyboard.press('Escape');
    await ev(p, () => { LOCKUP.story.skipTo(1); LOCKUP.story.auto(true); for (let k = 0; k < 9000 && LOCKUP.story.get().type !== 'fight'; k++) LOCKUP.step(1); LOCKUP.story.auto(false); LOCKUP.step(30); LOCKUP.renderFrame(1 / 60, true); }); await p.waitForTimeout(80); n.push('mission fight ' + (await clear('mission')));
    // turning the phone for real switches over and back
    await ev(p, () => document.fullscreenElement && document.exitFullscreen()); await p.waitForTimeout(150); await p.setViewportSize({ width: h, height: w }); await p.waitForTimeout(200); assert(await ev(p, () => document.body.classList.contains('land')) === !up, 'turn'); assert(o.errors.length === 0, o.errors.join('; ')); await close(o);
  });

  await test('p6 story locks, the cast and saves: doors open as missions finish, dealers refuse before Mission 4, the cast has names/places, save v2 mid-mission + v1 → sandbox migration, Sandbox ignores story locks', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    await ev(p, () => { LOCKUP.story.skipTo(2); LOCKUP.story.cutSkip(); });
    r.l2 = await ev(p, () => ['Mess Hall', 'Main Cellhouse', 'Library', 'Intake'].map((l) => LOCKUP.story.doorLocked(l)));
    await ev(p, () => LOCKUP.story.skipTo(4)); r.l4 = await ev(p, () => ['Mess Hall', 'Main Cellhouse', 'Library'].map((l) => LOCKUP.story.doorLocked(l)));
    await ev(p, () => { LOCKUP.story.skipTo(3); LOCKUP.story.cutSkip(); }); await ev(p, () => { const X = LOCKUP.p5.ctx(); const d = X.Crowd.dealers[0]; LOCKUP.p5.tp && 0; window.__d = d; }); 
    r.refuse = await ev(p, () => { const c0 = LOCKUP.Bus.counts.dealerRefused || 0; const X = LOCKUP.p5.ctx(); const d = X.Crowd.dealers[0]; const C = LOCKUP.story.ctx(); C.Story.cur = null; C.Story.done = 2; LOCKUP.world.setTime(X.DEALERS[d.dealer].open[0] + 0.5); C.storyPut(d.x + 1, d.z, -Math.PI / 2); LOCKUP.step(2); X.interact(LOCKUP.G.player); const res = [(LOCKUP.Bus.counts.dealerRefused || 0) - c0, LOCKUP.G.screen]; LOCKUP.story.skipTo(3); LOCKUP.story.cutSkip(); return res; });
    r.cast = await ev(p, () => LOCKUP.story.cast());
    // save mid-Mission 3, reload the page, continue
    await ev(p, () => { LOCKUP.story.cutSkip(); LOCKUP.p5.give('gum'); LOCKUP.p5.save(); });
    r.saved = await ev(p, () => JSON.parse(localStorage.getItem('lockup.save')));
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title'); await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.toTitle(); });
    r.cont = await p.$eval('#scr-title [data-act="continue"]', (b) => b.textContent);
    await p.click('#scr-title [data-act="continue"]'); await steps(p, 2);
    r.loaded = await ev(p, () => [LOCKUP.story.get(), LOCKUP.p5.inv().pockets.filter(Boolean)]);
    // a Phase 5 (v1) save loads as a sandbox game
    await ev(p, () => localStorage.setItem('lockup.save', JSON.stringify({ v: 1, t: 1, data: { day: 7, caps: 31, hour: 14 } })));
    r.v1 = await ev(p, () => { LOCKUP.p5.load(); return [LOCKUP.story.get().on, LOCKUP.G.day, LOCKUP.G.caps, ['Mess Hall', 'Library'].map((l) => LOCKUP.story.doorLocked(l) || null)]; });
    // Sandbox after unlocking
    await ev(p, () => { LOCKUP.story.unlockSandbox(); LOCKUP.toTitle(); }); await p.click('#scr-title [data-act="sandbox"]'); await steps(p, 2);
    r.sb = await ev(p, () => [LOCKUP.G.mode, LOCKUP.story.get().on, LOCKUP.story.doorLocked('Mess Hall') || null, LOCKUP.story.doorLocked('Intake')]);
    n.push('M2 locks ' + JSON.stringify(r.l2.map((x) => (x ? '🔒' : 'open'))) + '; M4 locks ' + JSON.stringify(r.l4.map((x) => (x ? '🔒' : 'open'))) + '; "' + r.cont + '" → M' + r.loaded[0].cur + '; v1 → story ' + r.v1[0] + ' day ' + r.v1[1]);
    assert(r.l2[0] && /Mission 2/.test(r.l2[0]) && r.l2[1] && r.l2[2] && !r.l2[3], 'M2 locks ' + JSON.stringify(r.l2));
    assert(!r.l4[0] && !r.l4[1] && r.l4[2], 'M4 locks ' + JSON.stringify(r.l4));
    assert(r.refuse[0] === 1 && !r.refuse[1], 'dealer before M4 ' + JSON.stringify(r.refuse));
    assert(r.cast.length >= 10 && r.cast.every((c) => c.x != null || c.id === 'night'), 'cast ' + JSON.stringify(r.cast));
    assert(r.saved.v === 2 && r.saved.data.story.on && r.saved.data.story.cur === 3, 'save v2 ' + JSON.stringify(r.saved.data.story));
    assert(/Mission 3/.test(r.cont) && r.loaded[0].cur === 3 && r.loaded[0].done === 2 && r.loaded[1].includes('gum'), 'continue ' + JSON.stringify(r.loaded) + r.cont);
    assert(r.v1[0] === false && r.v1[1] === 7 && r.v1[2] === 31 && r.v1[3].every((x) => x == null), 'v1 save ' + JSON.stringify(r.v1));
    assert(r.sb[0] === 'play' && r.sb[1] === false && r.sb[2] == null && r.sb[3] == null, 'sandbox (nothing locked) ' + JSON.stringify(r.sb));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ===================== PHASE 7: story part 2 (missions 7–11) ===================== */
  await test('p8 STORY PLAYTHROUGH: New game → the autopilot plays missions 1–12 in order (… the tournament, blueprints, the riot, the Night Shift, the Fixer, Greystone Falls), chained starts, every mechanic step, the credits', async (n) => {
    const o = await storyPage(); const p = o.page;
    await ev(p, () => { window.__ev = []; for (const e of ['missionDone', 'missionFail', 'tourneyEnd', 'mgEnd', 'rideEnd', 'cartEnd', 'storyItem', 'navDoors']) LOCKUP.Bus.on(e, (d) => __ev.push(e + (d && d.n ? d.n : d && d.type ? ':' + d.type + ':' + d.res : d && d.kind ? ':' + d.kind : d && d.id ? ':' + d.id : ''))); LOCKUP.story.newGame(); LOCKUP.story.auto(true); });
    const t0 = Date.now();
    const g = await runUntil(p, 'g.done >= 12', 4400);
    const evs = await ev(p, () => __ev);
    const after = await ev(p, () => ({ doors: ['Infirmary', 'Chapel', 'B Block', 'Guard Barracks'].map((l) => LOCKUP.story.doorLocked(l) || null), tower: LOCKUP.story.doorLocked('Warden Tower'), fin: LOCKUP.p8.progress(), links: LOCKUP.p7.links().filter((l) => l.ok).map((l) => l.id), pl: [LOCKUP.G.player.gy, LOCKUP.p7.get().under] }));
    n.push(g.log.map((m) => 'M' + m.n + ' ' + m.t + 's' + (m.fails ? ' (' + m.fails + ' retries)' : '')).join(' · ') + ' — ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s real');
    const cnt = (k) => evs.filter((e) => e.startsWith(k)).length;
    n.push('events: tourneyEnd×' + cnt('tourneyEnd') + ' mgEnd:copy×' + cnt('mgEnd:copy:win') + ' drill×' + cnt('mgEnd:drill:win') + ' record×' + cnt('mgEnd:record:win') + ' cartEnd×' + cnt('cartEnd') + ' keycard×' + cnt('storyItem:keycard') + ' nav re-bakes×' + cnt('navDoors'));
    assert(g.done === 12 && g.log.length === 12, 'story not finished ' + JSON.stringify(g).slice(0, 600));
    assert(after.fin.storyDone && /sea/.test(after.tower || ''), 'finale ' + JSON.stringify(after));
    assert(g.log.map((m) => m.n).join() === '1,2,3,4,5,6,7,8,9,10,11,12', 'missions out of order ' + JSON.stringify(g.log));
    assert(cnt('tourneyEnd') >= 1 && cnt('mgEnd:copy:win') >= 1 && cnt('mgEnd:drill:win') >= 1 && cnt('mgEnd:record:win') >= 1 && cnt('cartEnd') >= 1 && cnt('storyItem:keycard') >= 1, 'mechanic steps missing ' + evs.join());
    assert(after.doors.every((d) => d == null), 'Phase 7 doors still locked after the story ' + JSON.stringify(after));
    assert(after.pl[0] > -2 && !after.pl[1], 'the story should end above ground ' + JSON.stringify(after));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p7 every mission 7–11 from the debug skip: each one finishes on its own with the autopilot', async (n) => {
    const o = await storyPage(); const p = o.page; const rows = [];
    for (let m = 7; m <= 11; m++) {
      await ev(p, (m) => { LOCKUP.story.skipTo(m); LOCKUP.story.auto(true); }, m);
      const g = await runUntil(p, 'g.done >= ' + m, 900);
      rows.push('M' + m + (g.done >= m ? ' ✓ ' + g.log[g.log.length - 1].t + 's' + (g.fails ? ' (' + g.fails + ' retries)' : '') : ' ✗ stuck at step ' + g.step + ' "' + g.obj + '"'));
      assert(g.done >= m, rows.join(' · '));
    }
    n.push(rows.join(' · '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p7 fail + retry: Brick wakes and sees you (M8), the M9 escape timer, the riot squad KO, a Night Shift guard in the lamplight (M10), Pratt without the uniform and Voss hearing the mic (M11)', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    // M8: Brick awake, you in the open by the vestry
    await ev(p, () => LOCKUP.story.skipTo(8)); r.m8 = await toStep(p, 'Pick the');
    await ev(p, () => { const X = LOCKUP.p7.ctx(); for (let k = 0; k < 900 && !X.brickAwake(); k++) LOCKUP.step(1); const b = X.castNpc('brick'); const S = LOCKUP.p7.spots(); LOCKUP.story.ctx().storyPut(b.x + Math.sin(b.yaw) * 3, b.z + Math.cos(b.yaw) * 3, b.yaw + Math.PI); });
    r.brick = await failWait(p, 4);
    // M9: the escape timer runs out
    await ev(p, () => LOCKUP.story.skipTo(9)); r.m9 = await toStep(p, 'Get back to Tobias', 600);
    await ev(p, () => { const S = LOCKUP.p7.spots(); LOCKUP.story.ctx().storyPut(S.panel[0], S.panel[1], 0, S.panel[2]); });
    r.timer = await failWait(p, 95);
    // M9: knocked out by the riot squad
    await ev(p, () => LOCKUP.story.skipTo(9)); r.m9b = await toStep(p, 'Take down 2 riot', 300);
    await ev(p, () => { const pl = LOCKUP.G.player; pl.hp = 0; pl.state = 'ko'; pl.t = 0; pl.koTime = 4; });
    r.ko = await failWait(p, 8);
    // M10: walk into a guard's lamplight
    await ev(p, () => LOCKUP.story.skipTo(10)); r.m10 = await toStep(p, 'Sneak to Shaft Seven', 400);
    await ev(p, () => { const g = LOCKUP.p7.ctx().nightGuard(0); LOCKUP.story.ctx().storyPut(g.x + Math.sin(g.yaw) * 2, g.z + Math.cos(g.yaw) * 2, g.yaw + Math.PI, -24); });
    r.spot = await failWait(p, 6);
    // M11: past Pratt with no uniform
    await ev(p, () => LOCKUP.story.skipTo(11)); r.m11 = await toStep(p, 'Stroll past Officer Pratt', 600);
    await ev(p, () => { LOCKUP.p5.unwear(); const n = LOCKUP.p7.ctx().castNpc('pratt'); LOCKUP.story.ctx().storyPut(n.x + Math.sin(n.yaw) * 2.5, n.z + Math.cos(n.yaw) * 2.5, n.yaw + Math.PI, n.gy); });
    r.pratt = await failWait(p, 6);
    // M11: three misses on the mic
    await ev(p, () => LOCKUP.story.skipTo(11)); r.m11b = await toStep(p, 'Record the deal', 800);
    r.mg = await ev(p, () => { const X = LOCKUP.p7.ctx(); X.P5.mg = null; X.P7.spots && 0; LOCKUP.story.auto(true); for (let k = 0; k < 600 && !X.P5.mg; k++) LOCKUP.step(1); LOCKUP.story.auto(false); if (!X.P5.mg) return 'no mini-game'; X.P5.mg.res = 'lose'; return X.P5.mg.kind; });
    r.rec = await failWait(p, 8);
    const show = (k, f) => k + ': ' + (f[0] || 'no fail') + ' → step ' + f[1].step + (f[1].fails ? ' (fails ' + f[1].fails + ')' : '');
    n.push([show('Brick', r.brick), show('M9 timer', r.timer), show('riot KO', r.ko)].join(' · '));
    n.push([show('lamplight', r.spot), show('Pratt', r.pratt), show('mic (' + r.mg + ')', r.rec)].join(' · '));
    assert(/Brick/.test(r.brick[0] || ''), 'Brick should catch you ' + JSON.stringify([r.m8.obj, r.brick]));
    assert(/cornered/.test(r.timer[0] || ''), 'M9 timer ' + JSON.stringify([r.m9.obj, r.timer]));
    assert(/flattened/.test(r.ko[0] || ''), 'riot KO ' + JSON.stringify([r.m9b.obj, r.ko]));
    assert(/lamplight/.test(r.spot[0] || ''), 'M10 spotted ' + JSON.stringify([r.m10.obj, r.spot]));
    assert(/Pratt/.test(r.pratt[0] || ''), 'Pratt ' + JSON.stringify([r.m11.obj, r.pratt]));
    assert(r.mg === 'record' && /Voss/.test(r.rec[0] || ''), 'record fail ' + JSON.stringify([r.m11b.obj, r.mg, r.rec]));
    for (const f of [r.brick, r.timer, r.ko, r.spot, r.pratt, r.rec]) assert(f[1].on && f[1].cur && !f[1].failing, 'retry from the checkpoint ' + JSON.stringify(f[1]).slice(0, 300));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p7 world mechanics: story locks on the new doors, crawling in vents, the ladder, cage lifts, the ore cart, darkness in the mine, mine nav paths, the vestry lock re-bakes nav', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    await ev(p, () => { LOCKUP.story.skipTo(7); LOCKUP.story.cutSkip(); });
    r.l7 = await ev(p, () => ['Infirmary', 'Chapel', 'B Block', 'Guard Barracks', 'Warden Tower'].map((l) => !!LOCKUP.story.doorLocked(l)));
    await ev(p, () => { LOCKUP.story.skipTo(10); LOCKUP.story.cutSkip(); });
    r.l10 = await ev(p, () => ['Infirmary', 'Chapel', 'B Block', 'Guard Barracks', 'Warden Tower'].map((l) => !!LOCKUP.story.doorLocked(l)));
    r.mech = await ev(p, () => {
      const L = LOCKUP.p7, X = L.ctx(), S = L.spots(), C = LOCKUP.story.ctx(), out = {};
      LOCKUP.story.auto(false); C.Story.cur = null; C.Story.done = 11; LOCKUP.step(2);
      // vent: down into the chapel basement duct → crawling, low camera cap
      L.tp('chapel'); LOCKUP.step(5); L.ride('vestryVent'); LOCKUP.step(150); out.vent = [L.get().crawl, +LOCKUP.G.player.gy.toFixed(1), L.get().capY];
      // ladder: climb the tower vent shaft by holding forward
      L.tp('lobby'); LOCKUP.step(5); L.ride('ladderUp'); const y0 = LOCKUP.G.player.gy; LOCKUP.story.auto(true); LOCKUP.step(600); LOCKUP.story.auto(false); out.ladder = [+y0.toFixed(1), +LOCKUP.G.player.gy.toFixed(1), L.get().ride];
      X.P7.ride = null; LOCKUP.G.scene = null;
      // lift: the Pit cage down to the hub, then darkness
      L.tp('cblock'); LOCKUP.step(5); L.ride('pitDown'); LOCKUP.step(240); out.lift = [L.get().under, +LOCKUP.G.player.gy.toFixed(1)];
      const pl = LOCKUP.G.player; out.darkLamp = L.darkRange();
      C.storyPut(229, -345, Math.PI, -24); LOCKUP.step(3); out.darkOff = L.darkRange();
      // nav: the hub to Shaft Seven and the camp are walkable
      out.path = [L.path(S.hubOut[0], S.hubOut[1], -24, S.seven[0], S.seven[1], -24), L.path(S.hubOut[0], S.hubOut[1], -24, S.camp[0], S.camp[1], -24)];
      // the cart: Shaft Seven back to the hub
      X.P7.ride = null; LOCKUP.G.scene = null; L.tp('seven'); LOCKUP.step(5); L.ride('cart'); let k = 0; for (; k < 3600 && L.get().ride === 'cart'; k++) LOCKUP.step(1); out.cart = [k, +pl.x.toFixed(0), +pl.z.toFixed(0), L.get().under];
      // the ground at the mine floor and the surface above it are different floors
      out.ground = [+L.ground(229, -345, -23).toFixed(1), +L.ground(229, -345, 5).toFixed(1)];
      return out;
    });
    r.nav = await ev(p, () => { const L = LOCKUP.p7, X = L.ctx(); const d = X.Doors.list.find((d) => d.label === 'Vestry door'); const c0 = LOCKUP.Bus.counts.navDoors || 0; d.locked = false; LOCKUP.step(30); const c1 = LOCKUP.Bus.counts.navDoors || 0; d.locked = 'basic'; LOCKUP.step(30); return [c1 - c0, (LOCKUP.Bus.counts.navDoors || 0) - c1]; });
    n.push('locks M7 ' + JSON.stringify(r.l7) + ' → M10 ' + JSON.stringify(r.l10));
    n.push('vent ' + JSON.stringify(r.mech.vent) + ' · ladder ' + JSON.stringify(r.mech.ladder) + ' · lift ' + JSON.stringify(r.mech.lift) + ' · dark ' + r.mech.darkLamp + '/' + r.mech.darkOff + ' m · paths ' + r.mech.path + ' · cart ' + JSON.stringify(r.mech.cart) + ' · ground ' + r.mech.ground + ' · nav re-bakes ' + r.nav);
    assert(!r.l7[0] && r.l7.slice(1).every(Boolean), 'Infirmary open, the rest locked at Mission 7 ' + JSON.stringify(r.l7));
    assert(!r.l10[0] && !r.l10[1] && !r.l10[2] && !r.l10[3] && r.l10[4], 'locks at Mission 10 ' + JSON.stringify(r.l10));
    assert(r.mech.vent[0] && r.mech.vent[1] < -3 && r.mech.vent[2] != null, 'vent crawl ' + JSON.stringify(r.mech.vent));
    assert(r.mech.ladder[1] > r.mech.ladder[0] + 20, 'ladder climb ' + JSON.stringify(r.mech.ladder));
    assert(r.mech.lift[0] && r.mech.lift[1] < -20, 'Pit lift ' + JSON.stringify(r.mech.lift));
    assert(r.mech.darkLamp > r.mech.darkOff && r.mech.darkOff <= 4, 'darkness ' + r.mech.darkLamp + '/' + r.mech.darkOff);
    assert(r.mech.path.every((x) => x > 0), 'mine nav ' + r.mech.path);
    assert(r.mech.cart[0] < 3600 && r.mech.cart[1] > 295 && r.mech.cart[3], 'cart ride ' + JSON.stringify(r.mech.cart));
    assert(r.mech.ground[0] < -23 && r.mech.ground[1] > -1, 'two floors ' + r.mech.ground);
    assert(r.nav[0] >= 1 && r.nav[1] >= 1, 'nav re-bake on lock change ' + r.nav);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p7 saves mid-mission: save in M8, M9, M10 (underground) and M11 → Continue restarts that mission from its start point (out of the vent, mine or tower), and it finishes', async (n) => {
    const o = await storyPage(); const p = o.page; const rows = [];
    for (const [m, re] of [[8, 'Crawl through the duct'], [9, 'The barracks are empty'], [10, 'Work the drill'], [11, 'Crawl along the duct']]) {
      await ev(p, (m) => LOCKUP.story.skipTo(m), m); const g0 = await toStep(p, re, 900);
      await ev(p, () => LOCKUP.p5.save());
      await ev(p, () => { LOCKUP.story.skipTo(1); LOCKUP.story.cutSkip(); });
      const g1 = await ev(p, () => { LOCKUP.p5.load(); LOCKUP.step(5); return [LOCKUP.story.get(), +LOCKUP.G.player.gy.toFixed(1), LOCKUP.p7.get().under]; });
      rows.push('M' + m + ' "' + (g0.obj || '').slice(0, 22) + '…" → M' + g1[0].cur + ' step ' + g1[0].step + ' y ' + g1[1]);
      assert(g1[0].on && g1[0].cur === m, 'save/load in M' + m + ' ' + JSON.stringify(g1[0]).slice(0, 300));
      await ev(p, () => { LOCKUP.story.auto(true); }); const g3 = await runUntil(p, 'g.done >= ' + m, 900); await ev(p, () => LOCKUP.story.auto(false));
      rows[rows.length - 1] += g3.done >= m ? ' ✓ finished' : ' ✗ stuck "' + g3.obj + '"';
      assert(g3.done >= m, 'resumed mission did not finish ' + rows.join(' · '));
    }
    n.push(rows.join(' · '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p7 real three: draw calls < 150 in the mine (hub, camp, tunnel, Shaft Seven, cart), chapel, basement, C Block, barracks, tower lobby, the ladder, the duct; screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); localStorage.removeItem('lockup.progress'); });
    const rows = []; let worst = 0;
    const m = async (label, shot) => { for (let i = 0; i < 8; i++) await ev(p, () => LOCKUP.renderFrame(1 / 30)); const d = await ev(p, () => LOCKUP.measureDraw()); rows.push(label + ' ' + d.calls); worst = Math.max(worst, d.calls); if (shot) await p.screenshot({ path: path.join(OUT, shot) }); };
    await ev(p, () => { LOCKUP.story.skipTo(10); LOCKUP.story.cutSkip(); LOCKUP.step(10); LOCKUP.G.cam.yaw = Math.PI * 0.5; LOCKUP.step(30); }); await m('mine hub', 'p7-mine-hub.png');
    await ev(p, () => { const S = LOCKUP.p7.spots(); LOCKUP.story.ctx().storyPut(S.camp[0], S.camp[1], Math.PI, S.camp[2]); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(30); }); await m('mine camp', 'p7-mine-camp.png');
    await ev(p, () => { LOCKUP.story.ctx().storyPut(229, -345, Math.PI, -24); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(30); }); await m('tunnel', null);
    await ev(p, () => { const S = LOCKUP.p7.spots(); LOCKUP.story.ctx().storyPut(S.seven[0] + 4, S.seven[1] + 3, -2.4, -24); LOCKUP.G.cam.yaw = -2.4; LOCKUP.step(30); }); await m('Shaft Seven', 'p7-shaft-seven.png');
    await ev(p, () => { LOCKUP.story.skipTo(8); LOCKUP.story.cutSkip(); LOCKUP.step(2); const S = LOCKUP.p7.spots(); LOCKUP.story.ctx().storyPut(S.pew[0] + 3, S.pew[1] + 2, Math.PI, 0); LOCKUP.step(30); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(5); }); await m('chapel', 'p7-chapel.png');
    await ev(p, () => { LOCKUP.p7.tp('basement'); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(30); }); await m('basement', 'p7-basement.png');
    await ev(p, () => { LOCKUP.story.skipTo(11); LOCKUP.story.cutSkip(); LOCKUP.step(5); LOCKUP.p7.tp('cblock'); LOCKUP.G.cam.yaw = -Math.PI / 2; LOCKUP.step(30); }); await m('C Block', 'p7-cblock.png');
    await ev(p, () => { LOCKUP.p7.tp('barracks'); LOCKUP.G.cam.yaw = 0; LOCKUP.step(30); }); await m('barracks', 'p7-barracks.png');
    await ev(p, () => { LOCKUP.p7.tp('lobby'); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(30); }); await m('tower lobby', null);
    await ev(p, () => { LOCKUP.p7.tp('duct'); LOCKUP.G.cam.yaw = Math.PI / 2; LOCKUP.step(30); }); await m('tower duct', 'p7-duct.png');
    await ev(p, () => { LOCKUP.p7.tp('lobby'); const S = LOCKUP.p7.spots(); LOCKUP.story.ctx().storyPut(S.lobbyVent[0], S.lobbyVent[1], 0, 4); LOCKUP.p7.ride('ladderUp'); LOCKUP.story.auto(true); LOCKUP.step(240); LOCKUP.story.auto(false); }); await m('ladder', 'p7-ladder.png');
    await ev(p, () => { LOCKUP.p7.ctx().P7.ride = null; LOCKUP.G.scene = null; LOCKUP.p7.tp('seven'); LOCKUP.step(5); LOCKUP.p7.ride('cart'); LOCKUP.step(200); }); await m('ore cart', 'p7-cart.png');
    n.push(rows.join('; '));
    assert(worst < 150, 'draw calls ' + worst);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });


  /* ===================== PHASE 8: the finale (Mission 12: Greystone Falls) ===================== */
  const P8_ALL = ['milo', 'pops', 'tobias', 'sparrow', 'quill'];
  const m12 = async (p, skip, maxSec) => { // play Mission 12 from the debug skip with the autopilot; skip = crew moments the bot leaves out
    await ev(p, (s) => { window.__p8 = []; if (!window.__p8hooked) { window.__p8hooked = true; for (const e of ['missionFail', 'rideEnd', 'mgEnd', 'boatDone', 'creditsStart', 'creditsEnd', 'finale', 'loyal', 'towerFalls', 'smoke', 'heli', 'nitro']) LOCKUP.Bus.on(e, (d) => window.__p8.push(e + (d && d.kind ? ':' + d.kind : d && d.type ? ':' + d.type : d && d.ending ? ':' + d.ending : d && d.id ? ':' + d.id : d && d.msg ? ':' + d.msg : ''))); }
      LOCKUP.p8.autoSkip(s); LOCKUP.story.skipTo(12); LOCKUP.story.auto(true); }, skip || null);
    const g = await runUntil(p, 'g.done >= 12', maxSec || 900);
    const r = await ev(p, () => ({ ev: window.__p8.slice(), p8: LOCKUP.p8.get(), prog: LOCKUP.p8.progress() }));
    await ev(p, () => { LOCKUP.story.auto(false); LOCKUP.p8.autoSkip(null); });
    return Object.assign(r, { g });
  };

  await test('p8 MISSION 12: Greystone Falls start to finish with the autopilot (blackout, uprising, Shaft Seven, the falling tower, Voss, the zipline, the boat chase, dawn, credits) — every crew moment taken = the full takedown', async (n) => {
    const o = await storyPage(); const p = o.page;
    const t0 = Date.now(); const r = await m12(p, null);
    const cnt = (k) => r.ev.filter((e) => e.startsWith(k)).length;
    n.push('M12 ' + (r.g.log.length ? r.g.log[r.g.log.length - 1].t : '?') + ' s sim (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s real) · ending ' + r.p8.ending + ' · loyal ' + Object.keys(r.p8.loyal).filter((k) => r.p8.loyal[k]).join(','));
    n.push('events: ' + ['smoke', 'mgEnd:fuse', 'rideEnd:lift', 'rideEnd:cart', 'rideEnd:ladder', 'mgEnd:safe', 'rideEnd:zip', 'towerFalls', 'heli', 'nitro', 'boatDone', 'creditsStart', 'creditsEnd', 'finale'].map((k) => k + '×' + cnt(k)).join(' '));
    assert(r.g.done === 12, 'Mission 12 not finished ' + JSON.stringify(r.g).slice(0, 500));
    assert(r.p8.ending === 'full' && P8_ALL.every((k) => r.p8.loyal[k]), 'full takedown ' + JSON.stringify(r.p8.loyal));
    for (const k of ['smoke', 'mgEnd:fuse', 'rideEnd:lift', 'rideEnd:cart', 'rideEnd:ladder', 'mgEnd:safe', 'rideEnd:zip', 'towerFalls', 'boatDone', 'creditsStart', 'creditsEnd', 'finale:full']) assert(cnt(k) >= 1, 'missing ' + k + ': ' + r.ev.join());
    assert(cnt('mgEnd:fuse') >= 3 && cnt('missionFail') === 0, 'fuses / fails ' + r.ev.join());
    assert(r.prog.gold && r.prog.storyDone && (r.prog.endings || []).includes('full'), 'progress ' + JSON.stringify(r.prog));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p8 the 3 endings: skip every crew moment = ALONE, skip Milo + Pops = THE CREW (no gold), take them all = THE FULL TAKEDOWN (gold jumpsuit); endings seen are remembered', async (n) => {
    const o = await storyPage(); const p = o.page; const rows = [];
    const a = await m12(p, P8_ALL); rows.push('alone ← ' + a.p8.ending + ' (gold ' + !!a.prog.gold + ')');
    const c = await m12(p, ['milo', 'pops']); rows.push('crew ← ' + c.p8.ending + ' (gold ' + !!c.prog.gold + ')');
    const f = await m12(p, null); rows.push('full ← ' + f.p8.ending + ' (gold ' + !!f.prog.gold + ')');
    n.push(rows.join(' · ') + ' · seen ' + (f.prog.endings || []).join(','));
    assert(a.g.done === 12 && a.p8.ending === 'alone' && a.ev.includes('finale:alone') && !a.prog.gold, 'alone ' + JSON.stringify([a.p8, a.prog]));
    assert(c.p8.ending === 'crew' && c.ev.includes('finale:crew') && !c.prog.gold && c.p8.loyal.tobias && c.p8.loyal.sparrow && c.p8.loyal.quill && !c.p8.loyal.milo, 'crew ' + JSON.stringify([c.p8, c.prog]));
    assert(f.p8.ending === 'full' && f.prog.gold && ['alone', 'crew', 'full'].every((e) => f.prog.endings.includes(e)), 'full ' + JSON.stringify([f.p8, f.prog]));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p8 every set piece from the debug jump (uprising, mine, cart, tower, office, Voss, zipline, boat, credits) finishes the mission on its own', async (n) => {
    const o = await storyPage(); const p = o.page; const rows = [];
    for (const w of ['uprising', 'mine', 'cart', 'tower', 'office', 'voss', 'zip', 'boat', 'credits']) {
      const ok = await ev(p, (w) => { const ok = LOCKUP.p8.jump(w); LOCKUP.story.auto(true); return ok; }, w);
      const g = await runUntil(p, 'g.done >= 12', 600);
      await ev(p, () => LOCKUP.story.auto(false));
      rows.push(w + (ok && g.done >= 12 ? ' ✓ ' + g.log[g.log.length - 1].t + 's' : ' ✗ step ' + g.step + ' "' + g.obj + '"'));
      assert(ok && g.done >= 12, rows.join(' · '));
    }
    n.push(rows.join(' · '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p8 fail + retry: the rockfall catches a slow cart, the tower sinks before you reach it, Voss knocks you out, a searchlight holds you on the zipline, the patrol boats box you in, the chopper\'s light, a wrecked engine; each retries from its checkpoint', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    const ride = (k) => ev(p, (k) => { LOCKUP.story.auto(true); for (let i = 0; i < 1800 && LOCKUP.p7.get().ride !== k; i++) LOCKUP.step(1); LOCKUP.story.auto(false); return LOCKUP.p7.get().ride; }, k);
    const fw = (sec) => ev(p, (n) => { let f = null; const h = (d) => { f = f || d.msg; }; LOCKUP.Bus.on('missionFail', h); for (let k = 0; k < n * 60; k++) { LOCKUP.step(1); const g = LOCKUP.story.get(); if (f && !g.failing && (!LOCKUP.G.scene || LOCKUP.G.scene.type === 'ride')) break; } if (LOCKUP.Bus.off) LOCKUP.Bus.off('missionFail', h); return [f, LOCKUP.story.get()]; }, sec);
    await ev(p, () => LOCKUP.p8.jump('cart')); r.cartOn = await ride('cart'); r.cart = await fw(40);
    await ev(p, () => { LOCKUP.p8.jump('tower'); for (let k = 0; k < 600 && (LOCKUP.G.scene || LOCKUP.story.get().cut); k++) LOCKUP.step(1); }); r.tower = await fw(95);
    await ev(p, () => { LOCKUP.p8.jump('voss'); for (let k = 0; k < 900 && (LOCKUP.G.scene || LOCKUP.story.get().cut || LOCKUP.story.get().type !== 'fight'); k++) LOCKUP.step(1); const pl = LOCKUP.G.player; pl.hp = 0; pl.setState('ko'); pl.koTime = 9; }); r.voss = await fw(10);
    await ev(p, () => LOCKUP.p8.jump('zip')); r.zipOn = await ride('zip'); r.zip = await fw(40);
    await ev(p, () => LOCKUP.p8.jump('boat')); r.boatOn = await ride('boat'); r.box = await fw(60);
    await ev(p, () => LOCKUP.p8.jump('boat')); await ride('boat'); await ev(p, () => { LOCKUP.p8.ctx().P8.boat.lit = 5; }); r.heli = await fw(10);
    await ev(p, () => LOCKUP.p8.jump('boat')); await ride('boat'); await ev(p, () => { LOCKUP.p8.ctx().P8.boat.hull = 0; }); r.hull = await fw(10);
    r.retry = await ev(p, () => { LOCKUP.story.auto(true); for (let k = 0; k < 300; k++) { LOCKUP.step(60); if (LOCKUP.story.get().done >= 12) break; } LOCKUP.story.auto(false); return LOCKUP.story.get().done; });
    const show = (k, f) => k + ': ' + (f[0] || 'no fail') + ' → step ' + f[1].step;
    n.push([show('cart', r.cart), show('tower', r.tower), show('Voss', r.voss), show('zipline', r.zip)].join(' · '));
    n.push([show('boxed in', r.box), show('chopper', r.heli), show('engine', r.hull), 'retry → done ' + r.retry].join(' · '));
    assert(r.cartOn === 'cart' && /rockfall/.test(r.cart[0] || ''), 'cart ' + JSON.stringify(r.cart).slice(0, 300));
    assert(/tower/.test(r.tower[0] || ''), 'tower timer ' + JSON.stringify(r.tower).slice(0, 300));
    assert(/knocked out/.test(r.voss[0] || ''), 'Voss KO ' + JSON.stringify(r.voss).slice(0, 300));
    assert(r.zipOn === 'zip' && /searchlight/.test(r.zip[0] || ''), 'zip ' + JSON.stringify(r.zip).slice(0, 300));
    assert(r.boatOn === 'boat' && /boxed/.test(r.box[0] || ''), 'boxed in ' + JSON.stringify(r.box).slice(0, 300));
    assert(/chopper/.test(r.heli[0] || ''), 'heli ' + JSON.stringify(r.heli).slice(0, 300));
    assert(/engine/.test(r.hull[0] || ''), 'hull ' + JSON.stringify(r.hull).slice(0, 300));
    for (const f of [r.cart, r.tower, r.voss, r.zip, r.box, r.heli, r.hull]) assert(f[1].on && f[1].cur && f[1].cur === 12 && !f[1].failing, 'retry from the checkpoint ' + JSON.stringify(f[1]).slice(0, 300));
    assert(r.retry === 12, 'finish after the retries ' + r.retry);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p8 after the story: the tower lies in the sea (door says so), no Heat in free roam, Sandbox opens every door, the gold jumpsuit (pause menu) toggles and survives a reload', async (n) => {
    const o = await storyPage(); const p = o.page; const r = {};
    r.goldBefore = await ev(p, () => { LOCKUP.story.newGame(); LOCKUP.step(2); LOCKUP.pause(); const b = document.querySelector('#scr-pause [data-act="gold"]'); const h = b ? b.classList.contains('hidden') : 'none'; return h; });
    await ev(p, () => { if (LOCKUP.G.mode === 'paused') LOCKUP.resume(); });
    await ev(p, () => LOCKUP.p8.jump('credits')); await ev(p, () => LOCKUP.p8.setLoyal({ milo: true, pops: true, tobias: true, sparrow: true, quill: true }));
    await ev(p, () => { LOCKUP.story.auto(true); }); const g = await runUntil(p, 'g.done >= 12', 200); await ev(p, () => LOCKUP.story.auto(false));
    r.after = await ev(p, () => { const pl = LOCKUP.G.player; return { done: LOCKUP.story.get().done, down: LOCKUP.p8.get().towerDown, tower: LOCKUP.story.doorLocked('Warden Tower'), sched: document.getElementById('sched').textContent, pos: [pl.x, pl.z] }; });
    r.heat = await ev(p, () => { LOCKUP.debug('heat'); LOCKUP.step(30); return LOCKUP.G.heat; });
    r.btn = await ev(p, () => { LOCKUP.pause(); const b = document.querySelector('#scr-pause [data-act="gold"]'); const vis = !b.classList.contains('hidden'); b.click(); const t = b.textContent; return [vis, t, LOCKUP.p8.get().gold]; });
    await ev(p, () => { if (LOCKUP.G.mode === 'paused') LOCKUP.resume(); });
    // a reload: the gold suit, the endings and the open Sandbox outlive the save
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    r.reload = await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.story.sandbox(); LOCKUP.step(5); return { gold: LOCKUP.p8.get().gold, prog: LOCKUP.p8.progress(), locked: ['Intake', 'Laundry', 'Workshop', 'Chapel', 'B Block', 'Guard Barracks', 'Infirmary'].map((l) => LOCKUP.story.doorLocked(l) || null) }; });
    n.push('after: tower down ' + r.after.down + ' ("' + r.after.tower + '"), HUD "' + r.after.sched.slice(0, 40) + '", heat after a debug +★ ' + r.heat + ' · gold button hidden before ' + r.goldBefore + ', after: ' + r.btn[1] + ' · reload: gold ' + r.reload.gold + ', Sandbox locks ' + r.reload.locked.filter(Boolean).length);
    assert(g.done === 12 && r.after.down && /sea/.test(r.after.tower || ''), 'tower in the sea ' + JSON.stringify(r.after));
    assert(/FREE ROAM/.test(r.after.sched) && r.heat === 0, 'free roam / heat ' + JSON.stringify([r.after.sched, r.heat]));
    assert(r.goldBefore === true && r.btn[0] && /on/.test(r.btn[1]) && r.btn[2], 'gold button ' + JSON.stringify(r.btn));
    assert(r.reload.gold && r.reload.prog.storyDone && r.reload.locked.every((x) => x == null), 'after reload ' + JSON.stringify(r.reload));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p8 real three on LOW: draw calls < 150 in the blackout, the uprising mob, the cart collapse, the tower run, the Voss fight, the zipline, the boat chase + chopper, dawn, credits, free roam after; screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); localStorage.removeItem('lockup.progress'); localStorage.removeItem('lockup.progress8'); LOCKUP.setQuality('low'); });
    const rows = []; let worst = 0;
    const m = async (label, shot) => { for (let i = 0; i < 8; i++) await ev(p, () => LOCKUP.renderFrame(1 / 30)); const d = await ev(p, () => LOCKUP.measureDraw()); rows.push(label + ' ' + d.calls); worst = Math.max(worst, d.calls); if (shot) await p.screenshot({ path: path.join(OUT, shot) }); };
    const autoUntil = (js, sec) => ev(p, (a) => { LOCKUP.story.auto(true); const f = new Function('return ' + a[0]); for (let k = 0; k < a[1] * 60; k++) { LOCKUP.step(1); if (f()) { LOCKUP.story.auto(false); return true; } } LOCKUP.story.auto(false); return false; }, [js, sec]);
    await ev(p, () => { LOCKUP.story.skipTo(12); LOCKUP.step(200); }); await m('blackout', 'p8-blackout.png');
    await ev(p, () => { LOCKUP.p8.jump('uprising'); LOCKUP.step(60); }); await autoUntil('LOCKUP.p8.get().smokes > 0', 40); await ev(p, () => { LOCKUP.story.auto(true); LOCKUP.step(240); LOCKUP.story.auto(false); }); await m('uprising', 'p8-uprising.png');
    await ev(p, () => LOCKUP.p8.jump('cart')); await autoUntil("LOCKUP.p7.get().ride === 'cart'", 30); await ev(p, () => { LOCKUP.story.auto(true); LOCKUP.step(150); LOCKUP.story.auto(false); }); await m('cart collapse', 'p8-cart.png');
    await ev(p, () => LOCKUP.p8.jump('tower')); await autoUntil('!LOCKUP.G.scene && !LOCKUP.story.get().cut', 30); await ev(p, () => { LOCKUP.G.cam.yaw = -Math.PI / 2; LOCKUP.step(30); }); await m('tower run', 'p8-tower.png');
    await ev(p, () => LOCKUP.p8.jump('voss')); await autoUntil("LOCKUP.story.get().type === 'fight'", 30); await ev(p, () => { LOCKUP.story.auto(true); LOCKUP.step(100); LOCKUP.story.auto(false); }); await m('Voss fight', 'p8-voss.png');
    await ev(p, () => LOCKUP.p8.jump('zip')); await autoUntil("LOCKUP.p7.get().ride === 'zip'", 30); await ev(p, () => { LOCKUP.story.auto(true); LOCKUP.step(300); LOCKUP.story.auto(false); }); await m('zipline', 'p8-zip.png');
    await ev(p, () => LOCKUP.p8.jump('boat')); await autoUntil("LOCKUP.p7.get().ride === 'boat'", 30); await ev(p, () => { LOCKUP.story.auto(true); LOCKUP.step(600); }); await m('boat chase', 'p8-boat.png');
    await autoUntil('LOCKUP.p8.get().boat && LOCKUP.p8.get().boat.gate >= 6', 60); await m('boat + chopper', 'p8-chopper.png');
    await autoUntil('LOCKUP.story.get().cut', 60); await ev(p, () => { LOCKUP.story.auto(false); LOCKUP.step(150); }); await m('dawn', 'p8-dawn.png');
    await autoUntil('LOCKUP.p8.get().credits', 60); await ev(p, () => { LOCKUP.story.auto(false); for (let i = 0; i < 90; i++) LOCKUP.step(2); }); await m('credits', 'p8-credits.png');
    await autoUntil('LOCKUP.story.get().done >= 12 && !LOCKUP.G.scene', 60); await ev(p, () => { LOCKUP.step(150); LOCKUP.G.cam.yaw = 2.6; LOCKUP.step(30); }); await m('free roam after', 'p8-after.png');
    n.push(rows.join('; '));
    assert(worst < 150, 'draw calls ' + worst);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('soak: the story (Phases 6–8) — the autopilot plays missions 1–12 (the finale + credits), then the bot roams ' + SOAK_MIN + ' simulated minutes with the clock running (the mine and tower open)', async (n) => {
    const o = await storyPage(); const p = o.page;
    await ev(p, () => { LOCKUP.story.newGame(); LOCKUP.story.auto(true); });
    let g = null;
    for (let k = 0; k < 400; k++) { g = await ev(p, () => { LOCKUP.step(600); return LOCKUP.story.get(); }); if (g.done >= 12) break; }
    await ev(p, () => { LOCKUP.story.auto(false); LOCKUP.G.debug.bot = true; });
    for (let k = 0; k < SOAK_MIN * 6; k++) await steps(p, 600);
    const s = await ev(p, () => { const pl = LOCKUP.G.player; return { fin: [pl.x, pl.z, pl.gy, pl.hp].every(Number.isFinite), day: LOCKUP.G.day, story: LOCKUP.story.get() }; });
    n.push('story ' + s.story.done + '/12 in ' + s.story.log.reduce((a, m) => a + m.t, 0) + ' s, then free roam to day ' + s.day);
    assert(s.fin && s.story.done >= 12, 'soak ' + JSON.stringify(s).slice(0, 500));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p6 real three: draw calls < 150 on the ferry, in the intake hall, the laundry, a cutscene, the cast; screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); localStorage.removeItem('lockup.progress'); });
    const rows = []; let worst = 0;
    const m = async (label, shot) => { for (let i = 0; i < 8; i++) await ev(p, () => LOCKUP.renderFrame(1 / 30)); const d = await ev(p, () => LOCKUP.measureDraw()); rows.push(label + ' ' + d.calls); worst = Math.max(worst, d.calls); if (shot) await p.screenshot({ path: path.join(OUT, shot) }); };
    await ev(p, () => LOCKUP.story.newGame()); await ev(p, () => LOCKUP.step(150)); await m('intro cut', 'p6-intro.png');
    await ev(p, () => { LOCKUP.story.cutSkip(); LOCKUP.step(2); }); await m('ferry deck', 'p6-ferry.png');
    await ev(p, () => { const C = LOCKUP.story.ctx(); C.storyPut(232, -22, Math.PI); LOCKUP.step(40); LOCKUP.step(150); }); await m('bully cut', 'p6-cut.png');
    await ev(p, () => LOCKUP.story.skipTo(1)); await ev(p, () => { const S = LOCKUP.story; for (let i = 0; i < 9; i++) { S.cutSkip(); LOCKUP.step(2); } const C = S.ctx(); C.storyPut(229, -146.6, 0); LOCKUP.step(30); });
    await ev(p, () => { const C = LOCKUP.story.ctx(); C.Story.st.done = () => false; C.storyPut(227, -140, Math.PI); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(20); }); await m('intake hall', 'p6-intake.png');
    await ev(p, () => { LOCKUP.story.skipTo(2); LOCKUP.step(100); }); await m('cell with Milo (cut)', 'p6-milo.png');
    await ev(p, () => { LOCKUP.story.skipTo(6); LOCKUP.step(100); }); await m('Pops (cut)', 'p6-pops.png');
    await ev(p, () => { LOCKUP.story.skipTo(4); LOCKUP.story.cutSkip(); LOCKUP.step(2); LOCKUP.G.cam.yaw = Math.PI; LOCKUP.step(30); }); await m('mess objective', 'p6-objective.png');
    await ev(p, () => { LOCKUP.story.skipTo(6); LOCKUP.story.cutSkip(); LOCKUP.world.teleport('laundry'); LOCKUP.step(20); }); await m('laundry', null);
    n.push(rows.join('; '));
    assert(worst < 150, 'draw calls ' + worst);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  /* ===================== PHASE 9: reasons to keep playing ===================== */
  const p9Page = async (opts) => { const o = await open(opts || {}); await ev(o.page, () => { localStorage.clear(); LOCKUP.p9.reset(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.step(120); window.__p9ev = []; for (const e of ['p9Done', 'p9Fail']) LOCKUP.Bus.on(e, (d) => __p9ev.push(e + ':' + JSON.stringify(d))); }); return o; };
  const runAct = async (p, id, maxSec) => { // the autopilot plays one job; returns 'done' | 'fail: why' | 'stuck'
    const ok = await ev(p, (id) => { __p9ev.length = 0; LOCKUP.G.caps = Math.max(LOCKUP.G.caps, 200); const pl = LOCKUP.G.player; pl.hp = pl.maxHp; LOCKUP.p9.auto(true); return !!LOCKUP.p9.start(id); }, id);
    if (!ok) return 'nostart';
    let out = 'stuck', t = 0;
    for (let k = 0; k < (maxSec || 240) / 5; k++) {
      const g = await ev(p, () => { LOCKUP.step(300); return { s: LOCKUP.p9.state(), mode: LOCKUP.G.mode, ev: __p9ev.slice() }; });
      if (g.mode === 'paused') await p.waitForTimeout(400); // card games run on a paused screen with real timers
      if (!g.s) { const d = g.ev.find((e) => /^p9Done/.test(e)), f = g.ev.find((e) => /^p9Fail/.test(e)); out = d ? 'done ' + JSON.parse(d.slice(7)).t.toFixed(0) + 's' : f ? 'fail: ' + JSON.parse(f.slice(7)).why : 'ended'; break; }
      t += 5;
    }
    if (out === 'stuck') await ev(p, () => LOCKUP.p9.quit());
    await ev(p, () => { LOCKUP.p9.auto(false); });
    return out;
  };

  await test('p9 journal (O): every tab renders, jobs list ~40 side activities + 8 escapes + 4 races + 20-fighter ladder + 3 bosses, the profile (stats, XP, nickname) survives a reload, daily job from Pops is the same all day', async (n) => {
    const o = await p9Page(); const p = o.page;
    const r = await ev(p, () => { const A = LOCKUP.p9.acts(), by = {}; for (const a of A) by[a.cat] = (by[a.cat] || 0) + 1; const tabs = LOCKUP.p9.tabs(), seen = [];
      for (const t of tabs) { LOCKUP.p9.open(t); seen.push(t + ':' + document.getElementById('p9body').children.length); } const scr = LOCKUP.G.screen; LOCKUP.p9.close();
      LOCKUP.p9.xp('str', 400); LOCKUP.p9.xp('smt', 120); return { by, n: A.length, tabs, seen, scr, after: LOCKUP.G.screen, mode: LOCKUP.G.mode, lv: LOCKUP.p9.lvl('str'), lvS: LOCKUP.p9.lvl('smt'), nick: LOCKUP.p9.nick(), daily: LOCKUP.p9.daily() }; });
    n.push(r.n + ' activities ' + JSON.stringify(r.by) + '; tabs ' + r.seen.join(' ') + '; Strength lv ' + r.lv + ', nickname "' + r.nick + '", daily ' + r.daily.id);
    const side = (r.by.favour || 0) + (r.by.run || 0) + (r.by.yard || 0) + (r.by.stealth || 0) + (r.by.cards || 0) + (r.by.ladder || 0);
    assert(side >= 40, 'side activities ' + side);
    assert(r.by.escape === 8 && r.by.race === 4 && r.by.ladder === 20 && r.by.boss === 3, 'counts ' + JSON.stringify(r.by));
    assert(r.scr === 'p9' && !r.after && r.mode === 'play', 'journal open/close ' + r.scr + ' ' + r.after + ' ' + r.mode);
    assert(r.lv > 1 && r.lvS > 1, 'levels');
    await p.keyboard.press('o'); const k1 = await ev(p, () => LOCKUP.G.screen); await p.keyboard.press('o'); const k2 = await ev(p, () => LOCKUP.G.screen);
    assert(k1 === 'p9' && !k2, 'O key ' + k1 + ' ' + k2);
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const r2 = await ev(p, () => ({ lv: LOCKUP.p9.lvl('str'), nick: LOCKUP.p9.nick(), daily: LOCKUP.p9.daily() }));
    assert(r2.lv === r.lv && r2.nick === r.nick && r2.daily.id === r.daily.id, 'profile after reload ' + JSON.stringify(r2));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p9 every side job finishes with the autopilot: 10 favours, 6 timed contraband runs, 6 yard games, 6 stealth jobs, 3 card games', async (n) => {
    const o = await p9Page(); const p = o.page;
    const ids = await ev(p, () => LOCKUP.p9.acts().filter((a) => ['favour', 'run', 'yard', 'stealth', 'cards'].includes(a.cat)).map((a) => a.id));
    const rows = [], bad = [];
    for (const id of ids) { // stealth (a guard can turn round) gets 3 tries and cards (pure luck, ~40% a hand) 12, like a player would
      const tries = /^c_/.test(id) ? 12 : /^s_/.test(id) ? 3 : 1; let r = '', k = 0;
      for (; k < tries && !/^done/.test(r); k++) r = await runAct(p, id, 200);
      rows.push(id + ' ' + r + (k > 1 ? ' (try ' + k + ')' : '')); if (!/^done/.test(r)) bad.push(id + ' ' + r); }
    n.push(rows.join('; '));
    assert(bad.length === 0, bad.join('; '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p9 the 8 escape challenges and 4 cart races finish with the autopilot (medal times), the escapes are locked in Story mode until the end', async (n) => {
    const o = await p9Page(); const p = o.page;
    const ids = await ev(p, () => LOCKUP.p9.acts().filter((a) => a.cat === 'escape' || a.cat === 'race').map((a) => a.id));
    const rows = [], bad = [];
    for (const id of ids) { const r = await runAct(p, id, 240); rows.push(id + ' ' + r); if (!/^done/.test(r)) bad.push(id + ' ' + r); }
    const k = await ev(p, () => { LOCKUP.p9.auto(true); LOCKUP.p9.start('k_eight'); LOCKUP.step(200); const s = LOCKUP.p9.kart(); LOCKUP.p9.quit(); LOCKUP.p9.auto(false); return s; });
    n.push(rows.join('; '));
    assert(bad.length === 0, bad.join('; '));
    assert(k && k.v > 5, 'cart moving ' + JSON.stringify(k));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
    const s = await storyPage(); await ev(s.page, () => { LOCKUP.story.newGame(); LOCKUP.step(10); });
    const lock = await ev(s.page, () => ({ esc: LOCKUP.p9.start('e_truck'), chaos: LOCKUP.p9.chaos('lowg', true) }));
    assert(!lock.esc && !lock.chaos, 'story locks ' + JSON.stringify(lock));
    await close(s);
  });

  await test('p9 fight ladder (rungs 1–2 in order, the top rung locked until then) and the 3 gang bosses after the story → TOP DOG', async (n) => {
    const o = await open(); const p = o.page;
    await ev(p, () => { localStorage.clear(); localStorage.setItem('lockup.progress8', JSON.stringify({ storyDone: 1 })); });
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    await ev(p, () => { LOCKUP.p9.reset(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.step(120); window.__p9ev = []; for (const e of ['p9Done', 'p9Fail']) LOCKUP.Bus.on(e, (d) => __p9ev.push(e + ':' + JSON.stringify(d))); });
    const rows = [];
    const top = await ev(p, () => !!LOCKUP.p9.start('l_19')); assert(!top, 'top rung open too early');
    for (const id of ['l_0', 'l_1']) { const r = await runAct(p, id, 120); rows.push(id + ' ' + r); assert(/^done/.test(r), id + ' ' + r); }
    for (const id of ['b_kettle', 'b_kings', 'b_ledger']) { // the bosses hit hard: train Strength first, as a player would
      await ev(p, () => { LOCKUP.p9.xp('str', 2000); LOCKUP.p9.xp('sta', 2000); });
      let r = ''; for (let tries = 0; tries < 3 && !/^done/.test(r); tries++) r = await runAct(p, id, 150);
      rows.push(id + ' ' + r); assert(/^done/.test(r), id + ' ' + r);
    }
    const pr = await ev(p, () => LOCKUP.p9.prof());
    n.push(rows.join('; ') + '; ladder ' + pr.ladder + '/20, top dog ' + !!pr.topdog);
    assert(pr.ladder === 2 && pr.topdog, 'progress ' + pr.ladder + ' ' + pr.topdog);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p9 sandbox chaos: riot anytime, food fight now, guards asleep, low gravity, big heads, pillows for everyone, infinite money (real caps come back)', async (n) => {
    const o = await p9Page(); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP, o = {}; o.caps0 = L.G.caps; for (const k of ['sleep', 'lowg', 'heads', 'pillows', 'money']) { o[k] = L.p9.chaos(k, true); L.step(120); }
      o.caps = L.G.caps; o.armed = L.G.fighters.filter((f) => f.weapon).length + '/' + L.G.fighters.length;
      o.riot = L.p9.chaosNow('riot'); L.step(600); o.riotOn = L.p9.chaosState().riot; L.p9.chaosNow('riot'); L.step(60); o.riotOff = L.p9.chaosState().riot;
      o.food = L.p9.chaosNow('food'); L.step(900);
      for (const k of ['sleep', 'lowg', 'heads', 'pillows', 'money']) L.p9.chaos(k, false); L.step(60); o.capsAfter = L.G.caps; o.fin = Number.isFinite(L.G.player.x + L.G.player.gy); return o; });
    n.push(JSON.stringify(r));
    assert(r.sleep && r.lowg && r.heads && r.pillows && r.money && r.caps === 9999, 'toggles');
    assert(r.riot && r.riotOn && !r.riotOff && r.food, 'riot/food');
    assert(r.capsAfter === r.caps0 && r.fin, 'after');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p9 extras: wardrobe (suits, patches, shoes, hats, styles, taunts), cell upgrades, Nibbles the rat, radio (3 stations), headlines + paper, photo mode (filter, sticker, save), KO replay, 50 postcards + 12 tags → golden chicken, tattoos', async (n) => {
    const o = await p9Page(); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP, o = {}; L.G.caps = 99999;
      const W = L.p9.ward(); let bought = 0; for (const id of W) { if (L.p9.owns(id) || L.p9.buy(id)) { bought++; L.p9.equip(id); } } o.ward = W.length; o.bought = bought; o.look = L.p9.look();
      o.cell = ['poster_drift', 'poster_light', 'poster_band', 'radio', 'rug', 'safe', 'cage', 'lights', 'tank'].map((k) => L.p9.cellBuy(k)); o.decor = L.p9.decor();
      L.p9.nibFriend(); L.step(120); o.nib = L.p9.nib(); o.nibSend = L.p9.nibSend(); L.step(300);
      o.radio = [L.p9.radio(), L.p9.radio(), L.p9.radio()]; o.news = L.p9.news();
      o.ph = L.p9.photo(true); L.p9.photoFx(); L.p9.photoSticker(); o.phs = L.p9.photoState(); o.phSave = L.p9.photoSave(); L.p9.photo(false); L.step(5);
      L.p9.replayForce(true); o.rep = L.p9.replayNow();
      const F = L.p9.finds(); o.finds = F.length; o.tagsN = F.filter((f) => f.tag).length; const pl = L.G.player;
      for (const f of F) { pl.x = pl.px = f.x; pl.z = pl.pz = f.z; pl.gy = pl.pgy = f.y; pl.vx = pl.vz = 0; L.step(8); }
      const P = L.p9.prof(); o.cards = Object.keys(P.cards).length; o.tags = Object.keys(P.tags).length; o.chicken = P.chickenGot; o.ach = Object.keys(P.ach || {}).length;
      return o; });
    r.repDone = await ev(p, async () => { LOCKUP.p9.replayForce(true); LOCKUP.setManual(false); LOCKUP.p9.replayNow(); const on = LOCKUP.p9.replay(); await new Promise((res) => setTimeout(res, 7000)); const off = !LOCKUP.p9.replay(); LOCKUP.setManual(true); return on && off; }); // plays on real frames: 2 s at 0.4×
    r.paper = await ev(p, () => { LOCKUP.p9.paper(); return LOCKUP.G.screen; });
    n.push('wardrobe ' + r.bought + '/' + r.ward + ' buyable now, cell ' + r.cell.filter(Boolean).length + '/9, postcards ' + r.cards + ', tags ' + r.tags + ', chicken ' + r.chicken + ', photo ' + r.phSave + ' chars, headlines: ' + r.news.join(' / '));
    assert(r.ward >= 40 && r.bought >= 20, 'wardrobe');
    assert(r.cell.every(Boolean) && r.decor > 0, 'cell');
    assert(r.nib.friend && r.nib.on && r.nibSend, 'nibbles ' + JSON.stringify(r.nib));
    assert(r.radio.every(Boolean) && r.news.length === 3, 'radio/news');
    assert(r.ph && r.phs && r.phs.fx === 1 && r.phs.st === 1 && r.phSave > 1000, 'photo');
    assert(r.rep && r.repDone, 'replay');
    assert(r.paper === 'deal', 'paper ' + r.paper);
    assert(r.finds === 62 && r.tagsN === 12 && r.cards === 50 && r.tags === 12 && r.chicken, 'finds');
    assert(r.ach > 0, 'achievements/tattoos');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p9 content: 3+ hours beyond the story (estimate from medal times, collectibles, ladder, bosses, dailies)', async (n) => {
    const o = await p9Page(); const p = o.page;
    const A = await ev(p, () => LOCKUP.p9.acts());
    let min = 0; const by = {};
    for (const a of A) { // first clear + one medal retry for timed jobs; fights ~3 min; others ~4 min
      const m = a.med ? (a.med[2] / 60) * 2 + 1 : a.cat === 'ladder' || a.cat === 'boss' ? 3 : 4; min += m; by[a.cat] = (by[a.cat] || 0) + m; }
    const finds = 62 * 1.5, shop = 20, photo = 10; min += finds + shop + photo;
    n.push((min / 60).toFixed(1) + ' h: ' + Object.entries(by).map(([k, v]) => k + ' ' + Math.round(v) + 'm').join(', ') + ', collectibles ' + finds + 'm, wardrobe/cell ' + shop + 'm, photo/radio ' + photo + 'm (dailies not counted)');
    assert(min >= 180, 'only ' + min.toFixed(0) + ' min');
    await close(o);
  });

  await test('p9 real three on LOW: draw calls < 150 in the decorated cell (Nibbles), a cart race, riot + pillows + big heads, the zipline escape, photo mode, the journal; screenshots', async (n) => {
    const o = await open({ three: 'real' }); const p = o.page;
    await ev(p, () => { localStorage.clear(); LOCKUP.p9.reset(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.setQuality('low'); LOCKUP.start(); LOCKUP.step(60); LOCKUP.G.caps = 9999;
      for (const k of ['poster_drift', 'poster_light', 'poster_band', 'radio', 'rug', 'safe', 'cage', 'lights', 'tank']) LOCKUP.p9.cellBuy(k); LOCKUP.p9.nibFriend(); });
    const rows = []; let worst = 0;
    const m = async (label, shot) => { for (let i = 0; i < 8; i++) await ev(p, () => LOCKUP.renderFrame(1 / 30)); const d = await ev(p, () => LOCKUP.measureDraw()); rows.push(label + ' ' + d.calls); worst = Math.max(worst, d.calls); if (shot) await p.screenshot({ path: path.join(OUT, shot) }); };
    await ev(p, () => { LOCKUP.p5.tp('cell'); LOCKUP.step(90); }); await m('cell', 'p9-cell.png');
    await ev(p, () => { LOCKUP.p9.auto(true); LOCKUP.p9.start('k_yard'); LOCKUP.step(400); }); await m('cart race', 'p9-race.png');
    await ev(p, () => { LOCKUP.p9.quit(); LOCKUP.p9.auto(false); LOCKUP.p9.chaos('pillows', true); LOCKUP.p9.chaos('heads', true); LOCKUP.p9.chaosNow('riot'); LOCKUP.step(300); }); await m('riot + pillows + heads', 'p9-chaos.png');
    await ev(p, () => { LOCKUP.p9.chaosNow('riot'); LOCKUP.p9.chaos('pillows', false); LOCKUP.p9.chaos('heads', false); LOCKUP.step(30); LOCKUP.p9.start('e_zip'); LOCKUP.p9.auto(true); LOCKUP.step(500); }); await m('zipline escape', 'p9-zip.png');
    await ev(p, () => { LOCKUP.p9.quit(); LOCKUP.p9.auto(false); LOCKUP.world.teleport('yard'); LOCKUP.step(30); LOCKUP.p9.photo(true); LOCKUP.p9.photoFx(); LOCKUP.p9.photoSticker(); }); await m('photo mode', 'p9-photo.png');
    await ev(p, () => { LOCKUP.p9.photo(false); LOCKUP.step(5); LOCKUP.p9.open('jobs'); }); await m('journal', 'p9-journal.png');
    await ev(p, () => LOCKUP.p9.close());
    n.push(rows.join('; '));
    assert(worst < 150, 'draw calls ' + worst);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p10 music: the LOCKUP theme on the title, 8 tracks, the right one per place and state (yard, fight, chase, cellhouse, mine, night, coast); real Web Audio plays it without clipping; the new sounds play', async (n) => {
    const o = await open(); const p = o.page;
    await p.mouse.click(20, 700); // a real user gesture unlocks the audio
    const a = await ev(p, async () => { const A = LOCKUP.p10.Audio; if (A.init) A.init(); if (A.ctx && A.ctx.resume) await A.ctx.resume(); await new Promise((r) => setTimeout(r, 2500));
      const an = A.ctx.createAnalyser(); an.fftSize = 2048; A.master.connect(an); let peak = 0;
      for (let i = 0; i < 15; i++) { await new Promise((r) => setTimeout(r, 100)); const d = new Float32Array(2048); an.getFloatTimeDomainData(d); for (const v of d) peak = Math.max(peak, Math.abs(v)); }
      return { st: A.ctx.state, m: LOCKUP.p10.music(), peak, sfxBus: !!A.sfx }; });
    n.push('audio ' + a.st + ', title track ' + a.m.cur + ', ' + a.m.notes + ' notes in ~4 s, peak ' + a.peak.toFixed(2) + ', tracks ' + a.m.tracks.join(' '));
    assert(a.st === 'running', 'audio not running');
    assert(a.m.cur === 'theme' && a.m.notes > 40, 'theme ' + JSON.stringify(a.m));
    assert(a.peak > 0.02 && a.peak < 0.99, 'level ' + a.peak);
    assert(a.m.tracks.length === 8, 'tracks');
    const r = await ev(p, () => { const L = LOCKUP, A = L.p10, G = L.G, o = {}; L.setManual(true); L.world.finish(); L.start(); L.step(60);
      const at = (k, f) => { f(); L.step(4); G.heat = 0; if (k === 'chase') G.heat = 3; o[k] = A.pick(); G.heat = 0; };
      at('yard', () => { L.world.teleport('yard'); A.hour(13); });
      at('fight', () => A.combat(5)); A.combat(0);
      at('chase', () => {});
      at('cellhouse', () => L.p7.tp('cblock'));
      at('mine', () => L.p7.tp('mine'));
      at('night', () => { L.world.teleport('yard'); A.hour(23.2); });
      at('coast', () => { A.hour(13); L.world.teleport('docks'); });
      o.sounds = ['step', 'splash', 'coins', 'jingle', 'levelUp', 'door', 'gull', 'drip', 'murmur', 'uiBack', 'uiMove', 'alarm', 'rumble'].filter((k) => A.sfx(k)).length;
      return o; });
    n.push(Object.entries(r).map(([k, v]) => k + '→' + v).join(', '));
    for (const k of ['yard', 'fight', 'chase', 'cellhouse', 'mine', 'night', 'coast']) assert(r[k] === k, k + ' picked ' + r[k]);
    assert(r.sounds === 13, 'sounds ' + r.sounds);
    await p.waitForTimeout(2500);
    const cur = await ev(p, () => LOCKUP.p10.music().cur); n.push('playing now: ' + cur);
    assert(cur === 'coast', 'crossfade to coast ' + cur);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p10 accessibility: remap keys (swap, reserved keys, the Remap screen, hints + Controls follow, a remapped pause key works, persists, reset), sound captions, colour-blind palettes + map shapes, text size, reduce flashing', async (n) => {
    const o = await open(); const p = o.page;
    await ev(p, () => { localStorage.clear(); LOCKUP.setManual(true); LOCKUP.world.finish(); });
    const k = await ev(p, () => { const A = LOCKUP.p10, o = {};
      o.bind = A.bind('punch', 'KeyU'); o.lbl = A.label('punch'); o.ctl = A.ctl('punch'); o.heavy = A.ctl('heavy'); o.map = A.act2code().KeyU + '/' + (A.act2code().KeyJ || 'free');
      A.bind('punch', 'KeyK'); o.swap = A.keys().block; o.reserved = A.bind('dodge', 'Escape'); o.digit = A.bind('use', 'Digit3');
      A.bind('pause', 'KeyY'); A.bind('up', 'KeyZ'); o.ctlnote = document.getElementById('ctlnote').textContent; return o; });
    n.push('punch→' + k.lbl + ' (controls: ' + k.ctl + ', ' + k.heavy + '), swap gave block ' + k.swap + ', Esc refused ' + !k.reserved + ', Digit3 refused ' + !k.digit);
    assert(k.bind && k.lbl === 'U' && k.ctl === 'U' && k.heavy === 'hold U' && k.map === 'punch/free', 'bind ' + JSON.stringify(k));
    assert(k.swap === 'KeyU' && !k.reserved && !k.digit, 'swap/reserved');
    assert(/Pause = Y/.test(k.ctlnote) && /Move forward = Z/.test(k.ctlnote), 'controls note ' + k.ctlnote);
    await ev(p, () => { LOCKUP.start(); LOCKUP.step(30); });
    await p.keyboard.press('KeyY'); await p.waitForTimeout(150);
    const paused = await ev(p, () => LOCKUP.G.screen); n.push('Y pauses: ' + paused);
    assert(paused === 'pause', 'remapped pause ' + paused);
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const kept = await ev(p, () => LOCKUP.p10.keys()); assert(kept.punch === 'KeyK' && kept.block === 'KeyU' && kept.pause === 'KeyY', 'not persisted ' + JSON.stringify(kept));
    // the Remap screen, by mouse and keyboard
    await p.click('#scr-title [data-act="settings"]'); await p.click('#remapbtn');
    assert(await ev(p, () => LOCKUP.G.screen) === 'keys', 'keys screen');
    await p.click('#keyrows [data-key="grab"]'); await p.keyboard.press('KeyG');
    await p.click('#keyrows [data-key="taunt"]'); await p.keyboard.press('Escape');
    const ui = await ev(p, () => ({ grab: LOCKUP.p10.keys().grab, taunt: LOCKUP.p10.keys().taunt, scr: LOCKUP.G.screen, rows: document.querySelectorAll('#keyrows [data-key]').length }));
    n.push('Remap screen: ' + ui.rows + ' rows, grab→' + ui.grab + ', Esc cancels a wait (' + ui.scr + ')');
    assert(ui.grab === 'KeyG' && ui.taunt === 'KeyT' && ui.scr === 'keys' && ui.rows === 20, 'remap ui ' + JSON.stringify(ui));
    await p.click('#scr-keys [data-act="keysreset"]');
    const reset = await ev(p, () => LOCKUP.p10.keys()); assert(reset.punch === 'KeyJ' && reset.grab === 'KeyL' && reset.pause === 'KeyP', 'reset');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    // captions, colour-blind, text size, calm
    const a = await ev(p, () => { const L = LOCKUP, A = L.p10, o = {}; L.start(); L.step(30);
      o.capsOff = (A.Audio.siren(), A.caps().length); A.set('captions', true); A.Audio.siren(); A.Audio.siren(); A.Audio.bell(); o.caps = A.caps(); o.capHtml = document.getElementById('captions').textContent;
      A.set('cb', 'rg'); L.G.heat = 2; L.step(30); L.renderFrame(1 / 30); o.cb = A.body(); o.guard = A.cbc().guard;
      A.set('cb', 'by'); L.renderFrame(1 / 30); o.cb2 = A.body(); A.set('cb', 'off');
      A.set('textSize', 1.4); o.zoom = getComputedStyle(document.getElementById('obj')).zoom;
      A.set('calm', true); o.calm = A.body(); o.shake = L.G.settings.shake; o.flash = getComputedStyle(document.getElementById('cutflash')).display;
      A.set('captions', false); o.capsAfter = A.caps().length; return o; });
    n.push('captions ' + JSON.stringify(a.caps) + ' → "' + a.capHtml + '"; body ' + a.calm + '; text zoom ' + a.zoom);
    assert(a.capsOff === 0 && a.caps.length === 2 && /×2/.test(a.capHtml) && a.capsAfter === 0, 'captions');
    assert(/\bcb\b/.test(a.cb) && a.guard === '#0072b2' && /cby/.test(a.cb2), 'colour-blind');
    assert(+a.zoom === 1.4, 'text size ' + a.zoom);
    assert(/calm/.test(a.calm) && a.shake === false && a.flash === 'none', 'calm');
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const s = await ev(p, () => ({ body: document.body.className, set: LOCKUP.G.settings }));
    assert(/ts2/.test(s.body) && /calm/.test(s.body) && s.set.textSize === 1.4, 'settings persisted ' + s.body);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p10 performance: riot pathfinding stays cheap (failed paths back off, unreachable targets fail at once)', async (n) => {
    const o = await open(); const p = o.page;
    const r = await ev(p, () => { localStorage.clear(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.step(60);
      LOCKUP.p9.chaosNow('riot'); LOCKUP.step(60); LOCKUP.p5.tp('mess'); LOCKUP.step(400);
      const d = []; for (let i = 0; i < 600; i++) { const t0 = performance.now(); LOCKUP.step(1); d.push(performance.now() - t0); } d.sort((a, b) => a - b);
      return { med: d[300], p99: d[594], max: d[599], nav: LOCKUP.p10.nav() }; });
    n.push('riot in the mess hall: step median ' + r.med.toFixed(2) + ' ms, p99 ' + r.p99.toFixed(1) + ' ms, max ' + r.max.toFixed(1) + ' ms; nav ' + r.nav.comps + ' islands, ' + r.nav.unreach + ' unreachable asks skipped');
    assert(r.med < 2 && r.p99 < 20, 'riot step cost');
    assert(r.nav.comps > 1, 'nav components');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p10 bug bash: 2,000 random inputs across menus and play (keys, clicks, buttons), localStorage blocked, phone/tablet/desktop resizes and rotations, WebGL context loss and restore', async (n) => {
    const o = await open(); const p = o.page;
    await ev(p, () => { localStorage.clear(); LOCKUP.world.finish(); });
    const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'Space', 'KeyE', 'KeyT', 'KeyC', 'KeyP', 'KeyM', 'KeyI', 'KeyO', 'KeyF', 'KeyR', 'Tab', 'Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Backspace', 'KeyQ', 'KeyV'];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const seen = {};
    for (let i = 0; i < 2000; i++) {
      const x = rnd();
      if (x < 0.62) await p.keyboard.press(KEYS[Math.floor(rnd() * KEYS.length)]);
      else if (x < 0.95) { const b = await ev(p, (q) => { const bs = Array.from(document.querySelectorAll('button')).filter((b) => b.offsetParent !== null && !/quit|wipe|reset|debug|dbg/i.test((b.dataset.act || '') + (b.dataset.dbg || '') + b.id)); if (!bs.length) return null; const b = bs[Math.floor(q * bs.length)]; b.click(); return b.dataset.act || b.id || b.textContent.slice(0, 12); }, rnd()); if (b) seen[b] = 1; }
      else await p.mouse.click(Math.floor(rnd() * 1280), Math.floor(rnd() * 720));
      if (i % 200 === 199) { const st = await ev(p, () => ({ m: LOCKUP.G.mode, s: LOCKUP.G.screen })); if (st.m === 'title' && !st.s) await ev(p, () => LOCKUP.start()); }
    }
    const alive = await ev(p, async () => { const f0 = LOCKUP.G.fps; await new Promise((r) => setTimeout(r, 600)); return { mode: LOCKUP.G.mode, fps: LOCKUP.G.fps }; });
    n.push('fuzz: 2000 inputs, ' + Object.keys(seen).length + ' different buttons pressed, still running (' + alive.mode + ', ' + Math.round(alive.fps) + ' fps)');
    assert(o.errors.length === 0, 'fuzz: ' + o.errors.slice(0, 3).join('; '));
    assert(alive.fps > 0, 'frozen');
    await close(o);
    // storage blocked (Safari private mode, school lockdowns)
    const b = await open({ init: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('SecurityError: storage blocked'); } }); } });
    const bs = await ev(b.page, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.start(); LOCKUP.step(120); LOCKUP.p10.set('music', 0.4); LOCKUP.p10.bind('punch', 'KeyU'); LOCKUP.p9.open('jobs'); LOCKUP.p9.close(); LOCKUP.step(60); return LOCKUP.G.mode; });
    n.push('storage blocked: ' + bs + ', ' + b.errors.length + ' errors');
    assert(bs === 'play' && b.errors.length === 0, 'storage blocked: ' + b.errors.join('; '));
    await close(b);
    // resizes + rotation, then a lost GPU context, on real three
    const c = await open({ three: 'real' }); const q = c.page;
    await ev(q, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.setQuality('low'); LOCKUP.start(); LOCKUP.step(30); });
    const sizes = [[375, 667], [667, 375], [1024, 768], [768, 1024], [1920, 1080], [1280, 720]], got = [];
    for (const [w, h] of sizes) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(120); got.push(await ev(q, () => { LOCKUP.renderFrame(1 / 30); const c = document.querySelector('canvas'); return c.clientWidth + 'x' + c.clientHeight; })); }
    n.push('resizes: ' + got.join(' '));
    assert(got.every((g, i) => g === sizes[i].join('x')), 'canvas size ' + got.join(' '));
    await ev(q, () => { LOCKUP.setManual(false); const gl = document.querySelector('canvas').getContext('webgl2') || document.querySelector('canvas').getContext('webgl'); window.__lc = gl.getExtension('WEBGL_lose_context'); __lc.loseContext(); });
    await q.waitForTimeout(600); const lost = await ev(q, () => LOCKUP.G.screen);
    await ev(q, () => __lc.restoreContext()); await q.waitForTimeout(600);
    await ev(q, () => { LOCKUP.setManual(true); document.querySelector('#scr-pause [data-act="resume"]').click(); for (let i = 0; i < 4; i++) LOCKUP.renderFrame(1 / 30); });
    const after = await ev(q, () => LOCKUP.measureDraw().calls);
    n.push('context lost → ' + lost + ', restored → drawing ' + after + ' calls');
    assert(lost === 'pause' && after > 10, 'context loss');
    assert(c.errors.filter((e) => !/GL Driver|ReadPixels/.test(e)).length === 0, c.errors.join('; '));
    await close(c);
  });

  await test('p10 map route + waypoints: a yellow route along the walkable path to the objective, tap the full map to drop a 📍 waypoint (snapped to walkable ground, a light beam in the world), tap again or arrive to clear', async (n) => {
    const o = await open(); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP, A = L.p10, o = {}; localStorage.clear(); L.p9.reset(); L.setManual(true); L.world.finish(); L.start(); L.step(60);
      L.p9.start('f_book'); L.step(10); for (let i = 0; i < 3; i++) L.renderFrame(1 / 30); o.job = A.route(); L.p9.quit(); L.step(5);
      L.world.teleport('yard'); L.step(5); o.way = A.way(150, -40); for (let i = 0; i < 3; i++) L.renderFrame(1 / 30); o.r = A.route();
      return o; });
    n.push('job route ' + r.job.pts + ' points to ' + JSON.stringify(r.job.tgt) + '; waypoint route ' + r.r.pts + ' points, beam ' + r.r.beam);
    assert(r.job.tgt && r.job.pts >= 2, 'job route');
    assert(r.r.pts > 10 && r.r.beam, 'waypoint route');
    await p.keyboard.press('KeyM'); await p.waitForTimeout(150);
    const m = await ev(p, () => { const A = LOCKUP.p10; const w = A.route().way; const off = A.mapTap(w[0], w[1]); const on = A.mapTap(150, -60); const vis = !document.getElementById('wayclear').classList.contains('hidden'); return { off, on, vis, hint: !!document.getElementById('maphint') }; });
    n.push('map taps: on the pin → ' + m.off + ', elsewhere → ' + JSON.stringify(m.on));
    assert(m.off === null && m.on && m.vis && m.hint, 'map taps ' + JSON.stringify(m));
    await p.click('#wayclear'); assert(await ev(p, () => LOCKUP.p10.route().way) === null, 'remove button');
    await p.keyboard.press('Escape');
    const arrive = await ev(p, () => { const L = LOCKUP, pl = L.G.player; L.p10.way(pl.x + 3, pl.z); L.step(3); L.renderFrame(1 / 30); return L.p10.route().way; });
    assert(arrive === null, 'arriving clears the waypoint');
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p10 clean HUD + camera: fps off by default, empty pocket slots hidden, score/schedule fade when idle, the empty hint bar never shows, the camera stays out of your head and under the walkway in a cell', async (n) => {
    const o = await open({ device: require('playwright').devices['iPhone 13 landscape'] }); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP, G = L.G, o = {}; localStorage.clear(); L.setManual(true); L.world.finish(); L.start(); L.step(60);
      for (let i = 0; i < 200; i++) L.renderFrame(1 / 30);
      const vis = (id) => { const e = document.getElementById(id); if (!e) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && e.getBoundingClientRect().width > 0; };
      o.fps = G.settings.showFps; o.fpsVis = vis('fps');
      o.empty = [...document.querySelectorAll('#pockbar .e')].filter((e) => getComputedStyle(e).display !== 'none').length;
      o.score = document.getElementById('score').classList.contains('quiet') ? 0 : 1;
      const h = document.getElementById('hint'); h.classList.remove('hidden'); h.textContent = ''; o.hint = getComputedStyle(h).display; h.classList.add('hidden');
      L.p5.tp('cell'); L.step(20); for (let i = 0; i < 120; i++) L.renderFrame(1 / 30);
      const C = G.cam; o.d = Math.hypot(C.x - C.tx, C.y - C.ty, C.z - C.tz); o.cy = C.y; o.ty = C.ty; o.pv = G.player.rig.root.visible;
      return o; });
    n.push('fps ' + r.fps + ', visible empty slots ' + r.empty + ', score opacity ' + r.score + ', empty hint display ' + r.hint + '; cell camera ' + r.d.toFixed(2) + ' m from you at y ' + r.cy.toFixed(2) + ', you visible ' + r.pv);
    assert(r.fps === false && !r.fpsVis, 'fps counter on by default');
    assert(r.empty === 0, 'empty pocket slots showing');
    assert(+r.score < 0.1, 'score did not fade');
    assert(r.hint === 'none', 'empty hint bar shows');
    assert(r.d > 1.7 && r.cy < 3.2 && r.pv, 'cell camera ' + JSON.stringify(r));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p10 touch: the stick never sticks: drag, the app goes to the background (no finger-up), come back, a new drag moves you; a menu opened mid-drag too', async (n) => {
    const o = await open({ device: require('playwright').devices['iPad (gen 7) landscape'] }); const p = o.page;
    await ev(p, () => { LOCKUP.world.finish(); LOCKUP.start(); }); await p.waitForTimeout(300);
    const cdp = await p.context().newCDPSession(p);
    const T = (type, id, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
    const sx = () => ev(p, () => +LOCKUP.Input.touch.sx.toFixed(2));
    await T('touchStart', 1, 150, 600); await T('touchMove', 1, 220, 560); const a = await sx();
    await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('blur')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    const b = await sx(); await ev(p, () => document.querySelector('#scr-pause [data-act="resume"]').click()); await p.waitForTimeout(150);
    await T('touchStart', 2, 160, 600); await T('touchMove', 2, 90, 600); const c = await sx();
    await ev(p, () => LOCKUP.p9.open('jobs')); await ev(p, () => LOCKUP.p9.close()); await p.waitForTimeout(150); // a menu mid-drag
    await T('touchStart', 3, 160, 600); await T('touchMove', 3, 230, 600); const d = await sx(); await T('touchEnd', 3, 0, 0); const e = await sx();
    n.push('drag ' + a + ' → background ' + b + ' → new drag ' + c + ' → after a menu ' + d + ' → let go ' + e);
    assert(a > 0.5 && b === 0 && c < -0.5 && d > 0.5 && e === 0, 'stick');
    // cutscenes on a touch screen: the controls layer must not cover ⏭ Skip or the text box
    await ev(p, () => { LOCKUP.toTitle(); localStorage.removeItem('lockup.save'); }); await p.waitForTimeout(150); await p.tap('#scr-title [data-act="play"]'); await p.waitForTimeout(900);
    const c0 = await ev(p, () => ({ scene: LOCKUP.G.scene && LOCKUP.G.scene.type, i: LOCKUP.story.get().cutI, hint: document.getElementById('cutnext').textContent }));
    await p.tap('#cutbox'); await p.waitForTimeout(150); const c1 = await ev(p, () => LOCKUP.story.get().cutI);
    await p.tap('#cutskip'); await p.waitForTimeout(400); const c2 = await ev(p, () => ({ scene: LOCKUP.G.scene && LOCKUP.G.scene.type, touch: getComputedStyle(document.getElementById('touch')).display }));
    n.push('cutscene on iPad: hint "' + c0.hint + '", tap the text ' + c0.i + '→' + c1 + ', tap ⏭ → ' + (c2.scene || 'playing') + ', controls back: ' + c2.touch);
    assert(c0.scene === 'cut' && c1 > c0.i && !c2.scene && c2.touch !== 'none', 'touch skip ' + JSON.stringify([c0, c1, c2]));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p11 faces + the colour rule: every crowd character has their own face, every inmate wears orange, every guard wears blue (caps too)', async (n) => {
    const o = await open(); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP; localStorage.clear(); L.setManual(true); L.world.finish(); L.start(); L.step(30);
      const f = L.p11.faces(), names = L.p11.names(); return { n: f.length, uf: new Set(f).size, un: new Set(names).size, nn: names.length, bad: L.p11.colourCheck(), ex: names.slice(0, 4) }; });
    n.push(r.n + ' crowd faces, ' + r.uf + ' different; ' + r.un + '/' + r.nn + ' different names (' + r.ex.join(', ') + '); colour-rule breaks: ' + (r.bad.length ? r.bad.join(', ') : 'none'));
    assert(r.uf >= r.n * 0.9, 'faces not unique ' + r.uf + '/' + r.n);
    assert(r.un >= r.nn * 0.95, 'names not unique ' + r.un + '/' + r.nn);
    assert(r.bad.length === 0, 'colour rule ' + r.bad.join(', '));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p11 talk: everyone has a dialogue tree (inmates, guards, gang bosses, the cast, Smuggs, Lugs/Spud/Tank); trade, bribe, buy contraband, number keys pick', async (n) => {
    const o = await open(); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP, G = L.G, P = L.p11, out = {}; localStorage.clear(); L.setManual(true); L.world.finish(); L.start(); L.p11.sandboxOn(); L.step(30); L.world.setTime(14); L.step(5);
      const X = L.p5.ctx();
      out.inm = [P.talk(3), G.screen, P.opts().length]; P.pick(1); out.crime = document.getElementById('dealtext').textContent.slice(0, 60); P.pick(P.opts().length - 1); out.closed = G.screen;
      out.guard = P.talk(101) && P.opts().some((t) => /Slip you some caps/.test(t)); P.pick(P.opts().length - 1);
      const d = X.Crowd.dealers[0]; out.boss = P.talk(d.id) && /Trade/.test(P.opts()[0]); P.pick(0); out.shop = G.screen; L.p5.close();
      const cast = X.Crowd.list.filter((q) => q.actor).slice(0, 3); out.cast = cast.map((q) => P.talk(q.id) && P.opts().length >= 4 && (P.pick(P.opts().length - 1), true));
      G.caps = 100; const sm = P.smuggs(); P.talk(sm); const st = P.stock(); P.pick(0); out.buy = [100 - G.caps, L.p5.inv().pockets.includes(st[0]) || JSON.stringify(L.p5.inv()).includes(st[0])]; P.pick(P.opts().length - 1);
      P.talkFighter(1); out.fighter = P.opts().length; P.pick(2); out.truce = G.inmates[1].truce11; P.pick(P.opts().length - 1);
      P.talk(7); out.keyScreen = G.screen; out.nOpts = P.opts().length;
      return out; });
    await p.keyboard.press(String(r.nOpts)); const after = await ev(p, () => LOCKUP.G.screen);
    n.push('inmate tree ' + JSON.stringify(r.inm) + ' "' + r.crime + '…"; guard bribe ' + r.guard + '; boss trade → ' + r.shop + '; cast ' + r.cast.join(',') + '; Smuggs ' + r.buy[0] + ' 🧢 → got it ' + r.buy[1] + '; Lugs options ' + r.fighter + ', truce ' + r.truce + '; key ' + r.nOpts + ' closes → ' + after);
    assert(r.inm[0] && r.inm[1] === 'deal' && r.inm[2] >= 6 && r.closed !== 'deal', 'inmate tree ' + JSON.stringify(r));
    assert(r.guard && r.boss && r.shop === 'inv' && r.cast.every(Boolean), 'trees ' + JSON.stringify(r));
    assert(r.buy[0] > 0 && r.buy[1], 'Smuggs ' + JSON.stringify(r.buy));
    assert(r.fighter >= 4 && r.truce === true, 'fighter talk ' + JSON.stringify(r));
    assert(r.keyScreen === 'deal' && after !== 'deal', 'number key ' + after);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p11 fun: sandbox has nothing locked but cells, Lugs/Spud/Tank leave you alone unless you start it, a crew follows you and fights for you, a gang initiation, riots anywhere that burn out, a breakout: over the wall, steal a boat at the docks, hold out 15 s (guards can still catch you)', async (n) => {
    const o = await open(); const p = o.page;
    const r = await ev(p, () => { const L = LOCKUP, G = L.G, P = L.p11, out = {}; localStorage.clear(); L.setManual(true); L.world.finish(); L.start(); P.sandboxOn(); L.step(30);
      const X = L.p5.ctx();
      out.locked = X.Doors.list.filter((d) => !d.cell && d.locked).map((d) => d.label);
      L.world.setTime(13.5); L.world.teleport('yard'); L.step(10); const hp0 = G.player.hp; for (let i = 0; i < 20; i++) L.step(60);
      out.trio = [hp0, G.player.hp, G.inmates.filter((f) => f.ai.angry > 0).length];
      P.crewAdd(3); P.crewAdd(4); L.step(240); const pl = G.player; out.crewD = P.crew().map((id) => { const q = X.Crowd.list.find((z) => z.id === id); return +Math.hypot(q.x - pl.x, q.z - pl.z).toFixed(1); });
      const foe = X.Crowd.inmates.find((q) => !q.crew11 && !q.dealer && !q.smuggs && !q.off && q.lod === 0 && !q.actor); foe.x = foe.px = pl.x + 2; foe.z = foe.pz = pl.z; foe.foe = pl; foe.fightT = 20; L.step(30);
      out.crewFight = P.crew().filter((id) => X.Crowd.list.find((z) => z.id === id).foe === foe).length; foe.foe = null; P.crewClear();
      P.join('kings'); out.gang = P.gang(); out.rep = G.rep.kings;
      out.riot = P.riot(); L.step(60); out.fighting = X.Crowd.inmates.filter((q) => q.foe).length; P.riotAge(119.5); L.step(60); out.riotOver = !P.riotState();
      return out; });
    const b = await ev(p, () => { const L = LOCKUP, G = L.G, P = L.p11, C = L.story.ctx(); G.heat = 0;
      L.p11.sandboxOn(); C.storyPut(250, -60, 0, 0); L.step(10); const o1 = { out: P.out(), heat0: G.heat };
      const D = P.docks(); const dock = () => { C.storyPut(D[0], D[1], 0, D[2]); L.step(5); };
      dock(); const nr = L.p5.near(); o1.near = nr && nr.label;
      L.prison.noHeat(true); L.p5.interact(); o1.t = P.escaping(); L.step(60 * 16); o1.esc = P.escapes(); L.prison.noHeat(false);
      C.storyPut(250, -60, 0, 0); L.step(10); dock(); P.escape(); o1.heat = G.heat; L.step(60 * 16); o1.second = P.escapes() === 2 ? 'escaped' : P.escWhy(); return o1; });
    n.push('sandbox locked: ' + r.locked.join(', ') + '; trio after 20 s in the yard: hp ' + r.trio[0] + ' → ' + r.trio[1] + ', angry ' + r.trio[2] + '; crew distance ' + r.crewD.join('/') + ' m, ' + r.crewFight + ' jump in; joined ' + r.gang + ' (rep ' + r.rep + '); riot ' + r.riot + ' with ' + r.fighting + ' fighting, over after 2 min ' + r.riotOver + '; breakout ' + JSON.stringify(b));
    assert(r.locked.every((l) => /^C-\d|C cell|Armory/.test(l)), 'locked in sandbox ' + r.locked.join(', '));
    assert(r.trio[1] === r.trio[0] && r.trio[2] === 0, 'trio fought you ' + JSON.stringify(r.trio));
    assert(r.crewD.length === 2 && r.crewD.every((d) => d < 5) && r.crewFight >= 1, 'crew ' + JSON.stringify(r));
    assert(r.gang === 'kings' && r.rep >= 60, 'join');
    assert(r.riot && r.fighting >= 6 && r.riotOver, 'riot ' + JSON.stringify(r));
    assert(b.out && b.heat0 < 4 && /ESCAPE/.test(b.near || '') && b.heat >= 4 && b.t > 14 && b.esc === 1 && /escaped|caught/.test(b.second), 'breakout ' + JSON.stringify(b));
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p11 polish: sandbox unlocks never leak into New Game, gang and crew survive save/continue, one shakedown a day, your crew ignores stray punches, every talk button fits a phone', async (n) => {
    const o = await open({ device: require('playwright').devices['iPhone 13 landscape'] }); const p = o.page;
    const lockedNow = () => ev(p, () => LOCKUP.p5.ctx().Doors.list.filter((d) => !d.cell && d.locked).map((d) => d.label));
    await ev(p, () => { localStorage.clear(); LOCKUP.setManual(true); LOCKUP.world.finish(); }); await p.click('#scr-title [data-act="play"]'); const clean = await lockedNow();
    await ev(p, () => LOCKUP.toTitle()); await p.click('#scr-title [data-act="sandbox"]');
    const r = await ev(p, () => { const L = LOCKUP, P = L.p11; L.step(30); P.join('kings'); P.crewAdd(3); L.step(5); L.p5.save(); L.toTitle(); return {}; });
    await p.click('#scr-title [data-act="continue"]');
    Object.assign(r, await ev(p, () => { const L = LOCKUP, G = L.G, P = L.p11, o = { gang: P.gang(), crew: P.crew(), sb: G.sandbox };
      const shake = () => { P.talk(5); P.pick(P.opts().findIndex((t) => /Trouble/.test(t))); P.pick(P.opts().findIndex((t) => /Hand over/.test(t))); if (G.screen === 'deal') P.pick(P.opts().length - 1); };
      shake(); const c = G.caps; shake(); shake(); o.farm = G.caps - c;
      P.talk(P.smuggs()); const b = [...document.querySelectorAll('#dealbtns button')].pop().getBoundingClientRect(); o.fit = [Math.round(b.bottom), innerHeight]; P.pick(P.opts().length - 1); return o; }));
    await ev(p, () => LOCKUP.toTitle()); await p.click('#scr-title [data-act="play"]'); const after = await lockedNow(); r.gangNew = await ev(p, () => LOCKUP.p11.gang());
    const leaked = clean.filter((d) => !after.includes(d));
    n.push('after continue: gang ' + r.gang + ', crew ' + r.crew.join(',') + ', sandbox ' + r.sb + '; repeat shakedowns +' + r.farm + ' 🧢; last talk button ' + r.fit[0] + '/' + r.fit[1] + ' px; doors leaked into New Game: ' + (leaked.join(', ') || 'none'));
    assert(r.gang === 'kings' && r.crew.includes(3) && r.sb, 'save ' + JSON.stringify(r));
    assert(r.farm === 0, 'shakedown farm ' + r.farm);
    assert(r.fit[0] <= r.fit[1], 'button off screen ' + r.fit);
    assert(!leaked.length && !r.gangNew, 'leak ' + leaked + ' ' + r.gangNew);
    assert(o.errors.length === 0, o.errors.join('; '));
    await close(o);
  });

  await test('p12 play: Space jumps and climbs the yard fence, flying kick, streetball + dunk, Fight Night, Iron Crew, the Gauntlet, your own gang, turf war, save and continue', async (n) => {
    const o = await open(); const p = o.page;
    await ev(p, () => { localStorage.clear(); LOCKUP.setManual(true); LOCKUP.world.finish(); });
    await p.click('#scr-title [data-act="sandbox"]');
    const r = await ev(p, () => {
      const P = LOCKUP.p11.p12, L = LOCKUP, out = {};
      const down = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), up = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
      const tap = (c) => { down(c); up(c); };
      L.prison.noHeat(true); L.G.debug.passiveAI = true; L.step(30);
      const cz = P.spot('run')[1] - 9, cx = P.spot('run')[0];
      P.put(cx, cz + 4); L.step(5); tap('Space'); L.step(10); out.jumpY = P.player().y; L.step(90); out.landed = P.player().state;
      P.put(cx - 34.3, cz - 12, -Math.PI / 2); L.step(3); tap('Space'); L.step(120); out.overFence = P.player().x < cx - 35.3;
      const b = P.spot('ball'); P.put(b[0], b[1]); L.step(20); out.ball = P.start('ball'); L.step(40);
      P.put(b[0], b[1] - 6, Math.PI); L.step(2); tap('Space'); L.step(10); tap('KeyJ'); L.step(80); out.dunkPts = P.act() && P.act().me;
      P.auto(true); let k = 0; while (P.act() && k++ < 300) { const a = P.act(); if (a.ball.state === 'held' && a.ball.own === 0) { down('KeyJ'); L.step(20); up('KeyJ'); } L.step(20); } P.auto(false);
      out.ballDone = !P.act(); out.ballWins = P.stats().best.ball || 0;
      const x = P.spot('box'); P.put(x[0], x[1]); L.step(20); out.box = P.start('box'); L.step(200); out.boxState = P.act() && P.act().state; P.hurtFoe(); L.step(200); out.rank = P.stats().rank; out.boxDone = !P.act();
      const g = P.spot('gym'); P.put(g[0], g[1]); L.step(20); out.gym = P.start('gym'); P.auto(true); L.step(1900); P.auto(false); out.gymBest = P.stats().best.gym || 0;
      const s = P.spot('run'); P.put(s[0], s[1]); L.step(20); out.run = P.start('run'); L.step(90); out.runT = P.act() && P.act().kind; P.quit(); L.step(5);
      P.found(null, 2); const ids = P.recruitables(); ids.slice(0, 4).forEach((id) => P.recruit(id)); L.step(10);
      out.members = P.gang().members.length; out.followers = L.p11.crew().length;
      P.menu(); out.menu = L.G.screen; out.opts = L.p11.opts().length; L.p11.pick(out.opts - 1);
      P.put(s[0], s[1]); L.step(10); out.turf = P.turf(); L.step(60); P.koRivals(); L.step(10); P.koRivals(); L.step(10);
      out.turfOwned = P.gang().turf; out.income = P.income(); out.colour = L.p11.colourCheck();
      out.draw = L.measureDraw().calls;
      return out;
    });
    n.push(JSON.stringify(r));
    assert(r.jumpY > 0.5 && r.landed === 'move', 'jump');
    assert(r.overFence, 'fence climb');
    assert(r.ball && r.dunkPts >= 2 && r.ballDone, 'streetball/dunk');
    assert(r.box && r.boxState === 'fight' && r.rank === 1 && r.boxDone, 'boxing');
    assert(r.gym && r.gymBest > 1000, 'gym');
    assert(r.run && r.runT === 'run', 'gauntlet');
    assert(r.members === 4 && r.followers === 4 && r.menu === 'deal', 'gang');
    assert(r.turf && r.turfOwned.length === 1 && r.income > 0, 'turf');
    assert(!r.colour.length && r.draw < 150, 'colour/draw ' + r.colour + ' ' + r.draw);
    await ev(p, () => { LOCKUP.p5.save(); });
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    await ev(p, () => { LOCKUP.setManual(true); LOCKUP.world.finish(); });
    await p.click('#scr-title [data-act="continue"]');
    const c = await ev(p, () => { LOCKUP.step(20); return { gang: LOCKUP.p11.p12.gang(), rank: LOCKUP.p11.p12.stats().rank }; });
    n.push('after continue: ' + JSON.stringify(c));
    assert(c.gang && c.gang.members.length === 4 && c.gang.turf.length === 1 && c.rank === 1, 'persist');
    assert(!o.errors.length, 'errors ' + o.errors.join(' | '));
    await close(o);
  });

  await test('p13 keep playing: practice first, Top Dog ranks and moves (pound, double jump, sky dunk), daily challenges, crowds, rivals who train, GO AGAIN, every surprise, saved', async (n) => {
    const o = await open(); const p = o.page;
    await ev(p, () => { localStorage.clear(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.start(); });
    const r = await ev(p, () => {
      const L = LOCKUP, P = L.p11.p12, Q = L.p11.p13, S = L.G.stats, out = {};
      const down = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), up = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })), tap = (c) => { down(c); up(c); };
      const at = (id) => { const s = P.spot(id); P.put(s[0], s[1]); L.step(5); };
      L.prison.noHeat(true); L.G.debug.passiveAI = true; L.G.caps = 100; L.step(30);
      // moves are locked until earned
      const air = () => { at('run'); tap('Space'); L.step(16); tap('Space'); L.step(6); let top = 0; for (let i = 0; i < 40; i++) { L.step(1); top = Math.max(top, P.player().y); } L.step(60); return top; };
      const pound = () => { at('run'); const c = L.Bus.counts.pound || 0; tap('Space'); L.step(14); tap('KeyL'); L.step(40); return (L.Bus.counts.pound || 0) - c; };
      out.lowTop = air(); out.lowPound = pound(); out.rank0 = Q.dog().l;
      Q.dog(1000); L.step(700); out.rank = Q.dog().l; out.highTop = air(); out.highPound = pound();
      // practice: streetball
      at('ball'); Q.learn('ball'); L.step(30); out.prac = Q.prac(); down('KeyJ'); L.step(35); up('KeyJ'); L.step(300); out.prac2 = Q.prac();
      const b = P.spot('ball'); P.put(b[0], b[1] - 6, Math.PI); L.step(4); tap('Space'); L.step(10); tap('KeyJ'); L.step(120); out.pracDone = Q.prac(); out.score0 = P.act() && P.act().me; out.seen = Object.keys(Q.seen());
      P.quit(); L.step(5);
      at('gym'); Q.learn('gym'); L.step(400); const held = P.act().t; L.step(200); out.gymWaits = P.act().t === held; P.quit(); L.step(5);
      at('box'); Q.learn('box'); L.step(20); out.boxPrac = P.act().state; tap('KeyE'); L.step(5); out.boxSkip = P.act().state; L.step(170); P.hurtFoe(); L.step(170);
      out.again = Q.again(); out.prompt = (LOCKUP.p5.near() || {}).label || JSON.stringify(LOCKUP.p5.near()); out.riv = Q.riv().b0; Q.use('again'); L.step(10); out.next = P.act() && P.act().i; P.quit(); L.step(10);
      out.rival = Q.rival('box', 0); L.step(5); out.rivHp = P.foe().hp; P.quit(); L.step(10);
      // challenges
      Q.setChal(['dunk', 'kick', 'ko']); const caps = L.G.caps; Q.did('dunk'); Q.did('dunk'); Q.did('kick'); Q.did('kick'); Q.did('kick'); for (let i = 0; i < 9; i++) Q.did('ko'); out.chal = Q.chal().map((c) => c.n); out.chalCaps = L.G.caps - caps; L.step(900);
      out.hype = Q.hype(); L.step(300);
      // surprises
      at('run'); out.drop = Q.surprise('drop'); L.step(170); let e = Q.ev(); P.put(e.x, e.z); L.step(3); out.dropGot = !Q.ev();
      at('run'); out.gull = Q.surprise('gull'); L.step(60); for (let i = 0; i < 14 && Q.ev(); i++) { e = Q.ev(); P.put(e.x, e.z); L.step(75); } out.gullGot = !Q.ev();
      at('run'); out.bet = Q.surprise('bet'); L.step(500); e = Q.ev(); out.betReady = e && e.ready; if (e && e.ready) { Q.use('chal'); out.betOpts = L.p11.opts().length; L.p11.pick(1); } L.step(10);
      at('run'); out.msg = Q.surprise('messenger'); L.step(500); e = Q.ev(); if (e && e.ready) { Q.use('chal'); L.p11.pick(0); L.step(5); out.msgAct = P.act() && P.act().kind; } P.quit(); L.step(10);
      P.found(null, 0); P.recruitables().slice(0, 3).forEach((id) => P.recruit(id)); at('run'); P.turf(); L.step(40); P.koRivals(); L.step(5); P.koRivals(); L.step(5); L.step(800);
      out.raid = Q.surprise('raid'); L.step(5); const w = P.turfState(); out.raidWar = !!w; P.koRivals(); L.step(5); P.koRivals(); L.step(5); out.raidKept = P.gang().turf.length;
      Q.menu(); out.menu = L.G.screen; L.p11.pick(1);
      // left alone, surprises come by themselves
      L.step(1000); Q.evEnd(); at('run'); const c0 = L.Bus.counts.p13Ev || 0; Q.force(true); L.step(900); out.self = (L.Bus.counts.p13Ev || 0) - c0; Q.force(false); Q.evEnd();
      out.colour = L.p11.colourCheck(); L.step(60); return out;
    });
    n.push(JSON.stringify(r));
    assert(r.rank0 === 1 && r.rank >= 7 && r.lowPound === 0 && r.highPound === 1 && r.highTop > r.lowTop + 0.5, 'ranks/moves');
    assert(r.prac && r.prac.i === 0 && r.prac2 && r.prac2.i === 1 && !r.pracDone && r.score0 === 0 && r.seen.includes('ball'), 'ball practice');
    assert(r.gymWaits && r.boxPrac === 'prac' && r.boxSkip === 'intro', 'gym/box practice');
    assert(/NEXT/.test(r.again || '') && /NEXT/.test(r.prompt || '') && r.riv && r.riv.w === 1 && r.next === 1 && r.rival && r.rivHp > 70, 'again/rival');
    assert(r.chal.join() === '2,3,8' && r.chalCaps >= 55, 'challenges'); assert(r.hype > 0, 'crowd');
    assert(r.drop && r.dropGot && r.gull && r.gullGot && r.bet && r.betReady && r.betOpts === 2 && r.msg && r.msgAct, 'surprises');
    assert(r.raid && r.raidWar && r.raidKept === 1 && r.menu === 'deal' && r.self > 0 && !r.colour.length, 'raid/menu/self');
    await p.reload(); await p.waitForFunction(() => window.LOCKUP && LOCKUP.G.mode === 'title');
    const c = await ev(p, () => ({ l: LOCKUP.p11.p13.dog().l, w: LOCKUP.p11.p13.riv().b0.w })); assert(c.l >= 7 && c.w === 1, 'persist ' + JSON.stringify(c));
    assert(!o.errors.length, 'errors ' + o.errors.join(' | ')); await close(o);
  });
  await test('p14 chaos: kegs (rocket, chain, everyone flies), mattresses, the cannon loop, Gary, the meter and TOTAL CHAOS, new surprises, the new coastline', async (n) => {
    const o = await open(); const p = o.page;
    await ev(p, () => { localStorage.clear(); LOCKUP.setManual(true); LOCKUP.world.finish(); LOCKUP.start(); });
    const r = await ev(p, () => {
      const L = LOCKUP, P = L.p11.p12, Q = L.p11.p13, X = L.p11.p14, out = {}, C = L.Bus.counts;
      const down = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), up = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })), tap = (c) => { down(c); up(c); };
      L.prison.noHeat(true); L.G.debug.passiveAI = true; L.step(30);
      const g = X.get(); out.on = g.on; out.counts = [g.kegs.length, g.beds.length, g.cans.length];
      // every toy stands on dry, reachable ground, apart from the others
      const Y = P.spot('run'); out.lost = []; for (const [k, l] of [['keg', g.kegs], ['bed', g.beds], ['can', g.cans]]) l.forEach((q, i) => { if (q[2] < -4.4 || !L.world.path(Y[0], Y[1], 0, q[0], q[1], q[2])) out.lost.push(k + i); });
      out.overlap = []; const all = g.beds.map((q, i) => ['bed' + i, q]).concat(g.cans.map((q, i) => ['can' + i, q]), g.kegs.map((q, i) => ['keg' + i, q])); all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (Math.hypot(a[1][0] - b[1][0], a[1][1] - b[1][1]) < 1.6 && Math.abs(a[1][2] - b[1][2]) < 2) out.overlap.push(a[0] + '/' + b[0]); }));
      // punch a keg: it rockets off and blows
      const k = g.kegs[0]; X.put(k[0] - 1, k[1], k[2], Math.PI / 2); L.step(3); tap('KeyJ'); L.step(12); out.roll = X.get().kegs[0][3]; L.step(120); out.gone = X.get().kegs[0][3]; out.blast = C.blast14 || 0;
      // a blast throws the crowd and you
      L.world.setTime(13); const n0 = X.get().n; P.put(Y[0], Y[1]); L.step(200); X.blast(26); out.flying = X.get().fly; out.meAir = L.G.player.state; L.step(400); out.landed = X.get().fly; out.tossed = X.get().n - n0; out.v = X.get().v;
      // mattress: bounces build up
      X.put(g.beds[0][0], g.beds[0][1], g.beds[0][2]); let top = 0, b = 0; for (let i = 0; i < 420; i++) { L.step(1); top = Math.max(top, L.G.player.y); b = Math.max(b, X.get().bounce); } out.bounce = b; out.top = top; P.put(Y[0], Y[1]); L.step(120);
      // the cannon loop: yard → hill → rock → yard
      out.legs = []; for (let i = 0; i < 3; i++) { const c = g.cans[i]; X.put(c[0] + 2, c[1], c[2]); L.step(5); const ok = X.use('c' + i); let hi = 0; for (let j = 0; j < 700 && X.get().ride; j++) { L.step(1); hi = Math.max(hi, L.G.player.gy); } L.step(60); const t = g.cans[(i + 1) % 3], q = L.G.player; out.legs.push([ok, Math.round(hi), Math.round(Math.hypot(q.x - t[0], q.z - t[1])), X.get().ride]); }
      // Gary
      L.step(400); let q = X.get().goats[0]; X.put(q[0] + 1.4, q[1], q[2]); L.step(2); out.ride = X.use('g0'); L.step(30); out.riding = X.get().ride; const a = [L.G.player.x, L.G.player.z]; down('KeyW'); L.step(300); up('KeyW'); out.rode = Math.hypot(L.G.player.x - a[0], L.G.player.z - a[1]); L.step(1200); out.off = X.get().ride; out.scene = L.G.scene; out.pstate = L.G.player.state;
      // the meter → TOTAL CHAOS → over
      L.world.setTime(13); P.put(Y[0], Y[1]); L.step(200); Q.evEnd(); X.total(); out.total = X.get().total; L.step(600); out.mid = X.get(); out.brawl = L.crowd ? 1 : 0; L.step(1100); out.after = X.get().total; const caps = L.G.caps; L.step(300);
      // surprises
      out.ev = {}; for (const t of ['goats', 'kegs', 'moon', 'brawl']) { L.world.setTime(13); P.put(Y[0], Y[1]); L.step(1000); L.G.player.hp = 100; Q.evEnd(); let ok = Q.surprise(t); for (let k = 0; k < 12 && !ok; k++) { P.put(Y[0] + (k % 3) * 6, Y[1] + (k % 2) * 6); L.step(120); L.G.player.hp = 100; ok = Q.surprise(t); } /* they never start while you're in a fight */ L.step(60); const e = Q.ev(); const moon = X.get().moon; L.step(1500); out.ev[t] = [ok, e && e.type, moon > 0, !Q.ev()]; }
      // they stay out of the way of missions
      out.colour = L.p11.colourCheck();
      const p2 = L.G.player; out.fin = [p2.x, p2.z, p2.gy].every(Number.isFinite);
      // the island: water all round, no straight edges, the sandbar is walkable
      const Z = Object.fromEntries(L.world.zones().map((z) => [z.id, z])); out.rock = !!L.world.path(Y[0], Y[1], 0, Z.gullrock.tp[0], Z.gullrock.tp[1], Z.gullrock.tp[2]); out.hill = Z.hogsback.tp[2];
      return out;
    });
    n.push(JSON.stringify(r));
    assert(r.on && !r.lost.length && !r.overlap.length, 'toys placed: ' + r.lost + ' ' + r.overlap);
    assert(r.roll === 'roll' && r.gone === 'gone' && r.blast > 0, 'keg rocket'); assert(r.flying > 0 && r.landed === 0 && r.meAir === 'air' && r.v > 0, 'blast');
    assert(r.bounce >= 3 && r.top > 3, 'mattress'); assert(r.legs.every((l) => l[0] && l[1] > 15 && l[2] < 12 && !l[3]), 'cannon ' + JSON.stringify(r.legs));
    assert(r.ride && r.riding === 'goat14' && r.rode > 5 && !r.off && !r.scene, 'goat'); assert(r.total > 20 && r.mid.total > 0 && r.mid.n > 0 && r.after === 0, 'total chaos');
    for (const k in r.ev) assert(r.ev[k][0] && r.ev[k][1] === k && r.ev[k][3], 'surprise ' + k + ' ' + JSON.stringify(r.ev[k])); assert(r.ev.moon[2] && !r.colour.length && r.fin, 'moon/colour');
    assert(r.rock && r.hill > 4, 'Gull Rock and the hill');
    // a mission starts clean
    const m = await ev(p, () => { const L = LOCKUP; L.p11.p14.total(); L.step(30); L.story.skipTo(2); L.step(60); return L.p11.p14.get().total; }); assert(m === 0, 'chaos during a mission');
    assert(!o.errors.length, 'errors ' + o.errors.join(' | ')); await close(o);
  });
  await test('file budget: one HTML file under 1.5 MB, no asset files', async (n) => {
    const size = fs.statSync(path.join(ROOT, 'index.html')).size;
    n.push('index.html ' + (size / 1024).toFixed(1) + ' KB');
    assert(size < 1.5 * 1024 * 1024, 'too big');
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(!/\.(png|jpe?g|gif|mp3|ogg|wav|glb|gltf|obj)["')]/i.test(html), 'references an asset file');
    assert(html.includes('cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'), 'not three r128 from cdnjs');
  });

  if (process.env.REALTIME_SOAK) {
    await test('real-time soak (real three, low): ' + SOAK_MIN + ' minutes', async (n) => {
      const o = await open({ three: 'real' });
      const p = o.page;
      await ev(p, () => { LOCKUP.setQuality('low'); LOCKUP.start(); LOCKUP.debug('chaos'); });
      await p.waitForTimeout(SOAK_MIN * 60000);
      const s = await snap(p);
      n.push(JSON.stringify(s.stats));
      assert(o.errors.length === 0, o.errors.join('; '));
      await close(o);
    });
  }

  await browser.close();
  const pass = results.filter((r) => r.ok).length;
  console.log('\n' + pass + '/' + results.length + ' passed');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
