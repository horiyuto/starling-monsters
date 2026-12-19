(function (SM) {
  'use strict';
  // フィールド：マップの表示、歩行、人物との会話、ワープ、野生との遭遇、メインメニュー。
  // 物語の中身（セリフ・イベント）は story.js が持ち、ここは「歩く土台」だけを受け持つ。
  const TS = SM.TS, W = SM.W, H = SM.H, gfx = SM.gfx, ui = SM.ui, R = SM.rng, clamp = SM.clamp;
  const A = () => SM.audio;
  const DV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const world = SM.world = {};
  const S = () => SM.state;
  const fast = () => SM.cfg.fast;

  let M = null, hero = null, npcs = [], t = 0, grace = 0, lockN = 0, camPad = 0, wanderT = 1500, cool = 0;
  let cam = { x: 0, y: 0 }, banner = null;
  const lit = new Set(), pendingMilestones = [];
  let milestoneCard = null;
  const MILESTONE_MS = 2600;

  function collectMilestones(notify) {
    for (const e of SM.milestones(S())) {
      if (!e.done || lit.has(e.title)) continue;
      lit.add(e.title);
      if (notify) pendingMilestones.push(e.title);
    }
  }
  function dismissMilestone() {
    milestoneCard = null;
    A().cancelMilestone();
  }

  // ---------- 人物・マップの実体 ----------
  const mkEnt = def => ({
    def, id: def.id, kind: def.kind || 'npc', x: def.x, y: def.y, dir: def.dir || 'down',
    px: def.x, py: def.y, mv: null, step: 0, bang: 0, look: def.look ? SM.LOOKS[def.look] : null
  });

  // 旗によって見た目が変わるタイル（点灯したあかり・開いた祭壇）
  function tileAt(x, y) {
    if (!M || x < 0 || y < 0 || x >= M.w || y >= M.h) return null;
    let c = M.rows[y][x];
    const f = S().flags;
    if (c === 'L' && f.badge) c = 'O';
    else if (c === 'A' && f.shard) c = 'e';
    return c;
  }
  function visible(e) {
    const d = e.def, f = S().flags;
    if (d.hideIf && f[d.hideIf]) return false;
    if (e.kind === 'item' && f[d.id]) return false;
    if (e.kind === 'starter' && f.starter) return false;
    return true;
  }
  const solidNpc = e => visible(e) && e.kind !== 'item';
  const npcAt = (x, y) => npcs.find(e => solidNpc(e) && e.x === x && e.y === y);
  function blocked(x, y, self) {
    const c = tileAt(x, y);
    if (c === null || SM.isSolid(c)) return true;
    if (hero && hero !== self && hero.x === x && hero.y === y) return true;
    return npcs.some(e => e !== self && solidNpc(e) && e.x === x && e.y === y);
  }

  function setMap(id, x, y, dir) {
    dismissMilestone();
    M = SM.MAPS[id];
    if (!M) throw new Error('map not found: ' + id);
    hero = { x, y, px: x, py: y, dir: dir || 'down', mv: null, step: 0, turnT: 0, bumpT: 0, look: SM.LOOKS[S().look || 'hero'] };
    npcs = M.npcs.map(mkEnt);
    wanderT = 1500;
    banner = M.indoor ? null : { text: M.name, t: 0 };
    sync();
  }
  function sync() { const s = S(); s.map = M.id; s.x = hero.x; s.y = hero.y; s.dir = hero.dir; }

  // ---------- 移動 ----------
  function startMove(e, dir, ms) {
    const [dx, dy] = DV[dir];
    e.dir = dir;
    const m = e.mv = { fx: e.x, fy: e.y, t: 0, dur: fast() ? 30 : ms, res: null, poll: false };
    e.x += dx; e.y += dy; e.step ^= 1;
    return m;
  }
  // 戻り値：まだ動いている間は -1、終わったらあまった時間
  function advance(e, dt) {
    const m = e.mv;
    m.t += dt;
    if (m.t >= m.dur) { const left = m.t - m.dur; e.px = e.x; e.py = e.y; e.mv = null; if (m.res) m.res(); return left; }
    const k = m.t / m.dur;
    e.px = m.fx + (e.x - m.fx) * k; e.py = m.fy + (e.y - m.fy) * k;
    return -1;
  }
  const slide = (e, dir, ms) => new Promise(res => { startMove(e, dir, ms || 150).res = res; });
  const walk = async (e, dirs, ms) => { for (const d of dirs) await slide(e, d, ms); };
  const ent = id => (id === 'hero' ? hero : npcs.find(e => e.id === id));
  const lock = () => { lockN++; };
  const unlock = () => { lockN = Math.max(0, lockN - 1); cool = fast() ? 0 : 220; };
  const handler = {
    key(n) {
      if (lockN || SM.scene !== scene || cool > 0) return;
      if (n === 'a') interact();
      else if (n === 'menu') mainMenu();
    }
  };
  const canControl = () => lockN === 0 && SM.scene === scene && SM.input.top() === handler;

  async function run(fn) {
    dismissMilestone();
    lock();
    try { await fn(); } catch (err) { console.error(err); } finally {
      unlock();
      if (!lockN) collectMilestones(true);
    }
  }

  function heroUpdate(dt) {
    let rem = dt, justMoved = false;
    for (let guard = 0; guard < 3; guard++) {
      if (hero.mv) {
        const m = hero.mv, left = advance(hero, rem);
        if (left < 0) return;
        rem = left;
        if (m.poll) {
          justMoved = true;
          const th = arrive();
          if (th) { run(th); return; }
        }
      }
      if (hero.mv || !canControl()) return;
      const d = SM.input.dir();
      if (!d) { hero.turnT = 0; return; }
      if (d !== hero.dir) { hero.dir = d; hero.turnT = justMoved || fast() ? 0 : 85; }
      if (hero.turnT > 0) { hero.turnT -= rem; if (hero.turnT > 0) return; hero.turnT = 0; }
      const [dx, dy] = DV[d];
      if (blocked(hero.x + dx, hero.y + dy, hero)) {
        hero.bumpT -= rem;
        if (hero.bumpT <= 0) { A().sfx('bump'); hero.bumpT = 420; }
        return;
      }
      hero.bumpT = 0;
      startMove(hero, d, 160 / SM.cfg.walk).poll = true;
    }
  }

  // ---------- 一歩ごとのできごと ----------
  function arrive() {
    const s = S();
    s.steps = (s.steps || 0) + 1;
    sync();
    const px = hero.x, py = hero.y;
    const it = npcs.find(e => e.kind === 'item' && visible(e) && e.x === px && e.y === py);
    if (it) return () => pickup(it);
    const w = M.warps.find(w => px >= w.x && px < w.x + w.w && py >= w.y && py < w.y + w.h);
    if (w) return () => doWarp(w);
    const tr = M.triggers.find(q => px >= q.x && px < q.x + q.w && py >= q.y && py < q.y + q.h && !(q.unlessFlag && s.flags[q.unlessFlag]));
    if (tr) return () => SM.story.run(tr.script, null);
    const tn = spotted();
    if (tn) return () => challenge(tn.e, tn.fwd, tn.lat);
    const wait = grace > 0;
    if (wait) grace--;
    const c = tileAt(px, py);
    if (!wait && M.enc && (c === ',' || c === ':') && R.chance(SM.ENC[M.enc].rate)) return () => wildEncounter(c === ':');
    return null;
  }

  async function pickup(it) {
    const d = it.def, n = d.n || 1;
    ui.addItem(d.item, n);
    S().flags[d.id] = true;
    A().sfx('item');
    await ui.say('{name}は ' + SM.ITEMS[d.item].n + (n > 1 ? 'を ' + n + 'こ' : 'を') + ' みつけた!');
  }

  async function doWarp(w) {
    if (w.guard && SM.story && SM.story.guard) {
      const ok = await SM.story.guard(w.guard);
      if (!ok) { const d = hero.dir; await slide(hero, OPP[d], 160); hero.dir = d; sync(); return; }
    }
    if (M.indoor || SM.MAPS[w.to].indoor) A().sfx('door');
    await load(w.to, w.tx, w.ty, w.dir);
  }

  async function load(id, x, y, dir) {
    A().prepare(SM.MAPS[id].music);
    await SM.fadeTo(1, 180);
    setMap(id, x, y, dir);
    grace = Math.max(grace, 2);
    A().music(M.music);
    await SM.fadeTo(0, 180);
  }

  // ---------- トレーナーの視線 ----------
  function spotted() {
    const f = S().flags;
    for (const e of npcs) {
      if (e.kind !== 'trainer' || !visible(e) || f['t_' + e.id]) continue;
      const [dx, dy] = DV[e.dir], rx = hero.x - e.x, ry = hero.y - e.y;
      const fwd = rx * dx + ry * dy, lat = Math.abs(-rx * dy + ry * dx);
      if (fwd < 1 || fwd > (e.def.sight || 3) || lat > (e.def.wide || 1) - 1) continue;
      let clear = true;
      for (let i = 1; i < fwd && clear; i++) {
        const x = e.x + dx * i, y = e.y + dy * i, c = tileAt(x, y);
        if (c === null || SM.isSolid(c) || npcs.some(o => o !== e && solidNpc(o) && o.x === x && o.y === y)) clear = false;
      }
      if (clear) return { e, fwd, lat };
    }
    return null;
  }
  const dirToward = (a, b) => {
    const rx = b.x - a.x, ry = b.y - a.y;
    return Math.abs(rx) >= Math.abs(ry) ? (rx < 0 ? 'left' : 'right') : (ry < 0 ? 'up' : 'down');
  };
  const face = (e, to) => { e.dir = typeof to === 'string' ? to : dirToward(e, to); };

  async function challenge(e, fwd, lat) {
    A().sfx('alert');
    e.bang = 1;
    await SM.wait(fast() ? 30 : 650);
    e.bang = 0;
    const d = e.dir;
    for (let i = 0; i < fwd - 1; i++) await slide(e, d, 130);
    if (lat) {
      const lr = dirToward(e, { x: hero.x, y: e.y });
      for (let i = 0; i < lat; i++) await slide(e, lr, 130);
    }
    face(e, hero); face(hero, e);
    sync();
    await SM.story.trainer(e);
  }

  // ---------- 野生との遭遇 ----------
  async function wildEncounter(cave) {
    A().prepare('battle');
    A().music(null);
    A().sfx('encounter');
    await SM.flash(2, fast() ? 30 : 110, '#fff');
    await SM.fadeTo(1, 160);
    await world.battle({ kind: 'wild', foe: SM.pickWild(M.enc), bg: cave ? 'cave' : 'grass' });
  }

  // 戦いのあと始末：負けたときのともしび亭送り、音楽と画面の復帰までを持つ
  world.battle = async (o, opt) => {
    opt = opt || {};
    const r = await SM.battle.start(o);
    grace = 3;
    if (r.lost) {
      if (opt.safe) {
        for (const m of S().party) SM.restore(m);
        A().music(M.music);
        await SM.fadeTo(0, 250);
      } else await blackout();
    } else {
      A().music(M.music);
      await SM.fadeTo(0, 250);
    }
    return r;
  };

  async function blackout() {
    const s = S(), loss = Math.floor(s.money / 4);
    s.money -= loss;
    for (const m of s.party) SM.restore(m);
    await load('lodge', 5, 6, 'up');
    await ui.say(['…きがつくと ともしび亭の ベッドだった。', 'なかまは みんな げんきに なった。' + (loss ? '\n(' + loss + 'ルミ おとしてしまった…)' : '')]);
  }
  world.blackout = blackout;

  // ---------- 話しかける ----------
  async function interact() {
    if (hero.mv) return;
    const [dx, dy] = DV[hero.dir], fx = hero.x + dx, fy = hero.y + dy;
    let e = npcAt(fx, fy);
    if (!e && tileAt(fx, fy) === 'c') e = npcAt(fx + dx, fy + dy);
    const sg = !e && M.signs.find(q => q.x === fx && q.y === fy);
    if (!e && !sg) return;
    if (e && e.mv) return;
    await run(async () => {
      if (sg) { A().sfx('ok'); await ui.say(sg.text); return; }
      if (e.kind === 'npc' || e.kind === 'trainer') face(e, hero);
      if (e.kind === 'trainer') await SM.story.trainer(e);
      else await SM.story.run(e.def.script, e);
    });
  }

  // ---------- メインメニュー ----------
  async function mainMenu() {
    await run(async () => {
      A().sfx('ok');
      const s = S();
      const panel = ui.screen(h => {
        gfx.box(h, 2, 2, 66, s.flags.badge ? 52 : 40);
        gfx.text(h, s.name, 8, 7, '#ffe45a');
        gfx.text(h, 'ルミ ' + s.money, 8, 19, '#fff');
        gfx.text(h, 'つかまえた ' + Object.keys(s.caught).length, 8, 30, '#cfc7ff', 7);
        if (s.flags.badge) gfx.text(h, '★あかりの印', 8, 42, '#ffe45a', 7);
      });
      try {
        let sel = 0;
        for (;;) {
          const has = id => ui.itemCount(id) > 0;
          const items = [];
          if (has('note')) items.push({ k: 'dex', t: 'ほしノート' });
          items.push({ k: 'party', t: 'なかま' }, { k: 'bag', t: 'どうぐ' }, { k: 'save', t: 'きろく' }, { k: 'cfg', t: 'せってい' },
            { k: 'marks', t: 'ほしのしおり' }, { k: 'back', t: 'もどる' });
          const i = await ui.list({ items: items.map(q => q.t), x: 92, y: 2, w: 66, rows: 7, start: sel });
          if (i < 0) break;
          sel = i;
          const k = items[i].k;
          if (k === 'back') break;
          if (k === 'dex') await ui.dex();
          else if (k === 'party') await ui.partyMenu();
          else if (k === 'bag') await ui.bagMenu();
          else if (k === 'marks') await ui.milestones();
          else if (k === 'cfg') await ui.settings(() => { if (SM.save) SM.save.saveSettings(); });
          else if (k === 'save') await saveGame();
        }
      } finally { panel.close(); }
    });
  }

  async function saveGame() {
    if (!SM.save) return;
    const yes = await ui.ask('これまでの ぼうけんを きろくしますか?');
    if (yes !== 0) return;
    sync();
    const ok = SM.save.save();
    if (ok) { A().sfx('save'); await ui.say('きろくを のこした!'); }
    else await ui.say('きろくに しっぱいした…\n(ブラウザの せっていを かくにんしてね)');
  }
  world.saveGame = saveGame;

  // ---------- 歩きまわる人 ----------
  function wander(dt) {
    wanderT -= dt;
    if (wanderT > 0) return;
    wanderT = 1200 + Math.random() * 1800;
    if (SM.layers.length || lockN) return;
    const list = npcs.filter(e => e.def.wander && visible(e) && !e.mv);
    if (!list.length) return;
    const e = list[Math.floor(Math.random() * list.length)];
    const d = ['up', 'down', 'left', 'right'][Math.floor(Math.random() * 4)];
    const [dx, dy] = DV[d], nx = e.x + dx, ny = e.y + dy, r = e.def.wander;
    e.dir = d;
    if (Math.abs(nx - e.def.x) > r || Math.abs(ny - e.def.y) > r || blocked(nx, ny, e)) return;
    if (tileAt(nx, ny) === ',') return;
    startMove(e, d, 220);
  }

  // ---------- 更新と描画 ----------
  function update(dt) {
    if (!M) return;
    t += dt;
    if (cool > 0) cool -= dt;
    for (const e of npcs) if (e.mv) advance(e, dt);
    camPad += ((SM.layers.length > 0 ? 1 : 0) - camPad) * Math.min(1, dt / 110);
    if (banner) { banner.t += dt; if (banner.t > 2200) banner = null; }
    heroUpdate(dt);
    if (milestoneCard) {
      milestoneCard.t += dt;
      if (milestoneCard.t >= MILESTONE_MS) milestoneCard = null;
    }
    if (canControl()) {
      if (!milestoneCard && pendingMilestones.length && !document.hidden && SM.fx.fade === 0 && (!A().sfxOn || !A().jingle)) {
        const titles = pendingMilestones.splice(0);
        milestoneCard = { title: titles[titles.length - 1], n: titles.length, t: 0 };
        A().playMilestone();
      }
      wander(dt);
    }
  }

  function drawWorld(g) {
    if (!M || !hero) return;
    const f = Math.floor(t / 500) & 1;
    const mw = M.w * TS, mh = M.h * TS;
    const cx = hero.px * TS + 8, cy = hero.py * TS + 8;
    cam.x = mw <= W ? -SM.rnd((W - mw) / 2) : clamp(SM.rnd(cx - W / 2), 0, mw - W);
    cam.y = mh <= H ? -SM.rnd((H - mh) / 2 * (1 - camPad)) : clamp(SM.rnd(cy - 64), 0, mh - H + Math.round(camPad * 28));
    const x0 = Math.max(0, Math.floor(cam.x / TS)), x1 = Math.min(M.w - 1, Math.floor((cam.x + W - 1) / TS));
    const y0 = Math.max(0, Math.floor(cam.y / TS)), y1 = Math.min(M.h - 1, Math.floor((cam.y + H - 1) / TS));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.drawImage(SM.tileImg(tileAt(x, y), x, y, f), x * TS - cam.x, y * TS - cam.y, TS, TS);

    const list = npcs.filter(visible);
    list.push(hero);
    list.sort((a, b) => (a.kind === 'item' ? -1 : 0) - (b.kind === 'item' ? -1 : 0) || a.py - b.py);
    for (const e of list) {
      const sx = SM.rnd(e.px * TS - cam.x), sy = SM.rnd(e.py * TS - cam.y);
      if (sx < -TS || sx > W || sy < -TS * 2 || sy > H + TS) continue;
      if (e.kind === 'item') SM.drawSpark(g, sx, sy, t);
      else if (e.kind === 'starter') SM.drawSprite(g, e.def.sp, sx + 8, sy + 5, 0.5);
      else if (e.kind === 'prop') continue;
      else {
        SM.drawPerson(g, sx, sy, e.dir, e.mv ? (e.step ? 1 : 2) : 0, e.look);
        if (e.bang) SM.drawBang(g, sx, sy);
      }
    }
  }

  function drawUI(h) {
    if (!M || !hero) return;
    if (M.dark) {
      const hx = hero.px * TS + 8 - cam.x, hy = hero.py * TS + 8 - cam.y;
      const gr = h.createRadialGradient(hx, hy, 26, hx, hy, 84);
      gr.addColorStop(0, 'rgba(6,5,24,0)'); gr.addColorStop(1, 'rgba(6,5,24,0.84)');
      h.fillStyle = gr; h.fillRect(0, 0, W, H);
    }
    if (milestoneCard) {
      const { title, n, t } = milestoneCard;
      h.save();
      h.globalAlpha = Math.min(1, (t + 16) / 180, (MILESTONE_MS - t) / 350);
      gfx.box(h, 12, 4, W - 24, 32, { edge: '#ffdc72', in: '#7650a0', bg: '#21183a' });
      gfx.text(h, 'ほしのしおり +' + n, W / 2, 9, '#cfc7ff', 7, 'center');
      gfx.text(h, title, W / 2, 20, '#ffe9a0', 10, 'center');
      for (const x of [25, W - 25]) {
        const r = 3 + Math.sin(t / 250 + x) * 1.5;
        h.fillStyle = '#ffe45a';
        h.beginPath();
        h.moveTo(x, 21 - r); h.lineTo(x + 2, 21); h.lineTo(x, 21 + r); h.lineTo(x - 2, 21);
        h.fill();
      }
      h.restore();
    } else if (banner) {
      const a = banner.t < 250 ? banner.t / 250 : banner.t > 1900 ? Math.max(0, (2200 - banner.t) / 300) : 1;
      h.globalAlpha = a;
      const w = Math.ceil(gfx.textW(banner.text, 8)) + 16;
      gfx.box(h, Math.floor((W - w) / 2), 3, w, 17);
      gfx.text(h, banner.text, W / 2, 8, '#fff', 8, 'center');
      h.globalAlpha = 1;
    }
  }

  const scene = { enter() { if (!SM.input.stack.includes(handler)) SM.input.push(handler); }, update, drawWorld, drawUI };

  // ---------- 外から使う口 ----------
  Object.defineProperties(world, Object.getOwnPropertyDescriptors({
    scene, handler, DV, OPP,
    // マップを読み込んでフィールドを表示状態にする（画面の明暗はよびだし側で行う）
    enter(id, x, y, dir) {
      lockN = 0; cool = 0; camPad = 0; grace = 2; t = 0;
      lit.clear(); pendingMilestones.length = 0;
      collectMilestones(false);
      setMap(id, x, y, dir);
      A().music(M.music);
      SM.setScene(scene);
    },
    leave() { SM.input.remove(handler); },
    get map() { return M; },
    get hero() { return hero; },
    get npcs() { return npcs; },
    lock, unlock, run, ent, face, slide, walk, load, tileAt, npcAt, visible, blocked, canControl, dismissMilestone,
    heroStand(x, y, dir) { hero.x = hero.px = x; hero.y = hero.py = y; if (dir) hero.dir = dir; sync(); },
    info() {
      return { map: M && M.id, x: hero && hero.x, y: hero && hero.y, dir: hero && hero.dir, moving: !!(hero && hero.mv), locked: lockN > 0, control: canControl(), layers: SM.layers.length, grace };
    },
    openMenu: mainMenu
  }));
})(globalThis.SM = globalThis.SM || {});
