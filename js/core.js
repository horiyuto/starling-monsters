(function (SM) {
  'use strict';
  // 共通の土台：乱数・入力・画面・補間アニメ・メインループ
  SM.VERSION = '1.0.0';
  SM.W = 160; SM.H = 144; SM.TS = 16; // 論理解像度（ゲーム画面は 10×9 タイル）
  SM.FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic UI","Yu Gothic","Meiryo","Noto Sans JP","Noto Sans CJK JP","MS Gothic",sans-serif';
  SM.cfg = { speed: 2, bgm: true, sfx: true, fast: false, walk: 1 }; // speed=文字送り(1〜3) fast=テスト用の即時表示 walk=歩く速さの倍率

  // ---- 乱数（テストで固定できる） ----
  SM.rng = {
    s: (Math.random() * 4294967296) >>> 0,
    seed(n) { this.s = n >>> 0; },
    next() {
      let t = (this.s = (this.s + 0x6D2B79F5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(this.next() * n); },
    range(a, b) { return a + this.int(b - a + 1); },
    chance(p) { return this.next() < p; },
    pick(a) { return a[this.int(a.length)]; },
    weighted(list, fn) {
      let sum = 0; for (const e of list) sum += fn(e);
      let r = this.next() * sum;
      for (const e of list) { r -= fn(e); if (r < 0) return e; }
      return list[list.length - 1];
    }
  };
  SM.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  SM.lerp = (a, b, t) => a + (b - a) * t;
  SM.copy = o => JSON.parse(JSON.stringify(o));
  SM.hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---- 補間アニメ（await できる） ----
  SM.tweens = [];
  SM.tween = (ms, fn) => new Promise(res => {
    const d = SM.cfg.fast ? Math.min(ms, 30) : ms;
    SM.tweens.push({ t: 0, d: Math.max(1, d), fn, res });
  });
  SM.wait = ms => SM.tween(ms, null);
  SM.updateTweens = dt => {
    for (const w of SM.tweens.slice()) {
      w.t += dt;
      const k = Math.min(1, w.t / w.d);
      if (w.fn) w.fn(k);
      if (k >= 1) { const i = SM.tweens.indexOf(w); if (i >= 0) SM.tweens.splice(i, 1); w.res(); }
    }
  };

  // ---- 画面効果 ----
  SM.fx = { fade: 0, fadeColor: '#000', flash: 0, flashColor: '#fff', sx: 0, sy: 0 };
  SM.fadeTo = (to, ms, color) => {
    if (color) SM.fx.fadeColor = color;
    const from = SM.fx.fade;
    return SM.tween(ms, k => { SM.fx.fade = from + (to - from) * k; });
  };
  SM.flash = async (n, ms, color) => {
    SM.fx.flashColor = color || '#fff';
    for (let i = 0; i < n; i++) {
      await SM.tween(ms, k => { SM.fx.flash = 1 - k; });
    }
    SM.fx.flash = 0;
  };
  SM.shake = async (power, ms) => {
    await SM.tween(ms, k => { const a = (1 - k) * power; SM.fx.sx = Math.round((SM.rng.next() - .5) * 2 * a); SM.fx.sy = Math.round((SM.rng.next() - .5) * 2 * a); });
    SM.fx.sx = SM.fx.sy = 0;
  };

  // ---- 入力（キーボード・タッチ共通） ----
  const DIRS = new Set(['up', 'down', 'left', 'right']);
  const Input = SM.input = {
    held: {}, stack: [], timers: {},
    top() { return this.stack[this.stack.length - 1]; },
    push(h) { this.stack.push(h); return h; },
    remove(h) { const i = this.stack.indexOf(h); if (i >= 0) this.stack.splice(i, 1); },
    press(n) {
      if (this.held[n]) return;
      this.held[n] = performance.now() + Math.random() * 0.001;
      SM.audio.unlock();
      this.emit(n);
      if (DIRS.has(n)) this.timers[n] = setTimeout(() => this.rep(n), 340);
    },
    rep(n) { if (!this.held[n]) return; this.emit(n); this.timers[n] = setTimeout(() => this.rep(n), 105); },
    release(n) { delete this.held[n]; clearTimeout(this.timers[n]); },
    releaseAll() { for (const n of Object.keys(this.held)) this.release(n); },
    emit(n) { const h = this.top(); if (h && h.key) h.key(n); },
    dir() {
      let best = null, t = -1;
      for (const d of DIRS) if (this.held[d] && this.held[d] > t) { best = d; t = this.held[d]; }
      return best;
    }
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyZ: 'a', Space: 'a', Enter: 'a', KeyJ: 'a', KeyX: 'b', Backspace: 'b', KeyK: 'b', Escape: 'menu', KeyM: 'menu', Tab: 'menu'
  };
  SM.bindKeys = () => {
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const n = KEYMAP[e.code];
      if (!n) return;
      e.preventDefault();
      if (e.repeat) return;
      Input.press(n);
    });
    addEventListener('keyup', e => { const n = KEYMAP[e.code]; if (n) { e.preventDefault(); Input.release(n); } });
    addEventListener('blur', () => Input.releaseAll());
  };

  // 画面上のボタン（ポインターイベントでマルチタッチ対応）
  SM.bindPad = () => {
    const $ = id => document.getElementById(id);
    const hold = (el, name) => {
      if (!el) return;
      const on = e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ } el.classList.add('on'); Input.press(name); };
      const off = e => { e.preventDefault(); el.classList.remove('on'); Input.release(name); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('lostpointercapture', off);
      el.addEventListener('contextmenu', e => e.preventDefault());
    };
    hold($('btn-a'), 'a'); hold($('btn-b'), 'b'); hold($('btn-menu'), 'menu');
    const pad = $('dpad');
    if (pad) {
      let cur = null; const pid = { id: null };
      const setDir = d => {
        if (d === cur) return;
        if (cur) { Input.release(cur); pad.classList.remove('d-' + cur); }
        cur = d;
        if (cur) { pad.classList.add('d-' + cur); Input.press(cur); }
      };
      const calc = e => {
        const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        if (Math.hypot(dx, dy) < r.width * 0.12) return null;
        return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      };
      pad.addEventListener('pointerdown', e => { e.preventDefault(); pid.id = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* 無視 */ } setDir(calc(e)); });
      pad.addEventListener('pointermove', e => { if (e.pointerId === pid.id) { e.preventDefault(); setDir(calc(e)); } });
      const end = e => { if (e.pointerId === pid.id) { e.preventDefault(); pid.id = null; setDir(null); } };
      pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
      pad.addEventListener('lostpointercapture', end);
      pad.addEventListener('contextmenu', e => e.preventDefault());
    }
    // 画面タップは音声の解禁だけ行う
    const cv = $('game');
    if (cv) cv.addEventListener('pointerdown', e => { e.preventDefault(); SM.audio.unlock(); });
    for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  };

  // ---- 描画（低解像度の世界 → 拡大 → 高解像度でUI） ----
  const gfx = SM.gfx = {
    s: 1,
    init(canvas) {
      this.cv = canvas;
      this.h = canvas.getContext('2d');
      this.lo = document.createElement('canvas'); this.lo.width = SM.W; this.lo.height = SM.H;
      this.g = this.lo.getContext('2d');
      this.g.imageSmoothingEnabled = false;
      this.resize();
    },
    resize() {
      const host = this.cv.parentElement, dpr = Math.max(1, globalThis.devicePixelRatio || 1);
      const aw = Math.max(80, host.clientWidth), ah = Math.max(72, host.clientHeight);
      let s = Math.min(aw / SM.W, ah / SM.H) * dpr;
      const fl = Math.floor(s);
      if (s - fl < 0.5 && fl >= 1) s = fl; // 端数が小さければ整数倍、大きければ少し拡大してすき間を減らす
      this.s = Math.max(1, s);
      this.cv.width = Math.round(SM.W * this.s); this.cv.height = Math.round(SM.H * this.s);
      this.cv.style.width = (this.cv.width / dpr) + 'px'; this.cv.style.height = (this.cv.height / dpr) + 'px';
      this.g.imageSmoothingEnabled = false;
    },
    present() {
      const h = this.h; h.setTransform(1, 0, 0, 1, 0, 0);
      h.imageSmoothingEnabled = false;
      h.drawImage(this.lo, 0, 0, SM.W, SM.H, SM.fx.sx * this.s, SM.fx.sy * this.s, this.cv.width, this.cv.height);
      h.setTransform(this.s, 0, 0, this.s, 0, 0);
    },
    text(c, str, x, y, col, size, align) {
      c.font = '700 ' + (size || 8) + 'px ' + SM.FONT;
      c.textBaseline = 'top'; c.textAlign = align || 'left';
      c.fillStyle = col || '#fff';
      c.fillText(str, x, y);
    },
    textW(str, size) {
      const c = this.h; c.save(); c.font = '700 ' + (size || 8) + 'px ' + SM.FONT; const w = c.measureText(str).width; c.restore(); return w;
    },
    box(c, x, y, w, h, o) {
      o = o || {};
      c.fillStyle = o.edge || '#f4e6a6';
      c.fillRect(x + 1, y, w - 2, h); c.fillRect(x, y + 1, w, h - 2);
      c.fillStyle = o.bg || '#15122f';
      c.fillRect(x + 2, y + 1, w - 4, h - 2); c.fillRect(x + 1, y + 2, w - 2, h - 4);
      c.fillStyle = o.in || '#3d3480';
      c.fillRect(x + 2, y + 2, w - 4, 1);
    },
    bar(c, x, y, w, frac, col, bg) {
      c.fillStyle = bg || '#2a2552'; c.fillRect(x, y, w, 3);
      c.fillStyle = col; c.fillRect(x, y, Math.max(frac > 0 ? 1 : 0, Math.round(w * SM.clamp(frac, 0, 1))), 3);
    },
    tri(c, x, y, col, dir) {
      c.fillStyle = col; c.beginPath();
      if (dir === 'down') { c.moveTo(x, y); c.lineTo(x + 5, y); c.lineTo(x + 2.5, y + 3); } else { c.moveTo(x, y); c.lineTo(x + 3, y + 2.5); c.lineTo(x, y + 5); }
      c.closePath(); c.fill();
    }
  };

  // ---- メインループ ----
  SM.layers = [];
  SM.scene = null;
  SM.setScene = s => { SM.scene = s; if (s && s.enter) s.enter(); };
  let last = 0;
  SM.step = dt => {
    SM.updateTweens(dt);
    if (SM.scene && SM.scene.update) SM.scene.update(dt);
    for (const l of SM.layers.slice()) if (l.update) l.update(dt);
  };
  SM.render = () => {
    const g = gfx.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b0a1c'; g.fillRect(0, 0, SM.W, SM.H);
    if (SM.scene && SM.scene.drawWorld) SM.scene.drawWorld(g);
    gfx.present();
    const h = gfx.h;
    if (SM.scene && SM.scene.drawUI) SM.scene.drawUI(h);
    for (const l of SM.layers) l.draw(h);
    if (SM.fx.flash > 0.01) { h.globalAlpha = SM.fx.flash; h.fillStyle = SM.fx.flashColor; h.fillRect(0, 0, SM.W, SM.H); h.globalAlpha = 1; }
    if (SM.fx.fade > 0.01) { h.globalAlpha = Math.min(1, SM.fx.fade); h.fillStyle = SM.fx.fadeColor; h.fillRect(0, 0, SM.W, SM.H); h.globalAlpha = 1; }
  };
  SM.loop = ts => {
    const dt = Math.min(50, last ? ts - last : 16); last = ts;
    try { SM.step(dt); SM.render(); } catch (e) { console.error(e); }
    requestAnimationFrame(SM.loop);
  };
  SM.start = () => { requestAnimationFrame(SM.loop); };
})(globalThis.SM = globalThis.SM || {});
