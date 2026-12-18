(function (SM) {
  'use strict';
  // 画面まわりのUI部品：会話・メニュー・なかま・どうぐ・ショップ・ずかん・設定など。
  // どの部品も「レイヤー」として描かれ、入力は SM.input のスタックの一番上だけが受け取る。
  // 使う側は Promise を await するだけでよい（例: const i = await SM.ui.choose([...])）。
  const gfx = SM.gfx, clamp = SM.clamp, W = SM.W, H = SM.H;
  const ui = SM.ui = {};
  const A = () => SM.audio;

  const open = l => { SM.layers.push(l); if (l.key) SM.input.push(l); return l; };
  const close = l => { const i = SM.layers.indexOf(l); if (i >= 0) SM.layers.splice(i, 1); SM.input.remove(l); };
  ui.open = open; ui.close = close;

  // 入力を受けない背景用レイヤー。画面をまたぐ操作の間だけ背景を出し続けるのに使う
  ui.screen = draw => { const l = { draw }; SM.layers.push(l); l.close = () => close(l); return l; };

  // ---- 文字の折り返し ----
  const cwCache = new Map();
  const cw = ch => { let w = cwCache.get(ch); if (w == null) { w = gfx.textW(ch, 8); cwCache.set(ch, w); } return w; };
  const NOHEAD = '、。，．！？!?）」』】…ー・ぁぃぅぇぉっゃゅょァィゥェォッャュョ';
  ui.wrap = (text, maxW) => {
    const out = []; let cur = '', w = 0;
    for (const ch of String(text)) {
      const c = cw(ch);
      if (w + c > maxW && cur) {
        if (NOHEAD.includes(ch)) { cur += ch; w += c; continue; }
        out.push(cur); cur = ''; w = 0;
      }
      cur += ch; w += c;
    }
    out.push(cur);
    return out;
  };
  const fill = t => String(t).replace(/\{name\}/g, (SM.state && SM.state.name) || 'きみ');
  ui.fill = fill;
  const wrapCache = new Map();
  const wrapC = (t, w) => { const k = w + '|' + t; let v = wrapCache.get(k); if (!v) { v = fill(t).split('\n').flatMap(s => ui.wrap(s, w)); wrapCache.set(k, v); } return v; };

  // ---- 会話ウィンドウ ----
  // text: 文字列か配列（配列は1要素ずつ別ページ）。o.auto=ms で自動送り、o.bare=枠を描かない、o.hold=最後で閉じない
  function sayLayer(text, o) {
    o = o || {};
    const items = Array.isArray(text) ? text : [text];
    const pages = [];
    for (const t of items) {
      const lines = wrapC(t, 144);
      for (let i = 0; i < Math.max(1, lines.length); i += 3) pages.push(lines.slice(i, i + 3));
    }
    let pi = 0, acc = 0, idle = 0, blink = 0, fin = false, blip = 0;
    let resClosed, resTyped;
    const closed = new Promise(r => { resClosed = r; });
    const typed = new Promise(r => { resTyped = r; });
    const total = () => pages[pi].reduce((n, l) => n + l.length, 0);
    const auto = o.auto != null ? o.auto : (SM.cfg.fast ? 30 : 0);
    const last = () => pi === pages.length - 1;
    const next = () => {
      if (!last()) { pi++; acc = 0; fin = false; idle = 0; blip = 0; }
      else if (!o.hold) { L.close(); }
    };
    const L = {
      closed, typed,
      close() { close(L); resClosed(); },
      tap(x, y) { if (y >= 100) L.key('a'); },
      draw(h) {
        if (!o.bare) gfx.box(h, 2, 100, 156, 42);
        let left = Math.floor(acc);
        pages[pi].forEach((ln, i) => {
          const s = ln.slice(0, Math.max(0, left)); left -= ln.length;
          if (s) gfx.text(h, s, 8, 105 + i * 12, o.col || '#fff');
        });
        if (fin && !auto && !(o.hold && last()) && blink % 800 < 500) gfx.tri(h, 147, 133, '#ffe45a', 'down');
      },
      update(dt) {
        blink += dt;
        if (!fin) {
          const t = total(), before = Math.floor(acc);
          acc += SM.cfg.fast ? 1e6 : dt / 1000 * 18 * SM.cfg.speed;
          if (!SM.cfg.fast && SM.cfg.speed < 3 && Math.floor(acc) - before > 0) { blip += Math.floor(acc) - before; if (blip >= 3) { blip = 0; A().sfx('text'); } }
          if (acc >= t) { acc = t; fin = true; idle = 0; if (last()) resTyped(); }
        } else if (auto && !(o.hold && last())) {
          idle += dt;
          if (idle >= auto) next();
        }
      },
      key(n) {
        if (n !== 'a' && n !== 'b') return;
        if (!fin) { acc = total(); return; }
        if (o.hold && last()) return;
        next();
      }
    };
    open(L);
    return L;
  }
  ui.sayLayer = sayLayer;
  ui.say = (text, o) => sayLayer(text, o).closed;

  // ---- 選択メニュー（リスト）----
  // items: 文字列か {t, r(右がわの文字), dim, col} の配列（関数でもよい）。選んだ番号、キャンセルなら -1
  const norm = e => (typeof e === 'string' ? { t: e } : e);
  ui.list = o => new Promise(res => {
    let sel = o.start || 0, top = 0;
    const items = () => (typeof o.items === 'function' ? o.items() : o.items).map(norm);
    const lh = o.lh || 12, vis = o.rows || 8;
    const geo = it => {
      const rows = Math.min(vis, it.length), hh = rows * lh + 8;
      const w = o.w || Math.ceil(Math.max(20, ...it.map(e => gfx.textW(e.t, 8) + (e.r ? gfx.textW(e.r, 8) + 8 : 0))) + 20);
      return { rows, hh, w, x: o.x != null ? o.x : W - 2 - w, y: o.y != null ? o.y : 98 - hh };
    };
    const fit = it => {
      sel = clamp(sel, 0, Math.max(0, it.length - 1));
      const rows = Math.min(vis, it.length);
      top = clamp(top, 0, Math.max(0, it.length - rows));
      if (sel < top) top = sel;
      if (sel >= top + rows) top = sel - rows + 1;
    };
    const L = {
      draw(h) {
        const it = items(); fit(it);
        const g = geo(it);
        if (o.under) o.under(h, sel, it);
        if (o.box !== false) gfx.box(h, g.x, g.y, g.w, g.hh);
        for (let r = 0; r < g.rows; r++) {
          const e = it[top + r]; if (!e) break;
          const ty = g.y + 5 + r * lh, col = e.dim ? '#7c76a6' : (e.col || '#fff');
          gfx.text(h, e.t, g.x + 11, ty, col);
          if (e.r) gfx.text(h, e.r, g.x + g.w - 6, ty, e.dim ? '#7c76a6' : '#ffe9a0', 8, 'right');
          if (top + r === sel) gfx.tri(h, g.x + 4, ty + 1.5, '#ffe45a', 'right');
        }
        if (it.length > g.rows) {
          if (top > 0) gfx.tri(h, g.x + g.w - 9, g.y + 1, '#ffe45a', 'down');
          if (top + g.rows < it.length) gfx.tri(h, g.x + g.w - 9, g.y + g.hh - 4, '#ffe45a', 'down');
        }
        if (o.desc) { const d = o.desc(sel, it); if (d != null) ui.descBox(h, d); }
      },
      tap(x, y) {
        const it = items(); fit(it);
        const g = geo(it);
        if (x < g.x || x >= g.x + g.w || y < g.y || y >= g.y + g.hh || !g.rows) return;
        sel = top + clamp(Math.floor((y - g.y - 4) / lh), 0, g.rows - 1);
        if (o.onMove) o.onMove(sel);
        L.key('a');
      },
      key(k) {
        const it = items(); if (!it.length) { if (k === 'b' || k === 'menu' || k === 'a') done(-1); return; }
        if (k === 'up' || k === 'down') {
          sel = (sel + (k === 'up' ? -1 : 1) + it.length) % it.length;
          A().sfx('move'); if (o.onMove) o.onMove(sel);
        } else if ((k === 'left' || k === 'right') && o.side) {
          if (o.side(sel, k === 'left' ? -1 : 1, it)) A().sfx('move');
        } else if (k === 'a') {
          if (o.onA && o.onA(sel, it)) return;
          if (it[sel].dim && !o.allowDim) { A().sfx('bump'); return; }
          A().sfx('ok'); done(sel);
        } else if ((k === 'b' || k === 'menu') && o.cancel !== false) { A().sfx('cancel'); done(-1); }
      }
    };
    const done = v => { close(L); res(v); };
    open(L);
  });
  ui.choose = ui.list;

  // 「はい／いいえ」など：文章を出したまま選ばせる。Bキャンセルは最後の項目として返す
  ui.ask = async (text, labels, o) => {
    o = o || {}; labels = labels || ['はい', 'いいえ'];
    const s = sayLayer(text, { hold: true, bare: o.bare });
    await s.typed;
    let i = await ui.list(Object.assign({ items: labels, cancel: true, y: o.y }, o.list || {}));
    if (i < 0) i = labels.length - 1;
    s.close();
    return i;
  };

  // 下の説明ウィンドウ
  ui.descBox = (h, text) => {
    gfx.box(h, 2, 100, 156, 42);
    wrapC(text, 144).slice(0, 3).forEach((ln, i) => gfx.text(h, ln, 8, 105 + i * 12, '#fff'));
  };

  // 個数えらび
  ui.qty = o => new Promise(res => {
    let n = 1;
    const L = {
      draw(h) {
        const w = 100, x = 30, y = 52;
        gfx.box(h, x, y, w, 34);
        gfx.text(h, o.label || '', x + 7, y + 5, '#cfc7ff');
        gfx.text(h, '×' + String(n).padStart(2, ' '), x + 8, y + 19, '#fff');
        if (o.unit != null) gfx.text(h, n * o.unit + 'ルミ', x + w - 7, y + 19, '#ffe45a', 8, 'right');
        gfx.tri(h, x + 42, y + 17, '#ffe45a', 'down'); gfx.tri(h, x + 42, y + 29, '#ffe45a', 'down');
      },
      key(k) {
        const m = Math.max(1, o.max);
        if (k === 'up') n = n >= m ? 1 : n + 1;
        else if (k === 'down') n = n <= 1 ? m : n - 1;
        else if (k === 'right') n = Math.min(m, n + 10);
        else if (k === 'left') n = Math.max(1, n - 10);
        else if (k === 'a') { A().sfx('ok'); close(L); res(n); return; }
        else if (k === 'b' || k === 'menu') { A().sfx('cancel'); close(L); res(0); return; }
        A().sfx('move');
      }
    };
    open(L);
  });

  // ---- 共通パーツ ----
  ui.hpCol = f => (f > 0.5 ? '#5be07a' : f > 0.2 ? '#ffd23a' : '#ff5a5a');
  ui.panel = (h, o) => gfx.box(h, 0, 0, W, H, Object.assign({ bg: '#100d28', edge: '#3d3480' }, o || {}));
  ui.chip = (h, x, y, t) => {
    const T = SM.TYPES[t];
    h.fillStyle = T.dk; h.fillRect(x, y, 11, 10);
    h.fillStyle = T.col; h.fillRect(x + 0.5, y + 0.5, 10, 9);
    h.fillStyle = T.dk; h.fillRect(x + 0.5, y + 9, 10, 0.5); h.fillRect(x + 10, y + 0.5, 0.5, 9);
    gfx.text(h, T.name, x + 1.5, y + 1, '#1a1030');
  };
  const ST = { sleep: ['ねむ', '#9ab8ff'], burn: ['ほて', '#ff9a5a'] };
  ui.stTag = (h, m, x, y) => { const s = ST[m.st]; if (s) gfx.text(h, s[0], x, y, s[1]); };
  const moneyText = () => SM.state.money + 'ルミ';

  function monRow(h, m, x, y, w, hh, o) {
    o = o || {};
    const dead = m.hp <= 0, mx = SM.maxHp(m);
    gfx.box(h, x, y, w, hh, { edge: o.sel ? '#ffe45a' : o.from ? '#ff9a3a' : '#7d72c8', bg: dead ? '#2a1228' : o.dim ? '#1a1735' : '#15122f' });
    SM.drawSprite(h, m.sp, x + 12, y + hh / 2 + 1, 0.5, dead);
    gfx.text(h, SM.nameOf(m), x + 24, y + 2, dead || o.dim ? '#c8a0a8' : '#fff');
    gfx.text(h, 'Lv' + m.lv, x + w - 6, y + 2, '#cfc7ff', 8, 'right');
    gfx.bar(h, x + 24, y + 13, 54, m.hp / mx, ui.hpCol(m.hp / mx));
    ui.stTag(h, m, x + 82, y + 10);
    gfx.text(h, m.hp + '/' + mx, x + w - 6, y + 10, '#cfc7ff', 8, 'right');
  }
  ui.monRow = monRow;

  // ---- なかま一覧（えらぶ）----
  // o.title 見出し / o.can(m,i) 選べるか / o.from 入れ替え元 / o.start 最初のカーソル / o.cancel=false でBを無効に
  ui.partyPick = o => new Promise(res => {
    o = o || {};
    const P = SM.state.party; let sel = clamp(o.start || 0, 0, P.length - 1);
    const L = {
      draw(h) {
        ui.panel(h);
        gfx.text(h, o.title || 'なかま', 6, 3, '#ffe45a');
        P.forEach((m, i) => monRow(h, m, 4, 14 + i * 21, 152, 20, { sel: i === sel, from: i === o.from, dim: o.can && !o.can(m, i) }));
      },
      key(k) {
        if (k === 'up' || k === 'down') { sel = (sel + (k === 'up' ? -1 : 1) + P.length) % P.length; A().sfx('move'); }
        else if (k === 'a') {
          if (o.can && !o.can(P[sel], sel)) { A().sfx('bump'); return; }
          A().sfx('ok'); close(L); res(sel);
        } else if ((k === 'b' || k === 'menu') && o.cancel !== false) { A().sfx('cancel'); close(L); res(-1); }
      }
    };
    open(L);
  });

  // ---- いきものを 見せる時の 鳴き声と ちょっとした動き ----
  // set(id, key): key が かわった時に 鳴き声と動きを ひとふり（id が null なら なにも しない）。pose(): 今の動き、なければ null
  ui.viewer = () => {
    const v = { key: null, id: null, t0: 0 };
    return {
      set(id, key) {
        const k = key == null ? id : key;
        if (k === v.key) return;
        v.key = k; v.id = id; v.t0 = performance.now();
        if (id != null) A().cry(id);
      },
      pose() {
        if (v.id == null) return null;
        const k = (performance.now() - v.t0) / SM.MOTION_MS;
        return k >= 1 ? null : SM.motionPose(v.id, k);
      },
      // 枠の中だけに 描く（はねた時に 枠から はみ出さない）
      draw(h, box, id, x, y, scale, sil) {
        h.save(); h.beginPath(); h.rect(box[0], box[1], box[2], box[3]); h.clip();
        SM.drawSprite(h, id, x, y, scale, sil, false, { pose: this.pose() });
        h.restore();
      }
    };
  };

  // ---- つよさ画面 ----
  const moveLine = (h, id, x, y, w, pp) => {
    const mv = SM.MOVES[id];
    ui.chip(h, x, y - 1, mv.t);
    gfx.text(h, mv.n, x + 14, y, '#fff');
    if (pp != null) gfx.text(h, 'PP ' + pp + '/' + mv.pp, x + w, y, '#cfc7ff', 8, 'right');
  };
  ui.summary = (list, idx) => new Promise(res => {
    let i = idx || 0, t = 0;
    const V = ui.viewer();
    const L = {
      update(dt) { t += dt; },
      draw(h) {
        const m = list[i], st = SM.calcStats(m), mx = st.hp, ty = SM.typeOf(m);
        ui.panel(h);
        gfx.box(h, 4, 4, 68, 68, { edge: '#7d72c8', bg: '#1d1840' });
        V.set(m.sp, i + ':' + m.sp);
        const pose = V.pose();
        V.draw(h, [6, 6, 64, 64], m.sp, 38, 38 + (pose ? 0 : Math.round(Math.sin(t / 260))), 2);
        gfx.text(h, SM.nameOf(m), 78, 6, '#fff');
        gfx.text(h, 'Lv ' + m.lv, 78, 18, '#ffe45a');
        ui.chip(h, 140, 18, ty);
        gfx.text(h, 'HP', 78, 31, '#cfc7ff');
        gfx.bar(h, 92, 34, 62, m.hp / mx, ui.hpCol(m.hp / mx));
        gfx.text(h, m.hp + '/' + mx, 154, 39, '#cfc7ff', 8, 'right');
        const need = SM.toNext(m.lv);
        gfx.text(h, 'けいけん', 78, 51, '#cfc7ff');
        gfx.bar(h, 78, 62, 76, m.lv >= SM.MAXLV ? 1 : m.exp / need, '#58b4ff');
        gfx.text(h, m.lv >= SM.MAXLV ? 'さいだい' : 'あと ' + (need - m.exp), 154, 51, '#cfc7ff', 8, 'right');
        [['こうげき', st.atk], ['ぼうぎょ', st.def], ['すばやさ', st.spd]].forEach(([n, v], k) => {
          gfx.text(h, n, 6 + k * 52, 78, '#9d95d8'); gfx.text(h, String(v), 6 + k * 52 + 36, 78, '#ffe9a0');
        });
        gfx.box(h, 4, 90, 152, 52, { edge: '#7d72c8' });
        for (let k = 0; k < 4; k++) {
          const mv = m.mv[k];
          if (mv) moveLine(h, mv.id, 10, 94 + k * 12, 140, mv.pp);
          else gfx.text(h, '─', 10, 94 + k * 12, '#5a548a');
        }
        if (list.length > 1) { gfx.tri(h, 2, 66, '#ffe45a', 'right'); gfx.text(h, (i + 1) + '/' + list.length, 154, 6, '#7c76a6', 8, 'right'); }
      },
      key(k) {
        if (k === 'left' && list.length > 1) { i = (i + list.length - 1) % list.length; A().sfx('move'); }
        else if (k === 'right' && list.length > 1) { i = (i + 1) % list.length; A().sfx('move'); }
        else if (k === 'a' || k === 'b' || k === 'menu') { A().sfx('cancel'); close(L); res(); }
      }
    };
    open(L);
  });

  // 「なかま」メニュー全体
  ui.partyMenu = async () => {
    const P = SM.state.party; let start = 0;
    for (;;) {
      const i = await ui.partyPick({ title: 'なかま', start });
      if (i < 0) return;
      start = i;
      const s = ui.screen(h => ui.panel(h));
      const c = await ui.list({ items: ['つよさを みる', 'いれかえる', 'やめる'], x: 84, y: 60, rows: 3 });
      s.close();
      if (c === 0) await ui.summary(P, i);
      else if (c === 1 && P.length > 1) {
        const j = await ui.partyPick({ title: 'どこと いれかえる?', from: i, start: i });
        if (j >= 0 && j !== i) { const t = P[i]; P[i] = P[j]; P[j] = t; start = j; }
      }
    }
  };

  // ---- どうぐ ----
  ui.itemCount = id => (SM.state.bag[id] || 0);
  ui.addItem = (id, n) => { SM.state.bag[id] = Math.min(99, (SM.state.bag[id] || 0) + (n || 1)); };
  ui.takeItem = (id, n) => { SM.state.bag[id] = (SM.state.bag[id] || 0) - (n || 1); if (SM.state.bag[id] <= 0) delete SM.state.bag[id]; };
  ui.bagIds = () => {
    const order = Object.keys(SM.ITEMS), has = id => SM.state.bag[id] > 0;
    return order.filter(id => has(id) && SM.ITEMS[id].kind !== 'key').concat(order.filter(id => has(id) && SM.ITEMS[id].kind === 'key'));
  };
  // どうぐを選ぶ（使えるかどうかは o.can(id) が true か、できない理由の文字列を返す）。選んだ id か null
  ui.bag = async o => {
    o = o || {};
    let start = 0;
    const s = ui.screen(h => { ui.panel(h); gfx.text(h, 'どうぐ', 6, 3, '#ffe45a'); gfx.text(h, moneyText(), 154, 3, '#ffe9a0', 8, 'right'); });
    try {
      for (;;) {
        const ids = ui.bagIds();
        if (!ids.length) { await ui.say('どうぐは なにも ない。'); return null; }
        const i = await ui.list({
          items: () => { const cur = ui.bagIds(); return cur.map(id => ({ t: SM.ITEMS[id].n, r: SM.ITEMS[id].kind === 'key' ? '' : '×' + ui.itemCount(id) })).concat([{ t: 'もどる' }]); },
          x: 4, y: 14, w: 152, rows: 7, start, box: true,
          desc: (k, it) => { const cur = ui.bagIds(); return cur[k] ? SM.ITEMS[cur[k]].d : 'どうぐぶくろを とじる。'; },
          allowDim: true
        });
        const cur = ui.bagIds();
        if (i < 0 || i >= cur.length) return null;
        start = i;
        const id = cur[i], it = SM.ITEMS[id];
        if (it.kind === 'key') { A().sfx('bump'); continue; }
        const ok = o.can ? o.can(id) : true;
        if (ok !== true) { await ui.say(typeof ok === 'string' ? ok : 'いまは つかえない。'); continue; }
        return id;
      }
    } finally { s.close(); }
  };

  // どうぐを なかま1ひきに使う（成功すると {msg}、効果がなければ null）
  ui.applyItem = (id, m) => {
    const it = SM.ITEMS[id], mx = SM.maxHp(m), n = SM.nameOf(m);
    if (it.kind === 'heal') {
      if (m.hp <= 0 || m.hp >= mx) return null;
      const g = Math.min(it.hp, mx - m.hp); m.hp += g;
      return { msg: n + 'の HPが ' + g + ' かいふくした!' };
    }
    if (it.kind === 'cure') {
      if (!m.st) return null;
      m.st = null; m.slp = 0; return { msg: n + 'は すっきり めざめた!' };
    }
    if (it.kind === 'revive') {
      if (m.hp > 0) return null;
      m.hp = Math.max(1, Math.floor(mx / 2)); m.st = null;
      return { msg: n + 'は げんきを とりもどした!' };
    }
    return null;
  };

  // メニューの「どうぐ」：えらんで、なかまに使うところまで
  ui.bagMenu = async () => {
    for (;;) {
      const id = await ui.bag({ can: id => (SM.ITEMS[id].kind === 'catch' ? 'ランタンは たたかいの ときに つかおう。' : SM.ITEMS[id].kind === 'cure' ? 'いまは ねむりも ほてりも ない。' : true) });
      if (!id) return;
      const k = await ui.partyPick({ title: 'だれに つかう?', start: 0 });
      if (k < 0) continue;
      const m = SM.state.party[k], r = ui.applyItem(id, m);
      if (!r) { await ui.say('こうかが なかった。'); continue; }
      ui.takeItem(id); A().sfx('heal');
      await ui.say(r.msg);
    }
  };

  // ---- ショップ ----
  ui.shop = async () => {
    const s = ui.screen(h => { ui.panel(h); gfx.text(h, 'よろず屋', 6, 3, '#ffe45a'); gfx.text(h, moneyText(), 154, 3, '#ffe9a0', 8, 'right'); });
    try {
      for (;;) {
        const c = await ui.list({ items: ['かう', 'うる', 'やめる'], x: 100, y: 14, rows: 3 });
        if (c === 0) await buy(); else if (c === 1) await sell(); else return;
      }
    } finally { s.close(); }
  };
  async function buy() {
    let start = 0;
    for (;;) {
      const i = await ui.list({
        items: () => SM.SHOP.map(id => ({ t: SM.ITEMS[id].n, r: SM.ITEMS[id].price + 'ルミ' })),
        x: 4, y: 14, w: 152, rows: 7, start,
        desc: k => SM.ITEMS[SM.SHOP[k]].d + '\nもっている: ' + ui.itemCount(SM.SHOP[k])
      });
      if (i < 0) return;
      start = i;
      const id = SM.SHOP[i], it = SM.ITEMS[id], S = SM.state;
      const max = Math.min(99 - ui.itemCount(id), Math.floor(S.money / it.price));
      if (ui.itemCount(id) >= 99) { await ui.say('それ以上は もてないよ。'); continue; }
      if (max < 1) { await ui.say('ルミが たりないようだ。'); continue; }
      const n = await ui.qty({ max, unit: it.price, label: it.n });
      if (!n) continue;
      S.money -= n * it.price; ui.addItem(id, n); A().sfx('buy');
      await ui.say('まいど あり!');
    }
  }
  async function sell() {
    let start = 0;
    for (;;) {
      const ids = ui.bagIds().filter(id => SM.ITEMS[id].kind !== 'key');
      if (!ids.length) { await ui.say('うれる ものを もっていないね。'); return; }
      const i = await ui.list({
        items: () => ui.bagIds().filter(id => SM.ITEMS[id].kind !== 'key').map(id => ({ t: SM.ITEMS[id].n, r: '×' + ui.itemCount(id) })),
        x: 4, y: 14, w: 152, rows: 7, start,
        desc: k => { const id = ui.bagIds().filter(x => SM.ITEMS[x].kind !== 'key')[k]; return id ? SM.ITEMS[id].d + '\nかいとり: ' + Math.floor(SM.ITEMS[id].price / 2) + 'ルミ' : null; }
      });
      if (i < 0) return;
      start = i;
      const id = ids[i], it = SM.ITEMS[id], p = Math.floor(it.price / 2);
      const n = await ui.qty({ max: ui.itemCount(id), unit: p, label: it.n });
      if (!n) continue;
      ui.takeItem(id, n); SM.state.money += n * p; A().sfx('buy');
      await ui.say(it.n + 'を ' + n + 'こ ' + (n * p) + 'ルミで かいとった。');
    }
  }

  // ---- ほしノート（ずかん）----
  ui.dex = () => new Promise(res => {
    const N = SM.CREATURES.length, S = SM.state;
    let t = 0;
    const V = ui.viewer();
    const seen = id => !!S.seen[id], got = id => !!S.caught[id];
    const nSeen = () => SM.CREATURES.filter(c => seen(c.id)).length, nGot = () => SM.CREATURES.filter(c => got(c.id)).length;
    ui.list({
      items: () => SM.CREATURES.map(c => ({ t: String(c.id).padStart(2, '0') + ' ' + (seen(c.id) ? c.name : '？？？？'), r: got(c.id) ? '●' : seen(c.id) ? '○' : '' })),
      x: 2, y: 14, w: 86, rows: 10, box: true, lh: 12,
      // A で もういちど 鳴き声と動き（とじるのは B）
      onA: sel => { const c = SM.CREATURES[sel]; if (!seen(c.id)) return false; V.set(null); V.set(c.id); return true; },
      under: (h, sel) => {
        t += 16;
        ui.panel(h);
        gfx.text(h, 'ほしノート', 6, 3, '#ffe45a');
        gfx.text(h, 'みた ' + nSeen() + '  つかまえた ' + nGot(), 154, 3, '#ffe9a0', 8, 'right');
        const c = SM.CREATURES[sel];
        gfx.box(h, 92, 14, 66, 66, { edge: '#7d72c8', bg: '#1d1840' });
        V.set(seen(c.id) ? c.id : null);
        if (seen(c.id)) {
          V.draw(h, [94, 16, 62, 62], c.id, 125, 49, 2, !got(c.id));
          const ty = SM.SPDATA[c.id].type;
          ui.chip(h, 96, 18, ty);
        }
        gfx.box(h, 92, 82, 66, 58, { edge: '#7d72c8' });
        if (got(c.id)) wrapC(c.text, 56).slice(0, 4).forEach((ln, i) => gfx.text(h, ln, 96, 86 + i * 12, '#fff'));
        else gfx.text(h, seen(c.id) ? 'まだ くわしくは\nわからない。' : 'まだ であって\nいない。', 96, 86, '#9d95d8');
      }
    }).then(() => res());
  });

  ui.milestones = () => {
    const entries = SM.milestones(SM.state), lit = entries.filter(e => e.done).length;
    return ui.list({
      items: entries.map(e => ({
        t: (e.done ? '★ ' : '☆ ') + e.title, col: e.done ? '#ffe9a0' : '#cfc7ff',
        r: e.progress || (e.done ? 'たっせい' : '')
      })),
      x: 4, y: 14, w: 152, rows: entries.length, lh: 11,
      start: Math.max(0, entries.findIndex(e => !e.done)),
      under: h => {
        ui.panel(h);
        gfx.text(h, 'ほしのしおり', 6, 4, '#ffe45a');
        gfx.text(h, '灯した星 ' + lit + ' / ' + entries.length, 154, 4, '#ffe9a0', 8, 'right');
      },
      desc: i => entries[i].hint + '\nB でもどる',
      onA: () => true
    });
  };

  // ---- せってい ----
  ui.settings = async onChange => {
    const speedName = ['', 'おそい', 'ふつう', 'はやい'];
    const s = ui.screen(h => { ui.panel(h); gfx.text(h, 'せってい', 6, 3, '#ffe45a'); });
    try {
      await ui.list({
        items: () => [
          { t: 'もじの はやさ', r: speedName[SM.cfg.speed] },
          { t: 'おんがく', r: SM.cfg.bgm ? 'ON' : 'OFF' },
          { t: 'こうかおん', r: SM.cfg.sfx ? 'ON' : 'OFF' },
          { t: 'もどる' }
        ],
        x: 4, y: 16, w: 152, rows: 4,
        side: (i, d) => {
          if (i === 0) SM.cfg.speed = clamp(SM.cfg.speed + d, 1, 3);
          else if (i === 1) { SM.cfg.bgm = !SM.cfg.bgm; A().setBgm(SM.cfg.bgm); }
          else if (i === 2) { SM.cfg.sfx = !SM.cfg.sfx; A().setSfx(SM.cfg.sfx); }
          else return false;
          if (onChange) onChange();
          return true;
        },
        desc: i => ['ぶんしょうの でる はやさを かえる。\n(← →で かえる)', 'おんがくを ならす / とめる。', 'こうかおんを ならす / とめる。', 'メニューに もどる。'][i]
      });
    } finally { s.close(); }
  };

  // ---- わざを わすれる ----
  ui.forgetMove = async (m, newId) => {
    const nm = SM.MOVES[newId];
    const s = ui.screen(h => {
      ui.panel(h);
      gfx.text(h, SM.nameOf(m) + 'は あたらしく', 6, 3, '#fff');
      gfx.text(h, nm.n + 'を おぼえたい!', 6, 15, '#ffe45a');
    });
    try {
      const i = await ui.list({
        items: () => m.mv.map(v => ({ t: SM.MOVES[v.id].n, r: 'PP' + v.pp })).concat([{ t: 'おぼえない' }]),
        x: 4, y: 30, w: 152, rows: 5,
        under: (h, sel) => {
          const id = sel < m.mv.length ? m.mv[sel].id : newId, mv = SM.MOVES[id];
          gfx.box(h, 2, 100, 156, 42);
          ui.chip(h, 8, 105, mv.t);
          gfx.text(h, mv.n + (sel < m.mv.length ? '' : '(あたらしい)'), 24, 106, '#fff');
          gfx.text(h, mv.p ? 'いりょく ' + mv.p + '  めいちゅう ' + mv.a : 'へんかわざ  めいちゅう ' + mv.a, 8, 120, '#ffe9a0');
          if (mv.d) gfx.text(h, mv.d, 8, 131, '#cfc7ff');
        }
      });
      return i < 0 || i >= m.mv.length ? -1 : i;
    } finally { s.close(); }
  };

  // ---- あずかり所 ----
  const BOX_MAX = 40;
  ui.boxMenu = async () => {
    const S = SM.state;
    const s = ui.screen(h => { ui.panel(h); gfx.text(h, 'あずかり所', 6, 3, '#ffe45a'); gfx.text(h, 'あずけた ' + S.box.length + '/' + BOX_MAX, 154, 3, '#ffe9a0', 8, 'right'); });
    try {
      for (;;) {
        const c = await ui.list({ items: ['あずける', 'ひきとる', 'やめる'], x: 90, y: 14, rows: 3 });
        if (c === 0) {
          if (S.box.length >= BOX_MAX) { await ui.say('あずかり所は いっぱいだ。'); continue; }
          if (S.party.length <= 1) { await ui.say('なかまが ひとりしか いない。'); continue; }
          const i = await ui.partyPick({ title: 'だれを あずける?', can: (m, k) => S.party.some((o, j) => j !== k && o.hp > 0) });
          if (i < 0) continue;
          const m = S.party.splice(i, 1)[0]; S.box.push(m);
          await ui.say(SM.nameOf(m) + 'を あずけた。');
        } else if (c === 1) {
          if (!S.box.length) { await ui.say('あずけている いきものは いない。'); continue; }
          if (S.party.length >= 6) { await ui.say('なかまが いっぱいだ。'); continue; }
          const V = ui.viewer();
          const i = await ui.list({
            items: () => S.box.map(m => ({ t: SM.nameOf(m), r: 'Lv' + m.lv })), x: 2, y: 14, w: 86, rows: 10,
            under: (h, sel) => {
              ui.panel(h); gfx.text(h, 'だれを ひきとる?', 6, 3, '#ffe45a');
              const m = S.box[sel]; if (!m) return;
              gfx.box(h, 92, 14, 66, 66, { edge: '#7d72c8', bg: '#1d1840' });
              V.set(m.sp, sel + ':' + m.sp);
              V.draw(h, [94, 16, 62, 62], m.sp, 125, 49, 2);
              ui.chip(h, 96, 18, SM.typeOf(m));
              gfx.box(h, 92, 82, 66, 30, { edge: '#7d72c8' });
              gfx.text(h, 'HP ' + m.hp + '/' + SM.maxHp(m), 96, 90, '#cfc7ff');
            }
          });
          if (i < 0) continue;
          const m = S.box.splice(i, 1)[0]; S.party.push(m);
          await ui.say(SM.nameOf(m) + 'を ひきとった。');
        } else return;
      }
    } finally { s.close(); }
  };

  ui.BOX_MAX = BOX_MAX;
})(globalThis.SM = globalThis.SM || {});
