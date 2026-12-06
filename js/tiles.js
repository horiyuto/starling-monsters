(function (SM) {
  'use strict';
  // マップのタイルと人物のドット絵。すべてコードで描くオリジナル（外部画像なし）。
  const TS = 16;
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const noise = (v, i) => SM.hash(v, i, 77);

  // ---- 屋外 ----
  const grass = (g, v) => {
    R(g, '#5db85a', 0, 0, 16, 16);
    for (let i = 0; i < 6; i++) R(g, noise(v, i) < 0.6 ? '#4aa24b' : '#7fd06a', Math.floor(noise(v, i + 9) * 14), Math.floor(noise(v, i + 20) * 14), 2, 1);
  };
  const roof = (base, dark, lite) => g => {
    R(g, base, 0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) { R(g, dark, 0, y + 3, 16, 1); for (let x = (y / 4 % 2) * 4; x < 16; x += 8) R(g, lite, x, y, 4, 1); }
    R(g, dark, 0, 15, 16, 1);
  };
  const wall = g => { R(g, '#efe2c0', 0, 0, 16, 16); R(g, '#e0d0a4', 0, 7, 16, 1); R(g, '#e0d0a4', 8, 0, 1, 7); R(g, '#e0d0a4', 3, 8, 1, 6); R(g, '#cdb98a', 0, 14, 16, 2); };
  const indoorFloor = g => { R(g, '#c99c64', 0, 0, 16, 16); R(g, '#a87a44', 0, 7, 16, 1); R(g, '#a87a44', 0, 15, 16, 1); R(g, '#a87a44', 5, 0, 1, 7); R(g, '#a87a44', 11, 8, 1, 7); R(g, '#d8ae76', 0, 0, 16, 1); R(g, '#d8ae76', 0, 8, 16, 1); };
  const caveFloor = (g, v) => {
    R(g, '#4a3f5c', 0, 0, 16, 16);
    for (let i = 0; i < 7; i++) R(g, noise(v, i) < 0.7 ? '#5d5170' : '#3a3050', Math.floor(noise(v, i + 9) * 13), Math.floor(noise(v, i + 20) * 14), 3, 1);
  };

  // glyph: [かべ=通れない, 描画関数(g, variant, frame), 揺らぎ(variant を使うか)]
  const T = {
    '.': [0, grass, 1],
    ',': [0, (g, v) => {
      R(g, '#3f9a48', 0, 0, 16, 16);
      for (const [x, y] of [[1, 2], [9, 1], [4, 8], [11, 8], [0, 12], [8, 13]]) {
        R(g, '#2c7a3a', x, y + 2, 1, 3); R(g, '#2c7a3a', x + 4, y + 2, 1, 3); R(g, '#7fd06a', x + 1, y, 1, 5); R(g, '#7fd06a', x + 3, y + 1, 1, 4); R(g, '#9be07f', x + 2, y - 1 < 0 ? 0 : y - 1, 1, 6);
      }
      if (v === 1) R(g, '#2c7a3a', 7, 6, 2, 1);
    }, 1],
    '=': [0, (g, v) => {
      R(g, '#dcc58f', 0, 0, 16, 16);
      for (let i = 0; i < 5; i++) R(g, noise(v, i) < 0.5 ? '#c9ad72' : '#efe0b5', Math.floor(noise(v, i + 9) * 13), Math.floor(noise(v, i + 20) * 14), 2, 1);
    }, 1],
    'T': [1, g => {
      grass(g, 0);
      R(g, '#6b4a2a', 7, 11, 3, 5); R(g, '#4a3018', 7, 11, 1, 5);
      const rows = [[5, 10], [3, 12], [2, 13], [2, 13], [2, 13], [2, 13], [2, 13], [3, 12], [4, 11], [6, 9]];
      rows.forEach(([a, b], i) => R(g, i < 3 ? '#49b04b' : '#2f8a3a', a, 1 + i, b - a + 1, 1));
      R(g, '#7fd06a', 4, 3, 3, 1); R(g, '#7fd06a', 3, 4, 2, 2); R(g, '#1f6a2a', 4, 9, 8, 1);
    }, 0],
    'f': [0, (g, v) => {
      grass(g, v);
      const cols = ['#ff8fb5', '#ffe45a', '#ffffff', '#b98cff'];
      for (let i = 0; i < 3; i++) { const x = 2 + i * 5 + Math.floor(noise(v, i) * 2), y = 3 + Math.floor(noise(v, i + 5) * 8); R(g, cols[(v + i) % 4], x, y, 2, 2); R(g, '#ffd24a', x, y, 1, 1); R(g, '#2f8a3a', x, y + 2, 1, 1); }
    }, 1],
    '~': [1, (g, v, f) => {
      R(g, '#3d8fe0', 0, 0, 16, 16);
      for (let i = 0; i < 3; i++) { const y = 2 + i * 5, x = (f * 3 + i * 5) % 12; R(g, '#7ac2ff', x, y, 5, 1); R(g, '#7ac2ff', (x + 8) % 12, y + 2, 3, 1); }
    }, 0],
    'F': [1, g => {
      grass(g, 1);
      R(g, '#8a5a30', 0, 6, 16, 2); R(g, '#8a5a30', 0, 10, 16, 2); R(g, '#b07a44', 0, 6, 16, 1); R(g, '#b07a44', 0, 10, 16, 1);
      for (const x of [1, 7, 13]) { R(g, '#6b4a2a', x, 4, 2, 11); R(g, '#b07a44', x, 4, 1, 3); }
    }, 0],
    '#': [1, g => {
      R(g, '#7d6f64', 0, 0, 16, 16);
      R(g, '#9c8d80', 0, 0, 16, 2); R(g, '#9c8d80', 2, 5, 5, 3); R(g, '#9c8d80', 9, 9, 5, 3);
      R(g, '#5a4e46', 0, 7, 16, 1); R(g, '#5a4e46', 8, 0, 1, 7); R(g, '#5a4e46', 4, 8, 1, 8); R(g, '#5a4e46', 12, 12, 1, 4);
    }, 0],
    'V': [0, g => {
      R(g, '#7d6f64', 0, 0, 16, 16); R(g, '#9c8d80', 0, 0, 16, 2);
      R(g, '#2a1f3d', 3, 4, 10, 12); R(g, '#2a1f3d', 4, 3, 8, 1); R(g, '#1a1030', 5, 6, 6, 10);
      R(g, '#ffe45a', 7, 12, 2, 2);
    }, 0],
    'l': [1, g => {
      grass(g, 2);
      R(g, '#3a3050', 7, 6, 2, 10); R(g, '#3a3050', 5, 14, 6, 2);
      R(g, '#3a3050', 5, 1, 6, 1); R(g, '#3a3050', 5, 7, 6, 1); R(g, '#3a3050', 5, 1, 1, 7); R(g, '#3a3050', 10, 1, 1, 7);
      R(g, '#ffd75a', 6, 2, 4, 5); R(g, '#fff4b0', 7, 3, 2, 3);
    }, 0],
    's': [1, g => {
      grass(g, 3);
      R(g, '#6b4a2a', 7, 9, 2, 6); R(g, '#b07a44', 2, 2, 12, 8); R(g, '#8a5a30', 2, 2, 12, 1); R(g, '#8a5a30', 2, 9, 12, 1);
      R(g, '#6b4a2a', 4, 4, 8, 1); R(g, '#6b4a2a', 4, 6, 6, 1);
    }, 0],
    'R': [1, roof('#d2553f', '#9c3a2c', '#e87a5f'), 0],
    'U': [1, roof('#4a78d6', '#2f4f9c', '#6f98ee'), 0],
    'H': [1, roof('#4aa860', '#2f7a44', '#6fc884'), 0],
    'M': [1, roof('#8a5ac8', '#5c3a95', '#a984e0'), 0],
    'N': [1, roof('#8d8d9a', '#62626f', '#adadba'), 0],
    'Q': [1, wall, 0],
    'W': [1, g => { wall(g); R(g, '#6b4a2a', 3, 2, 10, 9); R(g, '#7ac2ff', 4, 3, 8, 7); R(g, '#6b4a2a', 7, 3, 2, 7); R(g, '#6b4a2a', 4, 6, 8, 1); R(g, '#bfe6ff', 5, 4, 2, 1); }, 0],
    'D': [0, g => { wall(g); R(g, '#4a3018', 3, 1, 10, 15); R(g, '#8a5a30', 4, 2, 8, 14); R(g, '#a87a44', 4, 2, 8, 1); R(g, '#6b4a2a', 7, 2, 2, 14); R(g, '#ffd75a', 10, 9, 1, 2); }, 0],
    // ---- 屋内 ----
    '-': [0, indoorFloor, 0],
    '|': [1, g => {
      R(g, '#e8d9b0', 0, 0, 16, 16); for (let x = 0; x < 16; x += 4) R(g, '#dccb9a', x, 0, 1, 10);
      R(g, '#8a5a3a', 0, 10, 16, 6); R(g, '#a87a54', 0, 10, 16, 1); R(g, '#6b4a2a', 0, 15, 16, 1); R(g, '#6b4a2a', 7, 10, 1, 5);
    }, 0],
    'c': [1, g => { indoorFloor(g); R(g, '#6b4a2a', 0, 4, 16, 12); R(g, '#a8703c', 0, 2, 16, 4); R(g, '#c88c52', 0, 2, 16, 1); R(g, '#8a5a30', 2, 8, 5, 6); R(g, '#8a5a30', 9, 8, 5, 6); }, 0],
    'b': [1, (g, v) => {
      R(g, '#6b4a2a', 0, 0, 16, 16); R(g, '#3a2812', 1, 1, 14, 6); R(g, '#3a2812', 1, 9, 14, 6);
      const cols = ['#d2553f', '#4a78d6', '#e8c34a', '#4aa860', '#8a5ac8', '#f2e6c6'];
      for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) R(g, cols[Math.floor(noise(v + r * 7, i) * 6)], 1 + i * 2 + (i > 3 ? 1 : 0), r ? 10 : 2, 2, r ? 5 : 5);
    }, 1],
    'p': [1, g => { indoorFloor(g); R(g, '#c8643c', 4, 9, 8, 6); R(g, '#a04a28', 4, 9, 8, 1); R(g, '#3f9a48', 3, 2, 10, 7); R(g, '#7fd06a', 5, 3, 3, 3); R(g, '#2c7a3a', 8, 6, 4, 2); }, 0],
    'k': [1, g => { indoorFloor(g); R(g, '#6b4a2a', 3, 10, 2, 5); R(g, '#6b4a2a', 11, 10, 2, 5); R(g, '#b07a44', 1, 5, 14, 6); R(g, '#c88c52', 1, 5, 14, 1); R(g, '#f2e6c6', 6, 6, 4, 3); }, 0],
    'u': [1, g => { indoorFloor(g); R(g, '#6b4a2a', 1, 1, 14, 15); R(g, '#f2e6c6', 2, 2, 12, 4); R(g, '#4a78d6', 2, 6, 12, 9); R(g, '#6f98ee', 2, 6, 12, 2); R(g, '#2f4f9c', 2, 13, 12, 2); }, 0],
    'r': [0, g => { indoorFloor(g); R(g, '#b0403c', 1, 1, 14, 14); R(g, '#e8a04a', 2, 2, 12, 12); R(g, '#b0403c', 3, 3, 10, 10); R(g, '#ffe45a', 7, 7, 2, 2); }, 0],
    'X': [0, g => { indoorFloor(g); R(g, '#6b4a2a', 1, 4, 14, 8); R(g, '#8a5a30', 2, 5, 12, 6); R(g, '#b07a44', 2, 7, 12, 1); }, 0],
    'z': [1, (g, v, f) => {
      indoorFloor(g); R(g, '#8d8d9a', 3, 9, 10, 6); R(g, '#adadba', 3, 9, 10, 1); R(g, '#62626f', 3, 14, 10, 1);
      R(g, f ? '#fff4b0' : '#ffd75a', 5, 2, 6, 6); R(g, '#fff9d8', 6, 3, 3, 3); R(g, 'rgba(255,215,90,.35)', 3, 0, 10, 9);
    }, 0],
    'y': [1, g => { indoorFloor(g); R(g, '#6b4a2a', 2, 5, 12, 10); R(g, '#8a5a30', 2, 5, 12, 4); R(g, '#c88c52', 2, 5, 12, 1); R(g, '#ffd75a', 7, 8, 2, 3); R(g, '#3a2812', 2, 9, 12, 1); }, 0],
    'g': [0, g => { R(g, '#b8b8c8', 0, 0, 16, 16); R(g, '#9a9ab0', 0, 0, 8, 8); R(g, '#9a9ab0', 8, 8, 8, 8); R(g, '#cfcfde', 0, 0, 16, 1); }, 0],
    'v': [1, g => { R(g, '#6e6e84', 0, 0, 16, 16); R(g, '#4e4e64', 0, 14, 16, 2); R(g, '#8a5ac8', 3, 0, 10, 13); R(g, '#a984e0', 3, 0, 10, 2); R(g, '#ffe45a', 7, 4, 2, 5); R(g, '#ffe45a', 5, 6, 6, 1); R(g, '#8a5ac8', 3, 13, 3, 2); R(g, '#8a5ac8', 10, 13, 3, 2); }, 0],
    'L': [1, g => { R(g, '#b8b8c8', 0, 0, 16, 16); R(g, '#62626f', 4, 12, 8, 4); R(g, '#8d8d9a', 6, 6, 4, 7); R(g, '#62626f', 3, 3, 10, 4); R(g, '#3a3a48', 5, 1, 6, 2); }, 0],
    'O': [1, (g, v, f) => {
      R(g, '#b8b8c8', 0, 0, 16, 16); R(g, '#62626f', 4, 12, 8, 4); R(g, '#8d8d9a', 6, 6, 4, 7); R(g, '#62626f', 3, 3, 10, 4);
      R(g, 'rgba(255,200,80,.35)', 0, 0, 16, 12); R(g, '#ff9a3a', 5, f ? 0 : 1, 6, 4); R(g, '#ffd75a', 6, f ? 1 : 2, 4, 3); R(g, '#fff4b0', 7, 2, 2, 2);
    }, 0],
    // ---- ほしくず洞 ----
    ':': [0, caveFloor, 1],
    '"': [0, (g, v) => { caveFloor(g, v); for (let i = 0; i < 4; i++) R(g, i % 2 ? '#3f7a4a' : '#5fa860', Math.floor(noise(v, i + 3) * 12), Math.floor(noise(v, i + 30) * 12), 4, 2); }, 1],
    '%': [1, (g, v) => {
      R(g, '#2b2440', 0, 0, 16, 16); R(g, '#3d3458', 0, 0, 16, 1); R(g, '#1c1630', 0, 8, 16, 1); R(g, '#1c1630', 8, 0, 1, 8); R(g, '#1c1630', 3, 9, 1, 7);
      R(g, '#4a3f6c', 2, 2, 4, 2); R(g, '#4a3f6c', 10, 10, 4, 3);
    }, 0],
    '^': [1, g => { caveFloor(g, 1); R(g, '#2b2440', 3, 12, 10, 3); R(g, '#3d3458', 5, 6, 6, 7); R(g, '#4a3f6c', 6, 3, 4, 4); R(g, '#5d5170', 7, 1, 2, 3); R(g, '#6e6290', 6, 6, 1, 6); }, 0],
    'C': [1, (g, v, f) => {
      caveFloor(g, 2); R(g, '#2b2440', 2, 13, 12, 2);
      R(g, '#58b4ff', 6, 2, 4, 11); R(g, '#9fd8ff', 7, 3, 1, 8); R(g, '#b98cff', 2, 7, 4, 7); R(g, '#d6b8ff', 3, 8, 1, 4); R(g, '#7fe0c0', 10, 8, 4, 6);
      if (f) { R(g, '#ffffff', 5, 4, 1, 1); R(g, '#ffffff', 12, 9, 1, 1); } else R(g, '#ffffff', 3, 8, 1, 1);
    }, 0],
    'A': [1, (g, v, f) => {
      caveFloor(g, 3); R(g, '#8d8d9a', 2, 9, 12, 6); R(g, '#adadba', 2, 9, 12, 1); R(g, '#62626f', 2, 14, 12, 1);
      R(g, 'rgba(255,244,176,.30)', 1, 0, 14, 12); R(g, '#ffe45a', 6, f ? 2 : 3, 4, 6); R(g, '#fff9d8', 7, f ? 3 : 4, 2, 3); R(g, '#ffe45a', 5, 5, 6, 2);
    }, 0],
    'e': [1, g => { caveFloor(g, 3); R(g, '#8d8d9a', 2, 9, 12, 6); R(g, '#adadba', 2, 9, 12, 1); R(g, '#62626f', 2, 14, 12, 1); R(g, '#62626f', 5, 8, 6, 1); }, 0]
  };
  SM.TILEDEF = T;
  SM.isSolid = ch => { const t = T[ch]; return !t || t[0] === 1; };

  let cache = null;
  SM.tileImg = (ch, x, y, frame) => {
    const t = T[ch] || T['.'];
    const v = t[2] ? Math.floor(SM.hash(x, y, 5) * 3) : 0;
    const f = frame ? 1 : 0, key = ch + v + f;
    cache = cache || {};
    let c = cache[key];
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = TS;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      t[1](g, v, f);
      cache[key] = c;
    }
    return c;
  };

  // ---- 人物 ----
  SM.LOOKS = {
    hero: { hair: '#4a2f1e', skin: '#f2c9a0', shirt: '#e8564a', pants: '#3a4a8a', hat: '#f4e6a6' },
    heroF: { hair: '#7a3a1e', skin: '#f2c9a0', shirt: '#e8564a', pants: '#3a4a8a', hat: '#f4e6a6' },
    rival: { hair: '#3a5acc', skin: '#f2c9a0', shirt: '#3aa0a0', pants: '#2a2a50' },
    prof: { hair: '#c8c8d8', skin: '#f2c9a0', shirt: '#f4f4fa', pants: '#5a4a80', coat: '#f4f4fa' },
    kid: { hair: '#e8a03a', skin: '#f2c9a0', shirt: '#4aa860', pants: '#6b4a2a' },
    girl: { hair: '#8a3a6a', skin: '#f2c9a0', shirt: '#e87aa0', skirt: '#b0403c', long: 1 },
    woman: { hair: '#5a3a2a', skin: '#f2c9a0', shirt: '#7a5ac8', skirt: '#4a3a80', long: 1 },
    man: { hair: '#3a2a1a', skin: '#e0b088', shirt: '#4a78d6', pants: '#3a3a50' },
    elder: { hair: '#e8e8f0', skin: '#e8c098', shirt: '#8a6a3a', pants: '#5a4a30', coat: '#8a6a3a' },
    keeper: { hair: '#8a7a64', skin: '#d8a878', shirt: '#6e6e84', pants: '#3a3a50', coat: '#6e6e84', hat: '#c8ab78' },
    miner: { hair: '#2a2a2a', skin: '#d8a878', shirt: '#d8a03a', pants: '#4a4a60', hat: '#e8c34a' },
    scout: { hair: '#2a6a4a', skin: '#f2c9a0', shirt: '#4aa860', pants: '#6b4a2a', hat: '#4aa860' },
    clerk: { hair: '#5a3a2a', skin: '#f2c9a0', shirt: '#4a9a70', pants: '#3a3a50', hat: '#f2e6c6' },
    nurse: { hair: '#e8a03a', skin: '#f2c9a0', shirt: '#f4f4fa', skirt: '#d2553f', long: 1, hat: '#f4f4fa' }
  };
  const pcache = {};
  const personImg = (look, dir, frame) => {
    const key = JSON.stringify(look) + dir + frame;
    let c = pcache[key];
    if (c) return c;
    c = pcache[key] = document.createElement('canvas'); c.width = c.height = TS;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const side = dir === 'left' || dir === 'right', up = dir === 'up';
    const hair = look.hair, skin = look.skin, ink = '#2a1f3d';
    R(g, 'rgba(0,0,0,.22)', 4, 14, 8, 2);
    // 足
    const lift = frame === 1 ? 1 : 0, lift2 = frame === 2 ? 1 : 0;
    const pc = look.pants || look.skirt || '#3a3a50';
    if (!look.coat) {
      R(g, pc, 5, 12, 2, 2 - lift); R(g, pc, 9, 12, 2, 2 - lift2);
    }
    R(g, ink, 5, 14 - lift, 2, 1); R(g, ink, 9, 14 - lift2, 2, 1);
    // からだ
    if (look.coat) { R(g, look.coat, 4, 8, 8, 6); R(g, '#00000022', 4, 13, 8, 1); R(g, look.shirt, 7, 8, 2, 5); }
    else R(g, look.shirt, 5, 8, 6, 4);
    if (look.skirt) { R(g, look.skirt, 4, 11, 8, 3); R(g, look.shirt, 5, 8, 6, 3); }
    // うで
    if (side) { R(g, look.coat || look.shirt, 6, 9, 4, 3); R(g, skin, 7, 11, 2, 1); }
    else { R(g, look.coat || look.shirt, 3, 8, 2, 3 - lift2); R(g, look.coat || look.shirt, 11, 8, 2, 3 - lift); R(g, skin, 3, 11 - lift2, 2, 1); R(g, skin, 11, 11 - lift, 2, 1); }
    // 頭
    R(g, skin, 5, 3, 6, 5);
    if (side) R(g, skin, 5, 3, 6, 5);
    // 髪
    if (up) { R(g, hair, 4, 2, 8, 6); if (look.long) R(g, hair, 4, 8, 8, 2); }
    else if (side) {
      R(g, hair, 4, 2, 8, 3); R(g, hair, 4, 5, 3, 3); if (look.long) R(g, hair, 4, 8, 3, 3);
      R(g, ink, 9, 6, 1, 1);
    } else {
      R(g, hair, 4, 2, 8, 3); R(g, hair, 4, 5, 1, 3); R(g, hair, 11, 5, 1, 3); if (look.long) { R(g, hair, 4, 8, 1, 3); R(g, hair, 11, 8, 1, 3); }
      R(g, ink, 6, 6, 1, 1); R(g, ink, 9, 6, 1, 1);
    }
    if (look.hat) {
      R(g, look.hat, 4, 1, 8, 3); R(g, look.hat, 5, 0, 6, 1);
      if (!up) R(g, '#00000030', 4, 3, 8, 1);
      if (side) R(g, look.hat, 9, 3, 3, 1);
    }
    if (dir === 'left') { // 横向きの原画は右向きなので、左向きは反転する
      const f = document.createElement('canvas'); f.width = f.height = TS;
      const fg = f.getContext('2d'); fg.translate(TS, 0); fg.scale(-1, 1); fg.drawImage(c, 0, 0);
      pcache[key] = f; return f;
    }
    return c;
  };
  SM.personImg = personImg;
  SM.drawPerson = (g, x, y, dir, frame, look) => { g.drawImage(personImg(look, dir, frame), Math.round(x), Math.round(y) - 3); };

  // ふきだしの「!」と、ひろえるものの輝き
  SM.drawBang = (g, x, y) => {
    R(g, '#ffffff', x + 4, y - 14, 8, 11); R(g, '#d2553f', x + 7, y - 12, 2, 5); R(g, '#d2553f', x + 7, y - 6, 2, 2);
    R(g, '#ffffff', x + 7, y - 4, 2, 2);
  };
  SM.drawSpark = (g, x, y, t) => {
    const k = Math.floor(t / 250) % 2;
    R(g, '#ffe45a', x + 6, y + 6, 4, 4); R(g, '#fff9d8', x + 7, y + 7, 2, 2);
    if (k) { R(g, '#ffe45a', x + 7, y + 3, 2, 10); R(g, '#ffe45a', x + 3, y + 7, 10, 2); }
  };
})(globalThis.SM = globalThis.SM || {});
