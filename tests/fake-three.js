/* Fake three.js for the headless harness: every class, property and method exists and
   does nothing, so the whole game (simulation, AI, input, menus, HUD) runs fast without WebGL.
   Values written to an object are stored and read back; numbers read from it are 0. */
(function () {
  function make() {
    const store = {};
    const target = function () {};
    const p = new Proxy(target, {
      get(t, k) {
        if (k === Symbol.toPrimitive) return () => 0;
        if (k === Symbol.iterator) return function* () {};
        if (k === 'then') return undefined;
        if (k === 'toJSON') return () => ({});
        if (k in store) return store[k];
        const v = make(); store[k] = v; return v;
      },
      set(t, k, v) { store[k] = v; return true; },
      has() { return true; },
      apply() { return p; },
      construct() { return make(); }
    });
    return p;
  }
  const special = {
    WebGLRenderer: function () { const r = make(); r.domElement = document.createElement('canvas'); r.getPixelRatio = () => 1; return r; },
    REVISION: '128-fake'
  };
  window.THREE = new Proxy({}, { get(t, k) { if (k in special) return special[k]; if (!(k in t)) t[k] = function () { return make(); }; return t[k]; } });
  window.__FAKE_THREE = true;
})();
