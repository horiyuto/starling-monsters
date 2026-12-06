(function (SM) {
  'use strict';
  // マップ定義。小さな組み立て用の道具で描き、ワープ・人物・看板・トリガーを持たせる。
  function grid(w, h, fill) {
    const g = Array.from({ length: h }, () => Array(w).fill(fill));
    const o = {
      put(x, y, c) { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c; return o; },
      rect(x, y, ww, hh, c) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) o.put(x + i, y + j, c); return o; },
      ring(c, t) { t = t || 1; for (let i = 0; i < t; i++) { o.rect(i, i, w - 2 * i, 1, c); o.rect(i, h - 1 - i, w - 2 * i, 1, c); o.rect(i, i, 1, h - 2 * i, c); o.rect(w - 1 - i, i, 1, h - 2 * i, c); } return o; },
      // 屋根2段＋かべ1段の建物。とびらは中央
      house(x, y, bw, roof) {
        o.rect(x, y, bw, 2, roof); o.rect(x, y + 2, bw, 1, 'Q');
        const d = x + Math.floor(bw / 2);
        o.put(d, y + 2, 'D');
        if (bw > 2) { o.put(d - 1, y + 2, 'W'); o.put(d + 1, y + 2, 'W'); }
        return o;
      },
      rows() { return g.map(r => r.join('')); }
    };
    return o;
  }
  const warp = (x, y, w, h, to, tx, ty, dir, guard) => ({ x, y, w, h, to, tx, ty, dir, guard });
  const MAPS = SM.MAPS = {};
  const add = (id, name, g, o) => { MAPS[id] = Object.assign({ id, name, w: g.rows()[0].length, h: g.rows().length, rows: g.rows(), warps: [], npcs: [], signs: [], triggers: [], music: 'indoor', indoor: true, enc: null }, o); };

  // ---------- ともしび町 ----------
  {
    const g = grid(22, 19, '.');
    g.ring('T');
    g.rect(10, 0, 2, 1, '=').rect(10, 1, 2, 11, '=');
    g.house(3, 3, 3, 'R').house(14, 3, 5, 'M').house(3, 9, 3, 'U').house(16, 9, 3, 'H').house(8, 13, 5, 'N');
    g.rect(4, 6, 13, 1, '=').rect(4, 12, 14, 1, '=').rect(6, 12, 1, 5, '=').rect(14, 12, 1, 5, '=').rect(6, 16, 9, 1, '=');
    for (const [x, y] of [[7, 2], [6, 3], [7, 3], [12, 8], [13, 8], [18, 7], [19, 7], [19, 8], [8, 9], [9, 10], [17, 16], [18, 16], [18, 17], [2, 12], [3, 13]]) g.put(x, y, 'f');
    for (const [x, y] of [[9, 7], [12, 7], [9, 17], [12, 17]]) g.put(x, y, 'l');
    for (const [x, y] of [[2, 7], [2, 8], [19, 12], [20, 12], [19, 13], [20, 13], [20, 14], [19, 14], [17, 14], [3, 17], [4, 17], [20, 4], [21, 5], [20, 6], [8, 7], [8, 8]]) g.put(x, y, 'T');
    g.rect(2, 14, 3, 2, '~');
    g.rect(1, 14, 1, 2, 'F').rect(5, 14, 1, 2, 'F').rect(2, 13, 3, 1, 'F');
    g.put(9, 2, 's').put(6, 11, 's').put(15, 11, 's').put(13, 5, 's').put(7, 15, 's');
    add('town', 'ともしび町', g, {
      music: 'town', indoor: false,
      warps: [
        warp(10, 0, 2, 1, 'route1', 7, 24, 'up', 'start'),
        warp(4, 5, 1, 1, 'house', 3, 5, 'up'),
        warp(16, 5, 1, 1, 'lab', 5, 7, 'up'),
        warp(4, 11, 1, 1, 'lodge', 5, 6, 'up'),
        warp(17, 11, 1, 1, 'shop', 4, 5, 'up'),
        warp(10, 15, 1, 1, 'hall', 3, 11, 'up', 'hall')
      ],
      signs: [
        { x: 9, y: 2, text: 'ともしび町\nほしの あかりが ともる まち' },
        { x: 6, y: 11, text: 'ともしび亭\nなかまも じぶんも ゆっくり やすめます' },
        { x: 15, y: 11, text: 'よろず屋\nランタンから くすりまで そろっています' },
        { x: 13, y: 5, text: '星読堂\nいきものの ふしぎを しらべる ところ' },
        { x: 7, y: 15, text: 'かなめ石の 試練場\nあかりの印を ともす ものは ここへ' }
      ],
      npcs: [
        { id: 'town_kid', x: 8, y: 11, dir: 'down', look: 'kid', wander: 1, script: 'town_kid' },
        { id: 'town_woman', x: 13, y: 7, dir: 'left', look: 'woman', script: 'town_woman' },
        { id: 'town_guard', x: 11, y: 17, dir: 'up', look: 'man', script: 'town_guard' },
        { id: 'town_elder', x: 7, y: 14, dir: 'left', look: 'elder', script: 'town_elder' }
      ]
    });
  }

  // ---------- 主人公の家 ----------
  {
    const g = grid(8, 7, '-');
    g.ring('|').put(3, 6, 'X');
    g.put(1, 1, 'u').put(3, 1, 'b').put(4, 1, 'b').put(6, 1, 'p').put(5, 3, 'k').put(3, 4, 'r').put(4, 4, 'r').put(6, 5, 'p');
    add('house', 'わが家', g, {
      warps: [warp(3, 6, 1, 1, 'town', 4, 6, 'down')],
      npcs: [{ id: 'mom', x: 4, y: 3, dir: 'down', look: 'woman', script: 'mom' }],
      signs: [{ x: 3, y: 1, text: 'ほんだな「ほしぞらの はなし」\n「ともしび町の むかしばなし」\n「よわむし ランタンの たび」' }]
    });
  }

  // ---------- 星読堂（研究所）----------
  {
    const g = grid(10, 9, '-');
    g.ring('|').put(5, 8, 'X');
    for (const x of [1, 2, 3, 6, 7, 8]) g.put(x, 1, 'b');
    g.put(3, 3, 'k').put(5, 3, 'k').put(7, 3, 'k').put(1, 6, 'p').put(8, 6, 'p').put(4, 5, 'r').put(5, 5, 'r');
    add('lab', '星読堂', g, {
      warps: [warp(5, 8, 1, 1, 'town', 16, 6, 'down')],
      npcs: [
        { id: 'prof', x: 2, y: 5, dir: 'right', look: 'prof', script: 'prof' },
        { id: 'rival_lab', x: 8, y: 5, dir: 'left', look: 'rival', script: 'rival_lab', hideIf: 'rivalLeft' },
        { id: 'ped_a', kind: 'starter', x: 3, y: 3, sp: 4, script: 'pedestal' },
        { id: 'ped_b', kind: 'starter', x: 5, y: 3, sp: 7, script: 'pedestal' },
        { id: 'ped_c', kind: 'starter', x: 7, y: 3, sp: 32, script: 'pedestal' }
      ]
    });
  }

  // ---------- ともしび亭（回復・あずかり所）----------
  {
    const g = grid(10, 8, '-');
    g.ring('|').put(5, 7, 'X');
    g.rect(3, 2, 4, 1, 'c').put(8, 1, 'z').put(1, 1, 'y').put(1, 5, 'p').put(8, 5, 'p').put(4, 5, 'r').put(5, 5, 'r').put(8, 3, 'k');
    add('lodge', 'ともしび亭', g, {
      warps: [warp(5, 7, 1, 1, 'town', 4, 12, 'down')],
      npcs: [
        { id: 'nurse', x: 4, y: 1, dir: 'down', look: 'nurse', script: 'nurse' },
        { id: 'box', kind: 'prop', x: 1, y: 1, script: 'box' },
        { id: 'lodge_guest', x: 2, y: 4, dir: 'right', look: 'scout', script: 'lodge_guest' }
      ]
    });
  }

  // ---------- よろず屋 ----------
  {
    const g = grid(8, 7, '-');
    g.ring('|').put(4, 6, 'X');
    g.rect(1, 2, 4, 1, 'c').put(1, 1, 'b').put(2, 1, 'b').put(6, 1, 'b').put(6, 4, 'p').put(1, 4, 'p');
    add('shop', 'よろず屋', g, {
      warps: [warp(4, 6, 1, 1, 'town', 17, 12, 'down')],
      npcs: [
        { id: 'clerk', x: 3, y: 1, dir: 'down', look: 'clerk', script: 'clerk' },
        { id: 'shop_cust', x: 6, y: 3, dir: 'left', look: 'girl', script: 'shop_cust' }
      ]
    });
  }

  // ---------- かなめ石の試練場 ----------
  {
    const g = grid(8, 13, 'g');
    g.ring('|').put(3, 12, 'X');
    g.put(3, 1, 'L').put(4, 1, 'L').put(2, 0, 'v').put(5, 0, 'v').put(0, 5, 'v').put(7, 5, 'v').put(0, 9, 'v').put(7, 9, 'v');
    for (const y of [5, 6, 7, 8, 9]) { g.put(1, y, 'p'); g.put(6, y, 'p'); }
    add('hall', 'かなめ石の試練場', g, {
      warps: [warp(3, 12, 1, 1, 'town', 10, 16, 'down')],
      npcs: [
        { id: 'keeper', x: 3, y: 3, dir: 'down', look: 'keeper', script: 'keeper' },
        { id: 'hall_t1', kind: 'trainer', x: 3, y: 7, dir: 'down', look: 'scout', sight: 4, wide: 2, trainer: 'hall1' }
      ]
    });
  }

  // ---------- ひだまり道（1ばんどうろ）----------
  {
    const g = grid(16, 26, '.');
    g.rect(0, 0, 2, 26, 'T').rect(14, 0, 2, 26, 'T').rect(0, 0, 16, 1, 'T').rect(0, 25, 16, 1, 'T');
    g.rect(7, 25, 2, 1, '=').rect(5, 0, 2, 1, '=');
    g.rect(7, 17, 2, 8, '=').rect(7, 16, 6, 2, '=').rect(11, 8, 2, 9, '=').rect(5, 8, 8, 2, '=').rect(5, 1, 2, 7, '=');
    g.rect(2, 12, 10, 2, 'T').rect(13, 12, 1, 2, 'T').put(12, 12, '=').put(12, 13, '=');
    g.rect(2, 19, 5, 4, ',').rect(9, 20, 4, 4, ',').rect(2, 14, 5, 3, ',').rect(9, 2, 4, 5, ',').rect(2, 3, 3, 4, ',');
    for (const [x, y] of [[3, 17], [4, 17], [10, 18], [11, 18], [3, 9], [8, 4], [3, 24], [12, 10], [4, 1]]) g.put(x, y, 'f');
    for (const [x, y] of [[2, 8], [3, 8], [13, 15], [13, 16], [10, 11], [4, 25], [12, 24], [2, 25], [2, 2], [13, 7], [13, 6], [3, 2]]) g.put(x, y, 'T');
    g.put(9, 24, 's').put(7, 2, 's');
    add('route1', 'ひだまり道', g, {
      music: 'route1', indoor: false, enc: 'route1',
      warps: [warp(7, 25, 2, 1, 'town', 10, 1, 'up'), warp(5, 0, 2, 1, 'route2', 5, 24, 'up')],
      signs: [
        { x: 9, y: 24, text: 'ひだまり道\nこの さき ほたる街道' },
        { x: 7, y: 2, text: 'ひだまり道\nここから ほたる街道。\nくらい どうくつ ほしくず洞が ある' }
      ],
      npcs: [
        { id: 'r1_kid', x: 6, y: 23, dir: 'right', look: 'kid', script: 'r1_kid' },
        { id: 'rival_r1', x: 12, y: 12, dir: 'down', look: 'rival', script: 'rival_r1', hideIf: 'rival1' },
        { id: 'i_r1_a', kind: 'item', x: 3, y: 10, item: 'drop1', n: 1 },
        { id: 'i_r1_b', kind: 'item', x: 11, y: 3, item: 'lantern', n: 2 }
      ],
      triggers: [{ x: 12, y: 14, w: 1, h: 1, script: 'rival_r1_trigger', unlessFlag: 'rival1' }]
    });
  }

  // ---------- ほたる街道（2ばんどうろ）----------
  {
    const g = grid(20, 26, '.');
    g.rect(0, 0, 2, 26, 'T').rect(18, 0, 2, 26, 'T').rect(0, 25, 20, 1, 'T').rect(0, 0, 20, 2, '#');
    g.rect(5, 25, 2, 1, '=');
    g.rect(5, 17, 2, 8, '=').rect(5, 16, 12, 2, '=').rect(15, 8, 2, 9, '=').rect(8, 8, 9, 2, '=').rect(8, 2, 2, 7, '=');
    g.put(8, 1, 'V').put(9, 1, 'V');
    g.rect(7, 19, 6, 5, ',').rect(10, 11, 4, 4, ',').rect(2, 19, 3, 5, ',').rect(17, 3, 1, 8, ',').rect(3, 2, 4, 5, ',').rect(11, 3, 4, 4, ',');
    g.rect(2, 9, 4, 5, '~').rect(1, 9, 1, 5, 'F').rect(6, 9, 1, 5, 'F');
    for (const [x, y] of [[3, 16], [7, 16], [13, 21], [14, 12], [12, 6], [7, 4], [16, 20], [10, 24], [4, 7]]) g.put(x, y, 'f');
    for (const [x, y] of [[3, 15], [2, 16], [9, 18], [14, 19], [16, 19], [11, 9], [12, 11], [13, 8], [16, 4], [7, 6], [7, 7], [4, 24], [13, 24], [11, 20]]) g.put(x, y, 'T');
    g.put(7, 23, 's').put(10, 3, 's');
    add('route2', 'ほたる街道', g, {
      music: 'route2', indoor: false, enc: 'route2',
      warps: [warp(5, 25, 2, 1, 'route1', 5, 1, 'up'), warp(8, 1, 2, 1, 'cave', 8, 22, 'up')],
      signs: [
        { x: 7, y: 23, text: 'ほたる街道\nよる ほたるが とびかう みち' },
        { x: 10, y: 3, text: 'ほしくず洞\nほしの かけらが ねむる どうくつ。\nあかりを わすれずに' }
      ],
      npcs: [
        { id: 'granny', x: 7, y: 24, dir: 'left', look: 'elder', script: 'granny' },
        { id: 'r2_a', kind: 'trainer', x: 12, y: 16, dir: 'left', look: 'scout', sight: 5, wide: 1, trainer: 'r2a' },
        { id: 'r2_b', kind: 'trainer', x: 15, y: 11, dir: 'down', look: 'girl', sight: 5, wide: 1, trainer: 'r2b' },
        { id: 'hiker', x: 9, y: 4, dir: 'down', look: 'man', script: 'hiker' },
        { id: 'i_r2_a', kind: 'item', x: 4, y: 5, item: 'bell', n: 1 },
        { id: 'i_r2_b', kind: 'item', x: 17, y: 12, item: 'silver', n: 1 },
        { id: 'i_r2_c', kind: 'item', x: 3, y: 21, item: 'drop2', n: 1 }
      ]
    });
  }

  // ---------- ほしくず洞 ----------
  {
    const g = grid(18, 24, '%');
    g.rect(8, 20, 2, 4, '"').rect(8, 12, 2, 8, ':').rect(3, 10, 12, 4, ':').rect(3, 5, 2, 6, ':').rect(3, 5, 3, 2, ':').rect(5, 1, 8, 5, '"').rect(10, 17, 6, 2, ':');
    g.put(9, 1, 'A');
    for (const [x, y] of [[6, 11], [12, 12], [4, 3], [13, 3], [15, 18], [7, 2], [11, 5]]) g.put(x, y, 'C');
    for (const [x, y] of [[11, 11], [5, 13], [8, 15], [14, 10], [12, 4]]) g.put(x, y, '^');
    add('cave', 'ほしくず洞', g, {
      music: 'cave', indoor: false, enc: 'cave', dark: true,
      warps: [warp(8, 23, 2, 1, 'route2', 8, 2, 'down')],
      signs: [],
      npcs: [
        { id: 'cave_t', kind: 'trainer', x: 4, y: 8, dir: 'down', look: 'miner', sight: 4, wide: 1, trainer: 'cave1' },
        { id: 'altar', kind: 'prop', x: 9, y: 1, script: 'altar' },
        { id: 'i_cave_a', kind: 'item', x: 15, y: 17, item: 'seed', n: 1 },
        { id: 'i_cave_b', kind: 'item', x: 3, y: 12, item: 'drop2', n: 2 }
      ]
    });
  }
})(globalThis.SM = globalThis.SM || {});
