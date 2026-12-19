(function (SM) {
  'use strict';
  // 起動：タイトル画面、なまえ選び、はじめから／つづきから、テスト用のフック。
  const ui = SM.ui, world = SM.world, gfx = SM.gfx, W = SM.W, H = SM.H;
  const A = () => SM.audio;

  const NAMES = [['ソラ', 'hero'], ['ヒカリ', 'heroF'], ['ミナト', 'hero'], ['ツムギ', 'heroF']];
  const STARS = Array.from({ length: 90 }, (_, i) => [Math.floor(SM.hash(i, 1, 9) * W * 2) / 2, Math.floor(SM.hash(i, 2, 9) * H * 2) / 2, SM.hash(i, 3, 9) * 6.28]);
  const SHOW = [[4, 32], [7, 80], [32, 128]];

  // ---------- タイトル画面 ----------
  let tt = 0;
  const title = {
    enter() { tt = 0; },
    update(dt) { tt += dt; },
    drawWorld(g) {
      const sky = g.createLinearGradient(0, 0, 0, 90);
      sky.addColorStop(0, '#100e36'); sky.addColorStop(.55, '#41367e'); sky.addColorStop(1, '#f59893');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      for (let i = 0; i < STARS.length; i++) {
        const [x, y, p] = STARS[i], on = Math.sin(tt / 450 + p) > 0.2, big = i % 5 === 0;
        g.fillStyle = on ? '#fff6c8' : '#5b50a8';
        g.fillRect(x, y, big ? 1 : 0.5, big ? 1 : 0.5);
        if (big && on) { g.fillStyle = '#9a8fe0'; g.fillRect(x - 0.5, y + 0.25, 2, 0.5); g.fillRect(x + 0.25, y - 0.5, 0.5, 2); }
      }
      // 尾根の向こうの町と、手前の湖に映る灯り
      for (let x = 0; x < W; x++) {
        const y = Math.round(69 + 6 * Math.sin(x / 16) + 3 * Math.sin(x / 6));
        g.fillStyle = '#554080'; g.fillRect(x, y, 1, 90 - y);
        g.fillStyle = '#2c235d'; g.fillRect(x, 75 + Math.round(Math.sin(x / 11) * 4), 1, 15);
      }
      g.fillStyle = '#191744'; g.fillRect(0, 85, W, H - 85);
      for (let x = 0; x < W; x += 6) {
        const y = 83 - Math.floor(SM.hash(x, 3, 4) * 6);
        g.fillStyle = '#191744'; g.fillRect(x, y, 6, 86 - y);
        for (let i = 0; i < 3; i++) g.fillRect(x + i, y - i, 6 - i * 2, 1);
        g.fillStyle = '#ffd889'; g.fillRect(x + 2, y + 1, 1, 1.5);
        g.fillStyle = '#756197'; g.fillRect(x + SM.rnd(Math.sin(tt / 500 + x)), 87 + x % 11, 3, .5);
      }
      SHOW.forEach(([id, x], i) => SM.drawSprite(g, id, x, 60 + SM.rnd(Math.sin(tt / 520 + i * 2) * 2), 1));
    },
    drawUI(h) {
      const glow = h.createRadialGradient(80, 26, 4, 80, 26, 70);
      glow.addColorStop(0, 'rgba(255,228,90,0.22)'); glow.addColorStop(1, 'rgba(255,228,90,0)');
      h.fillStyle = glow; h.fillRect(0, 0, W, 90);
      gfx.text(h, '星灯り', 81, 9, '#7a5a10', 22, 'center');
      gfx.text(h, '星灯り', 80, 8, '#ffe45a', 22, 'center');
      gfx.text(h, 'モンスターズ', 81, 33, '#3d3480', 13, 'center');
      gfx.text(h, 'モンスターズ', 80, 32, '#fff', 13, 'center');
    }
  };

  // ---------- はじめる ----------
  async function startGame(state, isNew) {
    await SM.fadeTo(1, SM.cfg.fast ? 30 : 350);
    SM.state = state;
    world.enter(state.map, state.x, state.y, state.dir);
    await SM.fadeTo(0, SM.cfg.fast ? 30 : 450);
    if (isNew) await SM.story.intro();
  }

  async function pickName() {
    const under = h => {
      gfx.text(h, 'あなたの なまえを えらんでください', 80, 70, '#fff', 8, 'center');
    };
    for (;;) {
      const i = await ui.list({ items: NAMES.map(n => n[0]), x: 52, y: 84, w: 56, rows: 4, under, cancel: true });
      if (i < 0) return null;
      const [name, look] = NAMES[i];
      const yes = await ui.ask(name + 'で よろしいですか?');
      if (yes === 0) return { name, look };
    }
  }

  async function titleMenu() {
    let sel = 0;
    for (;;) {
      const has = SM.save.exists();
      const items = [];
      if (has) items.push({ k: 'cont', t: 'つづきから' });
      items.push({ k: 'new', t: 'はじめから' }, { k: 'cfg', t: 'せってい' });
      const i = await ui.list({ items: items.map(q => q.t), x: 46, y: 92, w: 68, rows: 3, start: sel, cancel: false });
      sel = i;
      const k = items[i].k;
      if (k === 'cfg') { await ui.settings(() => SM.save.saveSettings()); continue; }
      if (k === 'cont') {
        const s = SM.save.load();
        if (s) { await startGame(s, false); return; }
        await ui.say('きろくを よみこめなかった…');
        continue;
      }
      if (has) {
        const yes = await ui.ask('きろくが のこっています。\nけして はじめから あそびますか?', ['はい', 'いいえ']);
        if (yes !== 0) continue;
      }
      const p = await pickName();
      if (!p) continue;
      SM.save.clear();
      await startGame(SM.newState(p.name, p.look), true);
      return;
    }
  }

  // ---------- テスト用のフック（ゲームの動きには影響しない） ----------
  SM.test = {
    state: () => SM.state,
    info: () => world.info(),
    // いまの位置から (tx,ty) までの歩き方。ワープ・トリガー・くさむら以外を通る道を優先する
    path(tx, ty, opt) {
      const m = world.map, h = world.hero, avoid = new Set();
      opt = opt || {};
      for (const w of m.warps) for (let y = w.y; y < w.y + w.h; y++) for (let x = w.x; x < w.x + w.w; x++) avoid.add(x + ',' + y);
      for (const q of m.triggers) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) avoid.add(x + ',' + y);
      const key = (x, y) => x + ',' + y, start = key(h.x, h.y), prev = { [start]: null }, q = [[h.x, h.y]];
      const grass = (x, y) => { const c = world.tileAt(x, y); return c === ',' || c === ':'; };
      while (q.length) {
        const [x, y] = q.shift();
        if (x === tx && y === ty) break;
        for (const d of ['up', 'down', 'left', 'right']) {
          const [dx, dy] = world.DV[d], nx = x + dx, ny = y + dy, k = key(nx, ny);
          if (k in prev || world.blocked(nx, ny, h)) continue;
          const goal = nx === tx && ny === ty;
          if (!goal && avoid.has(k)) continue;
          if (!goal && opt.noGrass && grass(nx, ny)) continue;
          prev[k] = [x, y, d]; q.push([nx, ny]);
        }
      }
      const g = key(tx, ty);
      if (!(g in prev)) return null;
      const out = [];
      for (let c = prev[g]; c; c = prev[key(c[0], c[1])]) out.unshift(c[2]);
      return out;
    },
    tp(x, y, dir) { world.heroStand(x, y, dir); },
    config(o) { Object.assign(SM.cfg, o); },
    seed(n) { SM.rng.seed(n); }
  };

  // ---------- 起動 ----------
  function updateJourney() {
    if (!SM.state || !world.map) return;
    const f = SM.state.flags, b = SM.battle.B;
    const goal = b ? (b.waiting ? 'コマンドを タップしても選べるよ' : 'わざの相性は ◎ 強い ・ △ 弱い')
      : !f.starter ? '星読堂で ミオ博士に会おう'
      : !f.shard ? 'ほしくず洞で ほしのかけらを探そう'
      : !f.badge ? '町の南の 試練場に挑もう'
      : !f.legend ? 'ほしくず洞の ほこらへ戻ろう'
      : !f.rematch ? '試練場で カナメに再挑戦しよう' : 'なかまを育てて ほしノートを広げよう';
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el.textContent !== text) el.textContent = text;
    };
    set('place', world.map.name);
    set('journal', 'ほしノート  ' + Object.keys(SM.state.caught).length + ' / ' + SM.CREATURES.length);
    set('goal', goal);
  }

  function boot() {
    const cv = document.getElementById('game');
    gfx.init(cv);
    SM.save.loadSettings();
    A().setSfx(SM.cfg.sfx); A().setBgm(SM.cfg.bgm);
    SM.bindKeys(); SM.bindPad();
    setInterval(updateJourney, 250);
    const fit = () => gfx.resize();
    addEventListener('resize', fit);
    addEventListener('orientationchange', fit);
    if (globalThis.ResizeObserver) new ResizeObserver(fit).observe(cv.parentElement);
    // タッチでは pointerdown でなく pointerup が音声解禁の操作になる端末もある。
    document.addEventListener('pointerup', () => A().unlock());
    const pause = () => { SM.input.releaseAll(); world.dismissMilestone(); A().suspend(); };
    const resume = () => { if (!document.hidden && A().paused) A().resume(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else resume(); });
    addEventListener('pagehide', pause);
    addEventListener('pageshow', resume);
    SM.setScene(title);
    A().music('title');
    SM.start();
    titleMenu();
  }

  const go = () => { try { boot(); } catch (e) { console.error(e); const m = document.getElementById('err'); if (m) { m.hidden = false; m.textContent = '起動に失敗しました: ' + e.message; } } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})(globalThis.SM = globalThis.SM || {});
