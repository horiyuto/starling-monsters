(function (SM) {
  'use strict';
  // たたかい：画面・ターンの進行・捕まえる・経験値・進化。
  // SM.battle.start({kind:'wild'|'trainer', ...}) が終わると {won, caught, ran, lost} を返す。
  // 戦いが終わった時点で画面は暗転（fade=1）し、元のシーンに戻っている。暗転を明けるのは呼び出し側の役目。
  const gfx = SM.gfx, ui = SM.ui, R = SM.rng, clamp = SM.clamp, W = SM.W, H = SM.H;
  const A = () => SM.audio;
  const nm = m => SM.nameOf(m);
  const msg = (t, o) => {
    o = Object.assign({ auto: 650 }, o);
    if (SM.cfg.fast) o.auto = 30;
    return ui.say(t, Object.assign(o, { bare: true }));
  };
  const STAT = { atk: 'こうげき', def: 'ぼうぎょ', spd: 'すばやさ' };
  const POS = { foe: [116, 36], me: [44, 62] };
  let B = null;

  // ---- 背景 ----
  const THEMES = {
    grass: { sky: ['#383a93', '#8664bf', '#ffa99e', '#ffdf99'], far: '#726399', g1: '#408b86', g2: '#306775', plat: '#7fce9d', hill: true },
    cave: { sky: ['#0e0a22', '#161030', '#1d1640', '#251c4e'], far: '#2c2352', g1: '#322a52', g2: '#2a2345', plat: '#51477e', cave: true },
    hall: { sky: ['#17123a', '#1d1745', '#241d52', '#2c2460'], far: '#33296a', g1: '#3a3070', g2: '#443a82', plat: '#6a5ec0', hall: true }
  };
  const ell = (g, cx, cy, rx, ry, col) => {
    g.fillStyle = col;
    for (let dy = -ry; dy < ry; dy += 0.5) {
      const w = SM.rnd(rx * Math.sqrt(1 - ((dy + 0.25) * (dy + 0.25)) / (ry * ry)));
      g.fillRect(cx - w, cy + dy, w * 2, 0.5);
    }
  };
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, k) => { const p = hexRgb(a), q = hexRgb(b); return 'rgb(' + p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(',') + ')'; };
  function drawBackdrop(g) {
    const th = THEMES[B.bg] || THEMES.grass, shade = SM.px.shade;
    // 空: 4 色の間をなめらかに 16 段へ
    for (let i = 0; i < 16; i++) {
      const f = i / 15 * 3, a = Math.min(3, Math.floor(f)), b = Math.min(3, a + 1);
      g.fillStyle = mix(th.sky[a], th.sky[b], f - a); g.fillRect(0, i * 4, W, 4.5);
    }
    g.fillStyle = th.far;
    if (th.hill) {
      ell(g, 144, 15, 8, 8, '#ffedaa');
      ell(g, 141, 12, 7, 7, '#6652ae');
      for (let i = 0; i < 48; i++) {
        const x = Math.floor(SM.hash(i, 8, 1) * W), y = Math.floor(SM.hash(i, 8, 2) * 42);
        g.fillStyle = Math.sin(B.t / 410 + i) > 0 ? '#fff6c2' : '#ded2ff';
        g.fillRect(x, y, 1, 1);
        if (i % 6 === 0) { g.fillRect(x - 1, y, 3, .5); g.fillRect(x, y - 1, .5, 3); }
      }
      for (let x = 0; x < W; x += 0.5) {
        const y = SM.rnd(62 - (8 + 6 * Math.sin(x / 17) + 4 * Math.sin(x / 7 + 1)));
        g.fillStyle = th.far; g.fillRect(x, y, 0.5, 64 - y);
        g.fillStyle = shade(th.far, 0.22); g.fillRect(x, y, 0.5, 1);
      }
      for (let i = 0; i < 34; i++) {
        const x = i * 5, y = 47 + Math.floor(SM.hash(i, 5, 2) * 11);
        g.fillStyle = i % 2 ? '#36466b' : '#41537c';
        for (let j = 0; j < 6; j++) g.fillRect(x - j, y + j * 2, j * 2 + 1, 2);
        g.fillRect(x - 2, y + 10, 5, 7);
      }
    } else if (th.cave) {
      for (let x = 0; x < W; x += 0.5) {
        const hh = SM.rnd(10 + 8 * Math.abs(Math.sin(x / 11)) + 6 * SM.hash(Math.floor(x / 9), 3, 7));
        g.fillStyle = '#0a0720'; g.fillRect(x, 0, 0.5, hh);
        g.fillStyle = '#1b1440'; g.fillRect(x, hh, 0.5, 1);
      }
      for (let i = 0; i < 22; i++) {
        g.fillStyle = i % 3 ? '#6a5aa8' : '#b9a8ff';
        g.fillRect(Math.floor(SM.hash(i, 1, 9) * W * 2) / 2, 30 + Math.floor(SM.hash(i, 2, 9) * 30 * 2) / 2, i % 4 ? 0.5 : 1, i % 4 ? 0.5 : 1);
      }
      g.fillStyle = th.far; g.fillRect(0, 58, W, 6);
      g.fillStyle = shade(th.far, 0.2); g.fillRect(0, 58, W, 0.5);
    } else {
      g.fillRect(0, 56, W, 8);
      for (let x = 6; x < W; x += 28) {
        g.fillStyle = '#2a2250'; g.fillRect(x, 8, 10, 48);
        g.fillStyle = '#3a3070'; g.fillRect(x, 8, 1.5, 48); g.fillRect(x - 1, 8, 12, 2); g.fillRect(x - 1, 54, 12, 2);
        g.fillStyle = '#1a1438'; g.fillRect(x + 8.5, 8, 1.5, 48);
        g.fillStyle = '#6a5ec0'; g.fillRect(x + 3, 12, 4, 4);
        g.fillStyle = '#a99bff'; g.fillRect(x + 3.5, 12.5, 1.5, 1.5);
      }
    }
    // 地面: 帯と草の房
    g.fillStyle = th.g1; g.fillRect(0, 64, W, H - 64);
    g.fillStyle = shade(th.g1, 0.14); g.fillRect(0, 64, W, 1);
    g.fillStyle = th.g2;
    for (let y = 64; y < H; y += 8) g.fillRect(0, y + 4, W, 2);
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(SM.hash(i, 6, 3) * (W - 4)) + 0.5, y = 66 + Math.floor(SM.hash(i, 7, 3) * (H - 70));
      g.fillStyle = shade(th.g2, -0.12); g.fillRect(x, y, 0.5, 1.5); g.fillRect(x + 1, y + 0.5, 0.5, 1); g.fillRect(x - 1, y + 0.5, 0.5, 1);
      g.fillStyle = shade(th.g1, 0.16); g.fillRect(x, y - 0.5, 0.5, 0.5);
    }
    const pad = (p, y, rx, ry) => {
      ell(g, p[0], y + 1.5, rx + 1, ry + 1, shade(th.g2, -0.3));
      ell(g, p[0], y, rx, ry, th.g2);
      ell(g, p[0], y - 1, rx - 2, ry - 1, th.plat);
      ell(g, p[0], y - 1.5, rx - 6, ry - 2.5, shade(th.plat, 0.14));
      g.fillStyle = shade(th.plat, 0.3); g.fillRect(p[0] - rx + 6, y - 1, 3, 0.5);
    };
    pad(POS.foe, 56, 34, 7);
    pad(POS.me, 92, 38, 8);
    for (let i = 0; i < 15; i++) {
      const x = SM.rnd(i * 11 + 3 * Math.sin(i + B.t / 950));
      const y = SM.rnd(46 + (i * 13 % 49) + 3 * Math.cos(i + B.t / 710));
      g.fillStyle = 'rgba(255,232,131,.22)'; g.fillRect(x - 1, y - 1, 3, 3);
      g.fillStyle = '#fff2a9'; g.fillRect(x, y, 1, 1);
    }
  }

  // ---- 画面（スプライトと情報枠）----
  const stats = m => SM.calcStats(m);
  function infoBox(h, x, y, w, m, side) {
    const caught = side === 'foe' && B.kind === 'wild' && SM.state.caught[m.sp];
    const mx = SM.maxHp(m), hh = side === 'me' || m.st || caught ? 32 : 26;
    gfx.box(h, x, y, w, hh);
    gfx.text(h, nm(m), x + 5, y + 3, '#fff');
    gfx.text(h, 'Lv' + m.lv, x + w - 5, y + 3, '#cfc7ff', 8, 'right');
    gfx.text(h, 'HP', x + 5, y + 13, '#ffd23a');
    const f = clamp(B.hpS[side] / mx, 0, 1);
    gfx.bar(h, x + 19, y + 17, w - 25, f, ui.hpCol(f));
    ui.stTag(h, m, x + 5, y + 21);
    if (side === 'me') {
      gfx.text(h, Math.max(0, Math.ceil(B.hpS.me)) + '/' + mx, x + w - 5, y + 20, '#cfc7ff', 8, 'right');
      gfx.bar(h, x + 5, y + 28, w - 10, B.expS, '#58b4ff');
    } else if (caught) {
      gfx.text(h, '● なかま', x + w - 5, y + 22, '#ffd23a', 7, 'right');
    }
  }
  function drawLantern(h, x, y, tilt, glow, sc) {
    h.save(); h.translate(SM.rnd(x), SM.rnd(y)); h.rotate(tilt); h.scale(sc || 1, sc || 1);
    if (glow > 0) {
      const gr = h.createRadialGradient(0, -1, 2, 0, -1, 14);
      gr.addColorStop(0, 'rgba(255,228,90,' + (0.55 * glow) + ')'); gr.addColorStop(1, 'rgba(255,228,90,0)');
      h.fillStyle = gr; h.fillRect(-16, -16, 32, 32);
    }
    const R = (c, a, b, w, hh) => { h.fillStyle = c; h.fillRect(a, b, w, hh); };
    R('#3a2a50', -1, -11, 2, 0.5); R('#3a2a50', -1.5, -10.5, 0.5, 1.5); R('#3a2a50', 1, -10.5, 0.5, 1.5);
    R('#3a2a50', -3.5, -9, 7, 1.5); R('#6a4a8a', -3, -9, 6, 0.5);
    R('#6a4a8a', -4, -7.5, 8, 1.5); R('#3a2a50', -4, -6.5, 8, 0.5);
    R('#ffd23a', -3, -6, 6, 9); R('#e0a82a', 2, -6, 1, 9);
    R('#fff0a0', -2, -5, 4, 7); R('#fff6c0', -1.5, -4, 3, 5); R('#ffffff', -0.5, -3, 1, 2.5);
    R('#6a4a8a', -3.5, -6, 0.5, 9); R('#6a4a8a', 3, -6, 0.5, 9);
    R('#6a4a8a', -4, 3, 8, 1.5); R('#8a6aaa', -4, 3, 8, 0.5); R('#3a2a50', -3.5, 4.5, 7, 1);
    h.restore();
  }
  function drawFx(h) {
    const q = v => SM.rnd(v);
    for (const f of B.fx) {
      const [cx, cy] = [POS[f.side][0] + B.sp[f.side].dx, POS[f.side][1] + B.sp[f.side].dy];
      const k = f.k;
      h.fillStyle = f.col;
      if (f.kind === 'damage') {
        const y = q(cy - 12 - 12 * (1 - (1 - k) ** 3));
        h.globalAlpha = Math.min(1, (1 - k) * 4);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) gfx.text(h, f.text, cx + dx, y + dy, '#17112e', 12, 'center');
        gfx.text(h, f.text, cx, y, f.col, 12, 'center');
        h.globalAlpha = 1;
      } else if (f.kind === 'burst') {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6 + 0.4 + (i % 2) * 0.12, r = 5 + k * (i % 2 ? 18 : 25), s = Math.max(0.5, q(3.5 * (1 - k) * (i % 2 ? 0.7 : 1)));
          h.fillRect(q(cx + Math.cos(a) * r - s / 2), q(cy + Math.sin(a) * r - s / 2), s, s);
        }
        h.globalAlpha = 1 - k; h.fillStyle = '#fff'; const w = q(4 + k * 16); h.fillRect(cx - w, cy - 0.5, w * 2, 1); h.fillRect(cx - 0.5, cy - w, 1, w * 2);
        h.fillRect(cx - w * 0.5, cy - 0.25, w, 0.5); h.globalAlpha = 1;
      } else if (f.kind === 'up' || f.kind === 'down') {
        for (let i = 0; i < 3; i++) {
          const yy = q(f.kind === 'up' ? cy + 18 - ((k * 30 + i * 9) % 30) : cy - 18 + ((k * 30 + i * 9) % 30)), xx = cx - 14 + i * 14;
          h.globalAlpha = 1 - Math.abs(0.5 - k) * 1.2;
          for (let r = 0; r < 8; r++) { const hw = r * 0.5 + 0.5; h.fillRect(xx - hw, yy + (f.kind === 'up' ? r * 0.5 : -r * 0.5 - 0.5), hw * 2, 0.5); }
          h.fillRect(xx - 0.5, f.kind === 'up' ? yy + 4 : yy - 8, 1, 4);
        }
        h.globalAlpha = 1;
      } else if (f.kind === 'heal') {
        for (let i = 0; i < 8; i++) {
          const xx = q(cx - 18 + i * 5.2), yy = q(cy + 16 - ((k * 36 + i * 9) % 36)), s = i % 2 ? 0.5 : 1;
          h.globalAlpha = 1 - k * 0.6; h.fillRect(xx - s, yy, s * 2 + 0.5, 0.5); h.fillRect(xx, yy - s, 0.5, s * 2 + 0.5);
        }
        h.globalAlpha = 1;
      } else if (f.kind === 'zz') {
        for (let i = 0; i < 2; i++) gfx.text(h, 'z', cx + 10 + i * 8, cy - 18 - k * 14 - i * 8, '#cfd8ff', 8 + i * 3);
      }
    }
  }
  function drawSide(h, side) {
    const s = B.sp[side], m = side === 'me' ? B.me : B.foe;
    if (!s.vis || !m) return;
    if (s.blink > 0 && Math.floor(B.t / 70) % 2) return;
    const bob = m.hp > 0 && !s.busy ? Math.round(Math.sin(B.t / 420 + (side === 'me' ? 1 : 0)) * 1.2) : 0;
    h.globalAlpha = s.a;
    // 自分の側は うしろ姿で、すこし大きく（てきの ほうを むいている）
    SM.drawSprite(h, m.sp, POS[side][0] + s.dx, POS[side][1] + s.dy + bob, (side === 'me' ? 2.3 : 2) * s.sc, false, false, { back: side === 'me', pose: s.pose });
    h.globalAlpha = 1;
  }
  function drawUI(h) {
    if (!B) return;
    if (B.evo) {
      h.fillStyle = 'rgba(8,6,26,.72)'; h.fillRect(0, 0, W, H);
      SM.drawSprite(h, B.evo.sp, 80, 50, 3, false, false, { pose: B.evo.pose });
      gfx.box(h, 2, 100, 156, 42);
      return;
    }
    if (B.trainer && B.trainerVis > 0) {
      const look = SM.LOOKS[B.trainer.look || 'man'];
      h.save(); h.imageSmoothingEnabled = false; h.globalAlpha = Math.min(1, B.trainerVis);
      h.translate(POS.foe[0] - 24 + B.trainerDx, POS.foe[1] - 12); h.scale(3, 3); SM.drawPerson(h, 0, 0, 'left', 0, look);
      h.restore();
    }
    drawSide(h, 'foe'); drawSide(h, 'me');
    if (B.lan.vis) drawLantern(h, B.lan.x, B.lan.y, B.lan.tilt, B.lan.glow, B.lan.sc);
    drawFx(h);
    if (B.show.foe && B.foe) infoBox(h, 2, 4, 78, B.foe, 'foe');
    if (B.show.me && B.me) infoBox(h, 82, 66, 76, B.me, 'me');
    gfx.box(h, 2, 100, 156, 42);
  }
  const scene = {
    update(dt) { if (B) { B.t += dt; if (B.sp.foe.blink > 0) B.sp.foe.blink -= dt; if (B.sp.me.blink > 0) B.sp.me.blink -= dt; } },
    drawWorld(g) { if (B) drawBackdrop(g); },
    drawUI
  };

  // ---- 状態とアニメの道具 ----
  const side2 = s => (s === 'me' ? 'foe' : 'me');
  const mon = s => (s === 'me' ? B.me : B.foe);
  const pre = s => (s === 'me' ? '' : B.kind === 'wild' ? 'やせいの ' : 'てきの ');
  const newSp = () => ({ vis: false, dx: 0, dy: 0, sc: 1, a: 1, blink: 0, busy: false, pose: null });
  const hpTo = async (side, to) => {
    const from = B.hpS[side], d = Math.abs(to - from);
    if (d < 0.5) { B.hpS[side] = to; return; }
    A().sfx('hpTick');
    await SM.tween(250 + 450 * Math.min(1, d / SM.maxHp(mon(side))), k => { B.hpS[side] = from + (to - from) * k; });
    B.hpS[side] = to;
  };
  const fx = async (kind, side, col, ms, text) => {
    const f = { kind, side, col, text, k: 0 };
    const effects = B.fx;
    effects.push(f);
    await SM.tween(ms || 320, k => { f.k = k; });
    effects.splice(effects.indexOf(f), 1);
  };
  const lunge = async side => {
    const s = B.sp[side], dir = side === 'me' ? 1 : -1;
    s.busy = true;
    await SM.tween(110, k => { s.dx = dir * 12 * k; s.dy = -dir * 6 * k; });
    await SM.tween(120, k => { s.dx = dir * 12 * (1 - k); s.dy = -dir * 6 * (1 - k); });
    s.dx = s.dy = 0; s.busy = false;
  };
  const popIn = async (side, sfx) => {
    const s = B.sp[side]; s.vis = true; s.a = 1; s.dx = s.dy = 0; s.sc = 0.1;
    A().sfx(sfx || 'glow');
    await SM.tween(320, k => { s.sc = 0.1 + 0.9 * k; });
    s.sc = 1;
    await entrance(side);
  };
  // 出てきた瞬間の 鳴き声と ちょっとした動き（動きが終わるまで待つ）
  const entrance = async side => {
    const s = B.sp[side], m = mon(side);
    if (!m) return;
    A().cry(m.sp);
    s.busy = true;
    await SM.tween(SM.MOTION_MS, k => { s.pose = SM.motionPose(m.sp, k); });
    s.pose = null; s.busy = false;
  };
  const popOut = async side => {
    const s = B.sp[side];
    await SM.tween(280, k => { s.sc = 1 - 0.9 * k; s.a = 1 - k; });
    s.vis = false; s.sc = 1; s.a = 1;
  };
  const sink = async side => {
    const s = B.sp[side]; s.busy = true;
    A().sfx('faint');
    await SM.tween(480, k => { s.dy = 36 * k; s.a = 1 - k; });
    s.vis = false; s.dy = 0; s.a = 1; s.busy = false;
  };
  const resetStages = side => { B.stg[side] = { atk: 0, def: 0, spd: 0 }; };
  const spdOf = side => Math.max(1, Math.floor(stats(mon(side)).spd * SM.stageMul(B.stg[side].spd)));

  // 出てくる（自分の側）
  async function sendMe(i, first) {
    const S = SM.state, m = S.party[i];
    B.me = m; B.meIdx = i; resetStages('me');
    B.part.add(m);
    B.hpS.me = m.hp; B.expS = m.lv >= SM.MAXLV ? 1 : m.exp / SM.toNext(m.lv);
    S.seen[m.sp] = true;
    await msg(first ? 'ゆけっ! ' + nm(m) + '!' : 'たのんだぞ! ' + nm(m) + '!');
    B.show.me = true;
    await popIn('me');
  }
  async function sendFoe(m, text) {
    B.foe = m; resetStages('foe'); B.part = new Set(B.me ? [B.me] : []);
    B.hpS.foe = m.hp;
    SM.state.seen[m.sp] = true;
    if (text) await msg(text);
    B.show.foe = true;
    await popIn('foe', 'encounter');
  }

  // ---- わざ ----
  const accOk = mv => R.next() * 100 < mv.a;
  async function changeStage(side, stat, n) {
    const m = mon(side), cur = B.stg[side][stat], to = clamp(cur + n, -6, 6);
    if (to === cur) { await msg(nm(m) + 'の ' + STAT[stat] + 'は これいじょう ' + (n > 0 ? 'あがらない!' : 'さがらない!')); return; }
    B.stg[side][stat] = to;
    A().sfx(n > 0 ? 'buff' : 'debuff');
    await fx(n > 0 ? 'up' : 'down', side, n > 0 ? '#7fe0c0' : '#ff8a8a', 500);
    await msg(nm(m) + 'の ' + STAT[stat] + 'が ' + (n > 0 ? 'あがった!' : 'さがった!'));
  }
  async function inflict(side, st) {
    const m = mon(side);
    if (m.st || m.hp <= 0) return false;
    m.st = st; m.slp = st === 'sleep' ? R.range(1, 3) : 0;
    A().sfx(st);
    if (st === 'sleep') { await fx('zz', side, '#cfd8ff', 450); await msg(nm(m) + 'は ねむってしまった!'); }
    else { await fx('burst', side, '#ff9a3a', 300); await msg(nm(m) + 'は ほてりを おびた!'); }
    return true;
  }
  async function useMove(side, id) {
    const a = mon(side), o = side2(side), d = mon(o), mv = SM.MOVES[id];
    await msg(pre(side) + nm(a) + 'の ' + mv.n + '!');
    if (side === 'me') { const v = a.mv.find(x => x.id === id); if (v) v.pp = Math.max(0, v.pp - 1); }
    if (!accOk(mv)) { A().sfx('miss'); await msg(mv.p > 0 ? 'こうげきは はずれた!' : 'しかし うまく いかなかった!'); return; }
    const col = SM.TYPES[mv.t].col;
    if (mv.p > 0) {
      A().sfx('launch', { type: mv.t });
      await lunge(side);
      const r = SM.calcDamage(a, B.stg[side], mv, d, B.stg[o]);
      A().sfx(r.crit ? 'crit' : r.eff > 1 ? 'super' : r.eff < 1 ? 'weak' : 'hit');
      B.sp[o].blink = 360;
      SM.shake(r.crit || r.eff > 1 ? 4 : 2, 200);
      fx('burst', o, col, 340);
      fx('damage', o, r.crit || r.eff > 1 ? '#ffe45a' : '#fff', 700, '-' + Math.min(d.hp, r.dmg) + (r.crit ? '!' : ''));
      d.hp = Math.max(0, d.hp - r.dmg);
      await hpTo(o, d.hp);
      if (r.crit) await msg('いいところに はいった!');
      if (r.eff > 1) await msg('つよく ひびいた!'); else if (r.eff < 1) await msg('ほとんど ひびかない…');
      if (d.hp > 0) {
        if (mv.st && R.chance(mv.ch || 0)) await inflict(o, mv.st);
        if (mv.foe && R.chance(mv.ch || 1)) for (const k in mv.foe) await changeStage(o, k, mv.foe[k]);
      }
      if (mv.recoil) {
        const rc = Math.max(1, Math.floor(SM.maxHp(a) / 4 * mv.recoil));
        a.hp = Math.max(0, a.hp - rc); B.sp[side].blink = 300; A().sfx('hit');
        await hpTo(side, a.hp);
        await msg(nm(a) + 'も はんどうを うけた!');
      }
      return;
    }
    // へんかわざ
    if (mv.st) {
      if (d.st) { await msg('しかし うまく いかなかった!'); return; }
      await inflict(o, mv.st);
    }
    if (mv.self) for (const k in mv.self) await changeStage(side, k, mv.self[k]);
    if (mv.foe) for (const k in mv.foe) await changeStage(o, k, mv.foe[k]);
    if (mv.heal) {
      const mx = SM.maxHp(a);
      if (a.hp >= mx) { await msg('しかし うまく いかなかった!'); return; }
      A().sfx('heal');
      a.hp = Math.min(mx, a.hp + Math.ceil(mx * mv.heal));
      fx('heal', side, '#8aff9a', 600);
      await hpTo(side, a.hp);
      await msg(nm(a) + 'は げんきを とりもどした!');
    }
  }

  // てきのわざえらび
  function chooseFoeMove() {
    const f = B.foe, mvs = f.mv.map(v => SM.MOVES[v.id]), me = B.me;
    if (B.kind === 'wild' || R.chance(0.3)) return R.pick(mvs).id;
    let best = null, bs = -1;
    for (const mv of mvs) {
      let s;
      if (mv.p > 0) s = mv.p * SM.typeMul(mv.t, SM.typeOf(me)) * (mv.t === SM.typeOf(f) ? 1.2 : 1) * mv.a / 100;
      else if (mv.st) s = me.st ? 0 : 38;
      else if (mv.heal) s = f.hp < SM.maxHp(f) * 0.5 ? 60 : 0;
      else if (mv.self) s = Object.keys(mv.self).some(k => B.stg.foe[k] >= 2) ? 0 : 24;
      else s = 10;
      s *= 0.9 + R.next() * 0.2;
      if (s > bs) { bs = s; best = mv; }
    }
    return (best || mvs[0]).id;
  }

  // ---- ひんし・経験値・入れ替え ----
  async function learnMoves(m, ids) {
    for (const id of ids) {
      const mv = SM.MOVES[id];
      if (m.mv.length < 4) {
        m.mv.push({ id, pp: mv.pp }); A().sfx('learn');
        await msg(nm(m) + 'は ' + mv.n + 'を おぼえた!');
      } else {
        await msg(nm(m) + 'は ' + mv.n + 'を おぼえたい! でも わざは 4つまで…', { auto: 0 });
        const i = await ui.forgetMove(m, id);
        if (i >= 0) {
          const old = SM.MOVES[m.mv[i].id].n;
          m.mv[i] = { id, pp: mv.pp }; A().sfx('learn');
          await msg(nm(m) + 'は ' + old + 'を わすれて ' + mv.n + 'を おぼえた!');
        } else await msg(nm(m) + 'は ' + mv.n + 'を おぼえなかった。');
      }
    }
  }
  async function award(foe, factor) {
    const S = SM.state;
    const ps = [...B.part].filter(m => m.hp > 0 && S.party.includes(m));
    if (!ps.length) return;
    const total = Math.max(1, Math.floor(SM.expYield(foe, B.kind === 'trainer') * factor));
    const each = Math.max(1, Math.floor(total / ps.length));
    for (const p of ps) {
      const isMe = p === B.me;
      await msg(nm(p) + 'は ' + each + ' けいけんを えた!');
      const ups = SM.gainExp(p, each);
      if (isMe) {
        if (ups.length) { const e0 = B.expS; await SM.tween(300, k => { B.expS = e0 + (1 - e0) * k; }); B.expS = 0; }
        const f = p.lv >= SM.MAXLV ? 1 : p.exp / SM.toNext(p.lv), e1 = B.expS;
        await SM.tween(300, k => { B.expS = e1 + (f - e1) * k; });
        B.expS = f; B.hpS.me = p.hp;
      }
      for (const u of ups) {
        A().jingleOnce('levelup');
        await msg(nm(p) + 'は Lv' + u.lv + 'に あがった!', { auto: 900 });
        await learnMoves(p, u.learn);
      }
    }
  }
  const aliveIdx = () => SM.state.party.map((m, i) => (m.hp > 0 ? i : -1)).filter(i => i >= 0);

  async function foeDown() {
    const f = B.foe;
    await sink('foe');
    B.show.foe = false;
    await msg((B.kind === 'wild' ? 'やせいの ' : 'てきの ') + nm(f) + 'は ちからつきた!');
    await award(f, 1);
    if (B.kind === 'wild') {
      const g = Math.floor(f.lv * 1.5);
      if (g > 0) { SM.state.money += g; await msg(g + 'ルミを ひろった!'); }
      B.end = 'won';
    } else {
      B.foeIdx++;
      if (B.foeIdx >= B.team.length) { B.end = 'won'; return; }
      await sendFoe(B.team[B.foeIdx], B.trainer.name + 'は ' + nm(B.team[B.foeIdx]) + 'を くりだした!');
    }
    B.cut = true;
  }
  async function meDown() {
    const m = B.me;
    await sink('me');
    B.show.me = false;
    await msg(nm(m) + 'は ちからつきた!');
    const alive = aliveIdx();
    if (!alive.length) { B.end = 'lost'; return; }
    const i = await ui.partyPick({ title: 'つぎは どの なかま?', cancel: false, start: alive[0], can: x => x.hp > 0 });
    await sendMe(i, false);
    B.cut = true;
  }
  async function checkFaint() {
    if (B.end) return;
    if (B.foe.hp <= 0) await foeDown();
    else if (B.me.hp <= 0) await meDown();
  }

  // ---- 捕まえる ----
  async function throwLantern(id) {
    const S = SM.state, it = SM.ITEMS[id], f = B.foe, L = B.lan;
    ui.takeItem(id);
    await msg(S.name + 'は ' + it.n + 'を なげた!');
    A().sfx('throw');
    L.vis = true; L.glow = 0.6; L.sc = 1; L.tilt = 0;
    const fx0 = POS.foe[0], fy0 = POS.foe[1];
    await SM.tween(520, k => { L.x = 34 + (fx0 - 34) * k; L.y = 84 + (fy0 - 84) * k - 38 * Math.sin(Math.PI * k); L.tilt = k * 9; });
    A().sfx('glow');
    B.sp.foe.busy = true;
    await SM.tween(320, k => { B.sp.foe.sc = 1 - 0.9 * k; B.sp.foe.a = 1 - k * 0.6; });
    B.sp.foe.vis = false; B.show.foe = false;
    A().sfx('land');
    await SM.tween(260, k => { L.x = fx0; L.y = fy0 + 18 * k * (2 - k); L.tilt = 0; });
    const p = SM.catchChance(f, it.power), per = Math.pow(p, 1 / 3);
    let shakes = 0;
    for (let i = 0; i < 3; i++) {
      await SM.wait(250);
      A().sfx('wobble');
      await SM.tween(420, k => { L.tilt = Math.sin(k * Math.PI * 2) * 0.5; });
      L.tilt = 0;
      if (!R.chance(per)) break;
      shakes++;
    }
    await SM.wait(250);
    if (shakes >= 3) {
      A().sfx('catchOk'); A().music(null); A().jingleOnce('caught');
      L.glow = 1; await SM.tween(500, k => { L.glow = 1 - k * 0.7; });
      S.caught[f.sp] = true; S.seen[f.sp] = true;
      await msg('やったー! ' + nm(f) + 'を つかまえた!', { auto: 1100 });
      f.st = null; f.slp = 0;
      if (S.party.length < 6) S.party.push(f);
      else if (S.box.length < ui.BOX_MAX) { S.box.push(f); await msg(nm(f) + 'は あずかり所に おくられた。'); }
      else await msg('あずかり所が いっぱいで ' + nm(f) + 'を のがして しまった…');
      L.vis = false;
      await award(f, 0.5);
      B.end = 'caught';
      return true;
    }
    A().sfx('break'); L.vis = false;
    SM.flash(1, 180, '#ffe9a0');
    B.sp.foe.vis = true; B.show.foe = true;
    A().sfx('encounter');
    await SM.tween(300, k => { B.sp.foe.sc = 0.1 + 0.9 * k; B.sp.foe.a = 0.4 + 0.6 * k; });
    B.sp.foe.sc = 1; B.sp.foe.a = 1; B.sp.foe.busy = false;
    entrance('foe');
    await msg(['ああっ! でてきてしまった!', 'おしい! あとすこしだったのに!', 'ざんねん! もうすこしだった!'][shakes] || '');
    return false;
  }

  // ---- コマンド選び ----
  function cmdMenu() {
    return new Promise(res => {
      let sel = B.lastCmd || 0;
      const items = ['たたかう', 'どうぐ', 'なかま', 'にげる'];
      const L = {
        draw(h) {
          gfx.box(h, 2, 100, 70, 42);
          gfx.text(h, 'どうする？', 9, 106, '#ffe9a0', 9);
          ui.chip(h, 9, 122, SM.typeOf(B.me));
          gfx.text(h, 'VS', 36, 123, '#cfc7ff', 8, 'center');
          ui.chip(h, 52, 122, SM.typeOf(B.foe));
          gfx.box(h, 74, 100, 84, 42);
          items.forEach((s, i) => {
            const cx = 83 + (i % 2) * 40, cy = 108 + Math.floor(i / 2) * 16;
            gfx.text(h, s, cx, cy, '#fff');
            if (i === sel) gfx.tri(h, cx - 6, cy + 1.5, '#ffe45a', 'right');
          });
        },
        tap(x, y) {
          if (x < 74 || x >= 158 || y < 100 || y >= 142) return;
          sel = (x >= 116 ? 1 : 0) + (y >= 121 ? 2 : 0);
          L.key('a');
        },
        key(k) {
          if (k === 'left' || k === 'right') sel ^= 1;
          else if (k === 'up' || k === 'down') sel ^= 2;
          else if (k === 'a') { A().sfx('ok'); ui.close(L); B.lastCmd = sel; B.waiting = false; res(sel); return; }
          else return;
          if (k !== 'a') A().sfx('move');
        }
      };
      B.waiting = true;
      ui.open(L);
    });
  }
  async function pickMove() {
    const m = B.me;
    if (!m.mv.some(v => v.pp > 0)) { await msg('つかえる わざが ない!'); return 'akugaki'; }
    const i = await ui.list({
      items: m.mv.map(v => {
        const move = SM.MOVES[v.id], mul = SM.typeMul(move.t, SM.typeOf(B.foe));
        return { t: move.n, dim: v.pp <= 0, r: !move.p ? '変化' : mul > 1 ? '◎強い' : mul < 1 ? '△弱い' : '等倍' };
      }),
      x: 2, y: 99, w: 102, rows: 4, lh: m.mv.length === 4 ? 9 : 11, start: B.lastMove || 0,
      under: (h, sel) => {
        const v = m.mv[sel]; if (!v) return;
        const mv = SM.MOVES[v.id];
        gfx.box(h, 106, 100, 52, 42);
        ui.chip(h, 111, 105, mv.t);
        gfx.text(h, 'PP', 111, 118, '#ffd23a');
        gfx.text(h, v.pp + '/' + mv.pp, 154, 118, v.pp <= 0 ? '#ff7a7a' : '#fff', 8, 'right');
        gfx.text(h, mv.p ? 'いりょく' + mv.p : 'へんか', 111, 130, '#cfc7ff');
      }
    });
    if (i < 0) return null;
    B.lastMove = i;
    return m.mv[i].id;
  }
  async function pickItem() {
    for (;;) {
      const id = await ui.bag({
        can: id => {
          const k = SM.ITEMS[id].kind;
          if (k === 'catch') return B.kind === 'trainer' ? 'ひとの いきものは つかまえられない!' : true;
          return true;
        }
      });
      if (!id) return null;
      if (SM.ITEMS[id].kind === 'catch') return { t: 'item', id };
      const k = await ui.partyPick({ title: 'だれに つかう?' });
      if (k < 0) continue;
      if (!ui.applyItem(id, SM.copy(SM.state.party[k]))) { await ui.say('こうかが なかった。'); continue; }
      return { t: 'item', id, target: k };
    }
  }
  async function pickSwitch() {
    const i = await ui.partyPick({ title: 'どの なかまを だす?', start: B.meIdx, can: (m, k) => m.hp > 0 && m !== B.me });
    return i < 0 ? null : { t: 'switch', i };
  }
  async function tryRun() {
    if (B.kind === 'trainer') { await msg('しょうぶの さいちゅうは にげられない!'); return null; }
    if (B.noRun) { await msg('このあかりからは にげられない…!'); return null; }
    B.tries++;
    const p = clamp(0.5 + (spdOf('me') - spdOf('foe')) * 0.02 + (B.tries - 1) * 0.15, 0.25, 1);
    return { t: 'run', ok: R.chance(p) };
  }
  async function getCommand() {
    for (;;) {
      B.show.me = true;
      const c = await cmdMenu();
      if (c === 0) { const id = await pickMove(); if (id) return { t: 'move', id }; }
      else if (c === 1) { const r = await pickItem(); if (r) return r; }
      else if (c === 2) { const r = await pickSwitch(); if (r) return r; }
      else { const r = await tryRun(); if (r) return r; }
    }
  }

  // ---- 1ターン ----
  async function actMove(side, id) {
    const a = mon(side);
    if (a.hp <= 0) return;
    if (a.st === 'sleep') {
      if (a.slp > 0) {
        a.slp--;
        fx('zz', side, '#cfd8ff', 500);
        await msg(nm(a) + 'は ぐうぐう ねむっている…');
        return;
      }
      a.st = null;
      await msg(nm(a) + 'は めを さました!');
    }
    await useMove(side, id);
    await checkFaint();
  }
  async function endOfTurn() {
    for (const side of ['me', 'foe']) {
      if (B.end || B.cut) return;
      const m = mon(side);
      if (m.hp > 0 && m.st === 'burn') {
        const dmg = Math.max(1, Math.floor(SM.maxHp(m) / 8));
        m.hp = Math.max(0, m.hp - dmg); B.sp[side].blink = 300; A().sfx('burn');
        await fx('burst', side, '#ff7a3a', 260);
        await hpTo(side, m.hp);
        await msg(nm(m) + 'は ほてりで くるしんでいる!');
        await checkFaint();
      }
    }
  }
  async function playerAction(cmd) {
    const S = SM.state;
    if (cmd.t === 'switch') {
      const old = B.me;
      await msg('もどれ! ' + nm(old) + '!');
      A().sfx('glow'); await popOut('me'); B.show.me = false;
      await sendMe(cmd.i, false);
    } else if (cmd.t === 'item') {
      const it = SM.ITEMS[cmd.id];
      if (it.kind === 'catch') { await throwLantern(cmd.id); return; }
      const m = S.party[cmd.target], before = m.hp, r = ui.applyItem(cmd.id, m);
      ui.takeItem(cmd.id);
      await msg(S.name + 'は ' + it.n + 'を つかった!');
      A().sfx('heal');
      if (m === B.me && m.hp !== before) { fx('heal', 'me', '#8aff9a', 600); await hpTo('me', m.hp); }
      await msg(r.msg);
    } else if (cmd.t === 'run') {
      if (cmd.ok) { A().sfx('run'); await msg('うまく にげきれた!'); B.end = 'ran'; }
      else await msg('にげられなかった!');
    }
  }
  async function turn(cmd) {
    B.cut = false;
    if (cmd.t === 'move') {
      const foeId = chooseFoeMove();
      const pm = SM.MOVES[cmd.id].pri, pf = SM.MOVES[foeId].pri, sm = spdOf('me'), sf = spdOf('foe');
      const meFirst = pm !== pf ? pm > pf : sm !== sf ? sm > sf : R.chance(0.5);
      const order = meFirst ? [['me', cmd.id], ['foe', foeId]] : [['foe', foeId], ['me', cmd.id]];
      const meMon = B.me, foeMon = B.foe;
      for (const [side, id] of order) {
        if (B.end || B.cut) break;
        if (mon(side) !== (side === 'me' ? meMon : foeMon)) break;
        await actMove(side, id);
      }
    } else {
      await playerAction(cmd);
      if (!B.end && !B.cut) await actMove('foe', chooseFoeMove());
    }
    await endOfTurn();
  }

  // ---- 進化 ----
  async function evolveScene(m) {
    const S = SM.state, from = m.sp, to = SM.byId(from).next, oldName = nm(m);
    A().music(null);
    B.evo = { sp: from };
    await msg('おや…? ' + oldName + 'の ようすが…!', { auto: 900 });
    A().sfx('evolve');
    SM.fx.flashColor = '#fff';
    await SM.tween(2400, k => {
      const period = 520 - 440 * k, ph = Math.floor((k * 2400) / Math.max(60, period)) % 2;
      B.evo.sp = k < 0.15 ? from : ph ? to : from;
      SM.fx.flash = k > 0.3 ? 0.55 * Math.abs(Math.sin(k * 40)) * k : 0;
    });
    SM.fx.flash = 0;
    SM.evolve(m);
    S.caught[m.sp] = true; S.seen[m.sp] = true;
    B.evo.sp = m.sp;
    await SM.flash(2, 160, '#fff');
    A().cry(m.sp);
    await SM.tween(SM.MOTION_MS, k => { B.evo.pose = SM.motionPose(m.sp, k); });
    B.evo.pose = null;
    A().jingleOnce('evolved');
    await msg('おめでとう! ' + oldName + 'は ' + nm(m) + 'に しんかした!', { auto: 1400 });
    B.evo = null;
  }

  // ---- 開始 ----
  SM.battle = {
    get B() { return B; },
    async start(o) {
      const S = SM.state, prevScene = SM.scene;
      const trainer = o.kind === 'trainer' ? o.trainer : null;
      const team = o.kind === 'trainer' ? o.team : [o.foe];
      B = {
        kind: o.kind, bg: o.bg || 'grass', trainer, team, foeIdx: 0, foe: null, me: null, meIdx: 0, noRun: !!o.noRun,
        t: 0, end: null, cut: false, tries: 0, part: new Set(), lastCmd: 0, lastMove: 0,
        stg: { me: { atk: 0, def: 0, spd: 0 }, foe: { atk: 0, def: 0, spd: 0 } },
        hpS: { me: 0, foe: 0 }, expS: 0, fx: [], show: { me: false, foe: false },
        sp: { me: newSp(), foe: newSp() }, lan: { vis: false, x: 0, y: 0, tilt: 0, glow: 0, sc: 1 }, evo: null,
        trainerVis: 0, trainerDx: 0
      };
      SM.scene = scene;
      SM.fx.fade = 1;
      A().music(o.music || (o.boss ? 'boss' : trainer ? 'trainer' : 'battle'));
      let result = { won: false, caught: false, ran: false, lost: false };
      try {
        const lead = aliveIdx()[0];
        B.me = S.party[lead]; B.meIdx = lead;
        // はじまり：画面を明けて、てきが すべり込む
        const f0 = team[0];
        if (trainer) { B.trainerVis = 1; B.trainerDx = 90; }
        else { B.foe = f0; B.hpS.foe = f0.hp; B.sp.foe.vis = true; B.sp.foe.dx = 100; S.seen[f0.sp] = true; B.show.foe = false; }
        SM.fadeTo(0, 350);
        await SM.tween(600, k => { const e = 1 - Math.pow(1 - k, 3); if (trainer) B.trainerDx = 90 * (1 - e); else B.sp.foe.dx = 100 * (1 - e); });
        if (trainer) {
          for (const line of o.trainer.pre || [trainer.name + 'が しょうぶを しかけてきた!']) await ui.say(line);
          await SM.tween(350, k => { B.trainerVis = 1 - k; B.trainerDx = 60 * k; });
          B.trainerVis = 0;
          await sendFoe(f0, trainer.name + 'は ' + nm(f0) + 'を くりだした!');
        } else {
          B.show.foe = true;
          entrance('foe');
          await msg('やせいの ' + nm(f0) + 'が あらわれた!', { auto: 800 });
        }
        B.part = new Set();
        await sendMe(lead, true);

        while (!B.end) {
          const cmd = await getCommand();
          await turn(cmd);
        }

        // けっか
        if (B.end === 'won') {
          result.won = true;
          if (trainer) {
            A().music(null); A().jingleOnce('victory');
            B.trainerVis = 1; B.trainerDx = 0;
            for (const line of trainer.defeat || [trainer.name + 'との しょうぶに かった!']) await ui.say(line);
            const lvMax = Math.max(...team.map(m => m.lv));
            const prize = Math.floor(lvMax * (trainer.pay || 18));
            if (prize > 0) { S.money += prize; await msg(S.name + 'は ' + trainer.name + 'から ' + prize + 'ルミ うけとった!', { auto: 900 }); }
            B.trainerVis = 0;
          } else { A().music(null); A().jingleOnce('victory'); }
        } else if (B.end === 'caught') result.caught = true;
        else if (B.end === 'ran') result.ran = true;
        else if (B.end === 'lost') {
          result.lost = true;
          if (trainer && trainer.victory) { B.trainerVis = 1; B.trainerDx = 0; for (const line of trainer.victory) await ui.say(line); B.trainerVis = 0; }
          A().music(null); A().jingleOnce('blackout');
          await msg(S.name + 'は めのまえが まっくらに なった…', { auto: 1100 });
        }
        for (const m of S.party) { m.st = null; m.slp = 0; }
        if (B.end === 'won' || B.end === 'caught') {
          B.show.me = false; B.show.foe = false; B.sp.me.vis = false; B.sp.foe.vis = false;
          for (const m of S.party) while (SM.evolveTarget(m)) await evolveScene(m);
        }
      } finally {
        await SM.fadeTo(1, 300);
        SM.scene = prevScene;
        B = null;
      }
      return result;
    }
  };
})(globalThis.SM = globalThis.SM || {});
