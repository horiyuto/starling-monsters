(function (SM) {
  'use strict';
  // ゲームの計算ルール（画面に依存しない純粋なロジック）。式と数値はこのゲームのためのオリジナル。
  const R = SM.rng, clamp = SM.clamp;
  SM.MAXLV = 50;

  // タイプ相性：輪の次の2つに×1.5、前の2つに×0.67、それ以外と星は等倍
  SM.typeMul = (at, dt) => {
    if (at === 6 || dt === 6) return 1;
    const k = (dt - at + 6) % 6;
    return k === 1 || k === 2 ? 1.5 : k === 4 || k === 5 ? 2 / 3 : 1;
  };

  SM.baseStats = id => { const d = SM.SPDATA[id]; return d.share.map(s => Math.round(d.total * s)); };
  SM.calcStats = m => {
    const b = SM.baseStats(m.sp), L = m.lv, iv = m.iv || [0, 0, 0, 0];
    return {
      hp: Math.floor(b[0] * L / 16) + L + 10 + iv[0],
      atk: Math.floor(b[1] * L / 50) + 5 + iv[1],
      def: Math.floor(b[2] * L / 50) + 5 + iv[2],
      spd: Math.floor(b[3] * L / 50) + 5 + iv[3]
    };
  };
  SM.maxHp = m => SM.calcStats(m).hp;
  SM.stageMul = s => s >= 0 ? 1 + 0.25 * s : 1 / (1 + 0.25 * -s);
  SM.toNext = L => 8 + 3 * L + Math.floor(L * L / 3);
  SM.typeOf = m => SM.SPDATA[m.sp].type;
  SM.nameOf = m => m.nick || SM.byId(m.sp).name;

  // レベルまでに覚えられるわざ（古い順・重複なし）
  SM.learnable = (sp, lv) => {
    const out = [];
    for (const [l, id] of SM.LEARN[SM.SPDATA[sp].type]) if (l <= lv && !out.includes(id)) out.push(id);
    return out;
  };
  SM.movesAt = (sp, lv) => SM.learnable(sp, lv).slice(-4);

  SM.newMon = (sp, lv, o) => {
    o = o || {};
    const m = { sp, lv, exp: 0, hp: 1, st: null, slp: 0, iv: [R.int(4), R.int(4), R.int(4), R.int(4)], mv: SM.movesAt(sp, lv).map(id => ({ id, pp: SM.MOVES[id].pp })) };
    if (o.exp) m.exp = o.exp;
    m.hp = SM.maxHp(m);
    return m;
  };
  SM.restore = m => { m.hp = SM.maxHp(m); m.st = null; m.slp = 0; for (const v of m.mv) v.pp = SM.MOVES[v.id].pp; };

  // ダメージ。a=こうげき側 as=能力段階 mv=わざ d=ぼうぎょ側 ds=能力段階
  SM.calcDamage = (a, as, mv, d, ds, o) => {
    o = o || {};
    const A = SM.calcStats(a), D = SM.calcStats(d);
    const ratio = clamp((A.atk * SM.stageMul(as.atk)) / (D.def * SM.stageMul(ds.def)), 0.4, 2.5);
    const eff = SM.typeMul(mv.t, SM.typeOf(d));
    const stab = mv.t === SM.typeOf(a) ? 1.2 : 1;
    const crit = o.crit != null ? o.crit : R.chance(1 / 12);
    const roll = o.roll != null ? o.roll : 0.85 + R.next() * 0.15;
    const dmg = Math.max(1, Math.floor(mv.p * (0.12 + 0.016 * a.lv) * ratio * eff * stab * (crit ? 1.5 : 1) * roll));
    return { dmg, eff, crit };
  };

  // 捕まえやすさ（0〜1）
  SM.catchChance = (foe, power) => {
    const hpFrac = foe.hp / SM.maxHp(foe), rate = SM.SPDATA[foe.sp].rate;
    const bonus = foe.st === 'sleep' ? 1.5 : foe.st === 'burn' ? 1.2 : 1;
    return clamp(rate / 100 * (1.7 - 1.3 * hpFrac) * power * bonus, 0.02, 0.98);
  };

  // けいけん値
  SM.expYield = (foe, trainer) => {
    const d = SM.SPDATA[foe.sp];
    return Math.max(1, Math.floor(foe.lv * 5 * (1 + (d.line > 1 ? d.stage : 1) * 0.5) * (trainer ? 1.5 : 1)));
  };
  // 経験値を加え、上がったレベルごとに [{lv, learn:[わざ]}] を返す
  SM.gainExp = (m, amt) => {
    const out = [];
    m.exp += amt;
    while (m.lv < SM.MAXLV && m.exp >= SM.toNext(m.lv)) {
      m.exp -= SM.toNext(m.lv);
      const before = SM.maxHp(m);
      m.lv++;
      m.hp = m.hp > 0 ? m.hp + (SM.maxHp(m) - before) : 0;
      out.push({ lv: m.lv, learn: SM.LEARN[SM.typeOf(m)].filter(e => e[0] === m.lv).map(e => e[1]).filter(id => !m.mv.some(v => v.id === id)) });
    }
    if (m.lv >= SM.MAXLV) m.exp = 0;
    return out;
  };
  SM.evolveTarget = m => { const d = SM.SPDATA[m.sp]; return d.evoLv && m.lv >= d.evoLv ? SM.byId(m.sp).next : 0; };
  // 進化：HPの割合は保つ
  SM.evolve = m => {
    const f = m.hp / SM.maxHp(m);
    m.sp = SM.byId(m.sp).next;
    m.hp = Math.max(1, Math.round(SM.maxHp(m) * f));
  };

  SM.pickWild = key => {
    const t = SM.ENC[key];
    const e = R.weighted(t.list, x => x[3]);
    return SM.newMon(e[0], R.range(e[1], e[2]));
  };

  // しおりは 既存のきろくから 復元する。どうぐのごほうびや 物語の進行には 影響しない。
  SM.milestones = ({ flags, caught }) => {
    const n = SM.CREATURES.filter(c => caught[c.id]).length;
    const collect = (title, hint, goal) => ({ title, hint, done: n >= goal, progress: Math.min(n, goal) + ' / ' + goal });
    const story = (title, hint, flag) => ({ title, hint, done: !!flags[flag] });
    return [
      story('はじまりの灯', '星読堂で はじめの なかまを えらぼう。', 'starter'),
      collect('なかまの輪', 'ほしノートに 3しゅるい。\nつかまえたり しんかさせたり しよう。', 3),
      story('ほしくずの探し手', 'ほしくず洞の ほこらで\nほしのかけらを みつけよう。', 'shard'),
      story('町をてらす灯', 'かなめ石の 試練場で\nカナメに 勝とう。', 'badge'),
      collect('星の書き手', 'ほしノートに 8しゅるい。\nそろったら ミオ博士に 会おう。', 8),
      story('ほこらの友', 'あかりの印を もって ほこらへ。\nホウキボシを なかまに しよう。', 'legend'),
      story('星をつなぐ者', 'あかりの印を てにいれたら\nカナメの 星つなぎの試練に 勝とう。', 'rematch')
    ];
  };
})(globalThis.SM = globalThis.SM || {});
