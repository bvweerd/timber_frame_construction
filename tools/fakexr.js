// A phone with augmented reality for the tests: put it in the page before its own scripts (page.addInitScript). The camera is 1.5 m above
// level ground and looks down a little; window.fakeXr aims, taps and drags as a person does. The picture shows behind the panel.
// This file is the same in every app that has it (npm run common).
(() => {
  /** @type {any} */ const w = window, eye = [0, 1.5, 0], tilt = -0.25;
  const shift = (/** @type {number[]} */ [x, y, z]) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]), point = (/** @type {number[]} */ [x, y, z]) => ({ x, y, z, w: 1 });
  const looking = () => { const c = Math.cos(tilt), s = Math.sin(tilt); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, ...eye, 1]); };
  /** The matrix of a finger that points at a place on the ground. @param {number[]} at x, z */
  const ray = ([x, z]) => { const d = [eye[0] - x, eye[1], eye[2] - z], l = Math.hypot(...d); return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, d[0] / l, d[1] / l, d[2] / l, 0, ...eye, 1]); };
  const flat = (/** @type {Float32Array} */ matrix) => ({ matrix, position: point([...matrix.slice(12, 15)]), orientation: { x: 0, y: 0, z: 0, w: 1 } });
  const lens = () => { const f = 1 / Math.tan(0.55), near = 0.03, far = 500; return new Float32Array([f / (innerWidth / innerHeight), 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]); };
  const xr = w.fakeXr = { ground: true, aim: [0, -4], high: 0, /** @type {any} */ session: null, fingers: [[0, -4]], /** @type {any} */ canvas: null,
    tap() { xr.session.dispatchEvent(new Event('select')); },
    async drag(/** @type {number[][]} */ from, /** @type {number[][]} */ to) {
      const s = xr.session, wait = () => new Promise((ok) => setTimeout(ok, 250)); xr.fingers = from; s.inputSources = from.map((_, i) => ({ targetRayMode: 'screen', targetRaySpace: { finger: i } }));
      s.dispatchEvent(Object.assign(new Event('selectstart'), { inputSource: s.inputSources[0] })); await wait();
      for (const k of [0.3, 0.6, 1]) { xr.fingers = from.map((p, i) => p.map((v, j) => v + (to[i][j] - v) * k)); await wait(); }
      s.dispatchEvent(Object.assign(new Event('selectend'), { inputSource: s.inputSources[0] })); s.inputSources = []; await wait();
    } };
  const frame = {
    getViewerPose: () => ({ transform: flat(looking()), views: [{ eye: 'none', projectionMatrix: lens(), transform: flat(looking()) }] }),
    getHitTestResults: () => (xr.ground ? [{ getPose: () => ({ transform: flat(shift([xr.aim[0], xr.high, xr.aim[1]])) }) }] : []),
    getPose: (/** @type {any} */ space) => ({ transform: flat(ray(xr.fingers[space.finger])) }),
  };
  class Session extends EventTarget {
    constructor() { super(); this.renderState = { baseLayer: null }; /** @type {any[]} */ this.inputSources = []; this.enabledFeatures = []; this.over = false; this.environmentBlendMode = 'alpha-blend'; this.visibilityState = 'visible'; }
    updateRenderState(/** @type {any} */ o) { Object.assign(this.renderState, o); }
    async requestReferenceSpace() { return {}; }
    async requestHitTestSource() { return { cancel() {} }; }
    requestAnimationFrame(/** @type {any} */ f) { return requestAnimationFrame((now) => { if (!this.over) f(now, frame); }); }
    cancelAnimationFrame(/** @type {number} */ n) { cancelAnimationFrame(n); }
    async end() { this.over = true; w.fakeXr.canvas?.remove(); this.dispatchEvent(new Event('end')); }
  }
  delete w.XRWebGLBinding; WebGL2RenderingContext.prototype.makeXRCompatible = async () => {}; // Chrome refuses it without a real device
  w.XRWebGLLayer = class { constructor(/** @type {any} */ _, /** @type {any} */ gl) { this.framebuffer = null; this.framebufferWidth = innerWidth; this.framebufferHeight = innerHeight; const c = xr.canvas = gl.canvas; if (!c.isConnected) { c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:49;background:#9db58a'; document.body.append(c); } } getViewport() { return { x: 0, y: 0, width: innerWidth, height: innerHeight }; } static getNativeFramebufferScaleFactor() { return 1; } };
  Object.defineProperty(navigator, 'xr', { configurable: true, value: { isSessionSupported: async () => true, requestSession: async () => (xr.session = new Session()), addEventListener() {} } });
})();
