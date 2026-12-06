(function (SM) {
  'use strict';
  // ゲームのデータ：タイプ・わざ・種族の能力・どうぐ・野生の出現表。数値はすべてこのゲームのためのオリジナル。

  // ---- タイプ：6すくみの輪 灯→夢→風→岩→雫→森→（灯）。各タイプは輪の次の2つに強く、前の2つに弱い。星は常に等倍。
  SM.TYPES = [
    { id: 0, name: '灯', col: '#ff9a3a', dk: '#a8481a' },
    { id: 1, name: '夢', col: '#b98cff', dk: '#5c3fa8' },
    { id: 2, name: '風', col: '#7fe0c0', dk: '#2f8a72' },
    { id: 3, name: '岩', col: '#c8ab78', dk: '#7d6540' },
    { id: 4, name: '雫', col: '#58b4ff', dk: '#2468b0' },
    { id: 5, name: '森', col: '#6fd45a', dk: '#2f8a2f' },
    { id: 6, name: '星', col: '#ffe45a', dk: '#a88a1a' }
  ];

  // ---- わざ。t=タイプ p=威力(0は変化わざ) a=命中 pp pri=優先度
  // eff: st=状態(burn/sleep) ch=確率 self/foe={能力:段階} heal=最大HPの割合
  const M = (n, t, p, a, pp, o) => Object.assign({ n, t, p, a, pp, pri: 0 }, o || {});
  SM.MOVES = {
    hoshiatari: M('ほしあたり', 6, 40, 100, 30),
    hayagake: M('はやがけ', 6, 30, 100, 20, { pri: 1 }),
    kirameki: M('きらめき', 6, 60, 100, 15),
    nagareboshi: M('ながれぼし', 6, 85, 90, 6),
    hoshinoinori: M('ほしのいのり', 6, 0, 100, 20, { self: { atk: 1 }, d: 'こうげきが あがる' }),
    mamorinoinori: M('まもりのいのり', 6, 0, 100, 20, { self: { def: 1 }, d: 'ぼうぎょが あがる' }),
    akugaki: M('あがき', 6, 40, 100, 1, { recoil: 1 }),

    tomoshibi: M('ともしび', 0, 35, 100, 25),
    honoo: M('ほむらびき', 0, 50, 95, 20, { st: 'burn', ch: 0.2 }),
    hinokomai: M('ひのこのまい', 0, 0, 100, 15, { self: { atk: 1 }, d: 'こうげきが あがる' }),
    hikariya: M('ひかりの矢', 0, 70, 100, 12),
    akatsukibi: M('あかつきび', 0, 95, 85, 6, { st: 'burn', ch: 0.3 }),

    yumeutsutsu: M('ゆめうつつ', 1, 35, 100, 25),
    tsukiakari: M('つきあかり', 1, 50, 100, 20),
    madoromi: M('まどろみの歌', 1, 0, 70, 12, { st: 'sleep', ch: 1, d: 'ねむらせる' }),
    yumehazama: M('ゆめのはざま', 1, 70, 95, 12),
    nemurenuyoru: M('ねむれぬ夜', 1, 95, 85, 6),

    soyokaze: M('そよかぜ', 2, 35, 100, 25),
    tsumuji: M('つむじ風', 2, 50, 95, 20),
    kazeyomi: M('かぜよみ', 2, 0, 100, 15, { self: { spd: 1 }, d: 'すばやさが あがる' }),
    kamaitachi: M('かまいたち', 2, 70, 100, 12),
    arashinotsubasa: M('あらしの翼', 2, 95, 85, 6),

    koishinage: M('こいしなげ', 3, 35, 100, 25),
    ishinoikari: M('いしのいかり', 3, 50, 95, 20),
    ishinoyoroi: M('いしのよろい', 3, 0, 100, 15, { self: { def: 1 }, d: 'ぼうぎょが あがる' }),
    iwanadare: M('いわなだれ', 3, 70, 90, 12),
    yamakuzushi: M('やまくずし', 3, 95, 85, 6),

    shizukuuchi: M('しずくうち', 4, 35, 100, 25),
    namimakura: M('なみまくら', 4, 50, 100, 20),
    uruoinoame: M('うるおいの雨', 4, 0, 100, 8, { heal: 0.5, d: 'HPを かいふくする' }),
    shibukidan: M('しぶき弾', 4, 70, 100, 12),
    oonami: M('おおなみ', 4, 95, 85, 6),

    komorebi: M('こもれび', 5, 35, 100, 25),
    nekkoshibari: M('ねっこしばり', 5, 50, 100, 20, { foe: { spd: -1 }, ch: 0.3 }),
    houshi: M('ほうしのかおり', 5, 0, 75, 12, { st: 'sleep', ch: 1, d: 'ねむらせる' }),
    happa: M('はっぱのやいば', 5, 70, 100, 12),
    morinoune: M('もりのうねり', 5, 95, 85, 6)
  };
  for (const k in SM.MOVES) SM.MOVES[k].id = k;

  // タイプごとの覚えるわざ [レベル, わざ]
  const typeSet = (a, b, c, d, e) => [[1, 'hoshiatari'], [1, a], [5, b], [9, c], [14, 'kirameki'], [18, d], [26, e], [32, 'nagareboshi']];
  SM.LEARN = [
    typeSet('tomoshibi', 'honoo', 'hinokomai', 'hikariya', 'akatsukibi'),
    typeSet('yumeutsutsu', 'tsukiakari', 'madoromi', 'yumehazama', 'nemurenuyoru'),
    typeSet('soyokaze', 'tsumuji', 'kazeyomi', 'kamaitachi', 'arashinotsubasa'),
    typeSet('koishinage', 'ishinoikari', 'ishinoyoroi', 'iwanadare', 'yamakuzushi'),
    typeSet('shizukuuchi', 'namimakura', 'uruoinoame', 'shibukidan', 'oonami'),
    typeSet('komorebi', 'nekkoshibari', 'houshi', 'happa', 'morinoune'),
    [[1, 'hoshiatari'], [1, 'hoshinoinori'], [6, 'hayagake'], [10, 'kirameki'], [15, 'mamorinoinori'], [24, 'nagareboshi']]
  ];

  // ---- 種族：タイプ・役割（HP/こうげき/ぼうぎょ/すばやさの配分）
  const TYPE_OF = { 1: 1, 2: 1, 3: 1, 4: 0, 5: 0, 6: 0, 7: 2, 8: 2, 9: 0, 10: 0, 11: 3, 12: 3, 13: 3, 14: 1, 15: 1, 16: 0, 17: 0, 18: 2, 19: 2, 20: 4, 21: 4, 22: 4, 23: 4, 24: 5, 25: 5, 26: 3, 27: 3, 28: 1, 29: 1, 30: 4, 31: 4, 32: 4, 33: 4, 34: 5, 35: 5, 36: 4, 37: 1, 38: 6, 39: 2, 40: 0, 41: 6 };
  const SHARE = { atk: [0.22, 0.32, 0.18, 0.28], tank: [0.32, 0.2, 0.32, 0.16], fast: [0.2, 0.28, 0.14, 0.38], bal: [0.25, 0.25, 0.25, 0.25], hp: [0.34, 0.24, 0.2, 0.22] };
  const ROLE_OF = { 1: 'fast', 2: 'fast', 3: 'fast', 4: 'atk', 5: 'atk', 6: 'atk', 7: 'hp', 8: 'hp', 9: 'fast', 10: 'fast', 11: 'tank', 12: 'tank', 13: 'tank', 14: 'fast', 15: 'fast', 16: 'atk', 17: 'atk', 18: 'fast', 19: 'fast', 20: 'hp', 21: 'hp', 22: 'tank', 23: 'tank', 24: 'bal', 25: 'bal', 26: 'atk', 27: 'atk', 28: 'atk', 29: 'atk', 30: 'hp', 31: 'hp', 32: 'bal', 33: 'bal', 34: 'hp', 35: 'hp', 36: 'bal', 37: 'hp', 38: 'hp', 39: 'fast', 40: 'atk', 41: 'bal' };
  const TOTALS = { 1: [250], 2: [200, 290], 3: [175, 240, 315] };
  SM.SPDATA = {};
  for (const c of SM.CREATURES) {
    let head = c, n = 1;
    while (SM.prevOf(head.id)) head = SM.prevOf(head.id);
    for (let x = head; x.next; x = SM.byId(x.next)) n++;
    let stage = 0; for (let x = c; SM.prevOf(x.id); x = SM.prevOf(x.id)) stage++;
    let total = TOTALS[n][stage];
    if (c.id === 40) total = 400; if (c.id === 41) total = 430;
    const legend = c.id >= 40;
    const rate = legend ? 8 : n === 1 ? 40 : [80, 45, 25][stage];
    const evoLv = !c.next ? 0 : n === 3 ? [12, 26][stage] : 14;
    SM.SPDATA[c.id] = { id: c.id, type: TYPE_OF[c.id], share: SHARE[ROLE_OF[c.id]], total, stage, line: n, rate, evoLv, legend };
  }

  // ---- どうぐ
  SM.ITEMS = {
    lantern: { n: 'ランタン', kind: 'catch', power: 1, price: 40, d: 'ほしの あかりで いきものを よびよせる。' },
    silver: { n: 'ぎんのランタン', kind: 'catch', power: 1.7, price: 120, d: 'つよく かがやく。つかまえやすい。' },
    drop1: { n: 'ほしのしずく', kind: 'heal', hp: 30, price: 30, d: 'HPを 30 かいふくする。' },
    drop2: { n: 'あまのしずく', kind: 'heal', hp: 80, price: 90, d: 'HPを 80 かいふくする。' },
    bell: { n: 'めざめの鈴', kind: 'cure', price: 40, d: 'ねむりや ほてりを なおす。' },
    seed: { n: 'ねがいの実', kind: 'revive', price: 180, d: 'ちからつきた なかまを げんきにする。' },
    shard: { n: 'ほしのかけら', kind: 'key', d: 'ほしくず洞の おくで ひろった。やさしく ひかっている。' },
    note: { n: 'ほしノート', kind: 'key', d: 'であった いきものを きろくする。' }
  };
  SM.SHOP = ['lantern', 'drop1', 'bell', 'silver', 'drop2', 'seed'];

  // ---- 野生の出現表 [種族, 最低Lv, 最高Lv, 重み]
  SM.ENC = {
    route1: { rate: 0.13, list: [[1, 2, 5, 30], [7, 2, 5, 25], [11, 3, 5, 15], [24, 2, 4, 20], [9, 3, 5, 15], [14, 4, 5, 5]] },
    route2: { rate: 0.13, list: [[9, 5, 7, 15], [24, 5, 7, 15], [34, 5, 8, 15], [18, 6, 8, 10], [26, 6, 8, 10], [32, 5, 7, 14], [16, 6, 8, 10], [4, 6, 7, 4]] },
    cave: { rate: 0.16, list: [[11, 8, 10, 20], [26, 8, 11, 20], [28, 8, 11, 15], [20, 9, 11, 15], [14, 9, 11, 10], [37, 10, 12, 5], [18, 9, 11, 10], [38, 10, 12, 5]] }
  };
})(globalThis.SM = globalThis.SM || {});
