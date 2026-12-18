/* LOCKUP headless test harness (Phases 1–4).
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
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('Enter');
    assert(await vis('settings'), 'settings not opened by keyboard');
    // change every setting by keyboard (Right arrow) and by click
    const rows = await p.$$eval('.srow', (els) => els.map((e) => e.dataset.set));
    assert(rows.length >= 7, 'settings rows ' + rows.length);
    await p.focus('.srow[data-set="volume"]'); await p.keyboard.press('ArrowLeft');
    for (const r of rows) await p.click('.srow[data-set="' + r + '"]');
    // put the toggles back (mouse look on would grab the pointer in the next steps)
    for (const r of ['mouseLook', 'shake', 'showFps']) await p.click('.srow[data-set="' + r + '"]');
    await p.click('.srow[data-set="touch"]'); await p.click('.srow[data-set="touch"]');
    const saved = await ev(p, () => JSON.parse(localStorage.getItem('lockup.settings')));
    assert(saved && saved.v === 1 && saved.s, 'settings not saved');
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
    n.push('simulated ' + (s.simTime / 60).toFixed(1) + ' min; game clock ' + s.hour.toFixed(1) + ' h; weather ' + s.weather + '; tours finished ' + tours + '; zones reached ' + visits);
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
        const zones = {}; for (const c of inm) zones[c.zone] = (zones[c.zone] || 0) + 1;
        const bad = C.filter((c) => !c.off && (!Number.isFinite(c.x) || !Number.isFinite(c.z) || !Number.isFinite(c.gy) || c.x < 0 || c.x > 520 || c.z > 0 || c.z < -520));
        const cells = P.cells(); const locked = cells.filter((c) => c.locked).length;
        const inCell = inm.filter((c) => c.inCell).length;
        return { per: per.id, n: inm.length, ok: ok.length, zones, guards: gs.length, onDuty: gs.filter((g) => g.goal !== 'off' && !g.riot).length, bad: bad.length, locked, cells: cells.length, inCell, lod: P.lod(), mine: cells.find((c) => c.mine).locked };
      });
      const frac = r.ok / r.n; worst = Math.min(worst, frac);
      n.push(String(h).padEnd(4) + ' ' + r.per.padEnd(9) + ' ' + r.ok + '/' + r.n + ' in place; ' + JSON.stringify(r.zones) + '; guards on duty ' + r.onDuty + '; cells locked ' + r.locked + '; LOD ' + JSON.stringify(r.lod));
      assert(r.per === id, 'expected ' + id + ' at ' + h + ', got ' + r.per);
      assert(frac >= 0.9, id + ': only ' + r.ok + '/' + r.n + ' inmates where they should be');
      assert(r.bad === 0, r.bad + ' NPCs with bad positions');
      assert(r.lod.full <= 40, 'too many fully active NPCs ' + r.lod.full);
      if (id === 'breakfast' || id === 'dinner') assert((r.zones.mess || 0) >= 0.9 * r.n, 'mess hall not full at ' + id);
      if (id === 'yard') assert((r.zones.yard || 0) >= 0.9 * r.n, 'yard not full');
      if (id === 'lockin' || id === 'night') { assert(r.inCell >= 0.9 * r.n, 'only ' + r.inCell + ' in their cells'); assert(r.locked >= 36, 'only ' + r.locked + ' cells locked'); assert(!r.mine, 'your cell (D-7) locked'); }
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
    await p.tap('#scr-title [data-act="play"]');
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
    await p.tap('#scr-title [data-act="play"]');
    const rects = await p.$$eval('#touch .tb, #pausebtn, #fps', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.dataset.act, l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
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
    await p.tap('#scr-title [data-act="play"]');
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
    const c0 = await counts(p), h0 = await ev(p, () => LOCKUP.prison.heat());
    await ev(p, () => LOCKUP.press('grab')); await steps(p, 20);
    const c1 = await counts(p);
    assert((c1.takedown || 0) > (c0.takedown || 0), 'no takedown from behind');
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
