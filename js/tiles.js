(function (SM) {
  'use strict';
  // マップのタイルと人物のドット絵。すべてコードで描くオリジナル（外部画像なし）。
  // 土台は 16×16 の設計図 (T) で、実際には 2 倍の細かさ(32×32)に拡大・整形して使う。
  // 目立つタイルは細かい描き込み (HI) で専用に描き直している。
  const TS = 16, RES = 2, PX = TS * RES;
  const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const noise = (v, i) => SM.hash(v, i, 77);

  // ---- 細かいドット用の道具（アンチエイリアスなしで塗る） ----
  const P = R;
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; gg *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; gg += (255 - gg) * f; b += (255 - b) * f; }
    return '#' + [r, gg, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  };
  const ell = (g, col, cx, cy, rx, ry) => {
    g.fillStyle = col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = (y + 0.5 - cy) / ry; if (Math.abs(dy) > 1) continue;
      const w = rx * Math.sqrt(1 - dy * dy), x0 = Math.round(cx - w), x1 = Math.round(cx + w);
      if (x1 > x0) g.fillRect(x0, y, x1 - x0, 1);
    }
  };
  const poly = (g, col, pts) => {
    g.fillStyle = col;
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) { const x0 = Math.round(xs[k]), x1 = Math.round(xs[k + 1]); if (x1 > x0) g.fillRect(x0, y, x1 - x0, 1); }
    }
  };
  SM.px = { rect: P, ell, poly, shade };

  // ---- 屋外 ----
  // 地面タイルの上に物を置くタイルは、土台の種類だけ記録しておき、細かい地面の上に重ねる
  const grass = (g, v) => { g.bg = ['grass', v || 0]; };
  const roof = (base, dark, lite) => g => {
    R(g, base, 0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) { R(g, dark, 0, y + 3, 16, 1); for (let x = (y / 4 % 2) * 4; x < 16; x += 8) R(g, lite, x, y, 4, 1); }
    R(g, dark, 0, 15, 16, 1);
  };
  const wall = g => { R(g, '#efe2c0', 0, 0, 16, 16); R(g, '#e0d0a4', 0, 7, 16, 1); R(g, '#e0d0a4', 8, 0, 1, 7); R(g, '#e0d0a4', 3, 8, 1, 6); R(g, '#cdb98a', 0, 14, 16, 2); };
  const indoorFloor = g => { g.bg = ['floor', 0]; };
  const caveFloor = (g, v) => { g.bg = ['cave', v || 0]; };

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
    }, 1],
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

  // ---- 細かい地面 (32×32) ----
  const cv = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const ctx = c => { const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return g; };
  const hn = (x, y, s) => SM.hash(x + s * 31, y, s + 101);
  const speckle = (g, w, a, b, s, lo, hi) => {
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const n = hn(x, y, s);
      if (n < lo) R(g, a, x, y, 1, 1); else if (n > hi) R(g, b, x, y, 1, 1);
    }
  };
  const ground32 = (g, kind, s) => {
    if (kind === 'grass') {
      R(g, '#5db85a', 0, 0, PX, PX); speckle(g, PX, '#54ae52', '#69c564', s, 0.1, 0.93);
      for (let i = 0; i < 6; i++) {
        const x = Math.floor(hn(i, 0, s + 7) * 27) + 1, y = Math.floor(hn(i, 1, s + 7) * 25) + 4;
        R(g, '#48a049', x, y + 1, 1, 2); R(g, '#7fd06a', x + 1, y, 1, 3); R(g, '#58b455', x + 2, y + 1, 1, 2);
      }
    } else if (kind === 'floor') {
      R(g, '#c99c64', 0, 0, PX, PX);
      const seam = [10, 26, 4, 18];
      for (let r = 0; r < 4; r++) {
        const y0 = r * 8;
        R(g, '#d8ae76', 0, y0, PX, 1); R(g, '#d2a46c', 0, y0 + 1, PX, 1);
        R(g, '#a87a44', 0, y0 + 7, PX, 1); R(g, '#b88a54', 0, y0 + 6, PX, 1);
        R(g, '#a87a44', seam[r], y0 + 1, 1, 6); R(g, '#d8ae76', seam[r] + 1, y0 + 1, 1, 5);
        for (let k = 0; k < 3; k++) { const gx = Math.floor(hn(r, k, 9) * 26); R(g, '#bd8f58', gx, y0 + 3 + (k % 2), 4, 1); R(g, '#d2a46c', gx + 1, y0 + 4 + (k % 2), 3, 1); }
      }
    } else if (kind === 'cave') {
      R(g, '#4a3f5c', 0, 0, PX, PX); speckle(g, PX, '#41374f', '#544969', s + 3, 0.12, 0.9);
      for (let i = 0; i < 4; i++) {
        const x = Math.floor(hn(i, 2, s + 11) * 24) + 1, y = Math.floor(hn(i, 3, s + 11) * 25) + 1;
        R(g, '#3a3050', x + 1, y + 3, 5, 1); R(g, '#5d5170', x, y, 5, 3); R(g, '#7a6e98', x, y, 3, 1); R(g, '#4a3f62', x + 3, y + 2, 2, 1);
      }
    } else if (kind === 'path') {
      R(g, '#dcc58f', 0, 0, PX, PX); speckle(g, PX, '#d2ba80', '#e6d3a2', s + 5, 0.14, 0.9);
      for (let i = 0; i < 5; i++) {
        const x = Math.floor(hn(i, 4, s + 13) * 27) + 1, y = Math.floor(hn(i, 5, s + 13) * 28) + 1;
        R(g, '#c2a56a', x, y + 1, 3, 1); R(g, '#efe0b5', x, y, 2, 1);
      }
    }
  };
  const wrap = (x, fn) => { fn(x); if (x < 8) fn(x + PX); if (x > PX - 8) fn(x - PX); };
  const outlinePoly = (g, pts, fill, out) => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) poly(g, out, pts.map(p => [p[0] + dx, p[1] + dy]));
    poly(g, fill, pts);
  };

  const HI = {};
  HI['.'] = (g, v) => ground32(g, 'grass', v);
  HI['='] = (g, v) => ground32(g, 'path', v);
  HI['-'] = g => ground32(g, 'floor', 0);
  HI[':'] = (g, v) => ground32(g, 'cave', v);
  HI['"'] = (g, v) => {
    ground32(g, 'cave', v);
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(hn(i, 6, v + 21) * 22) + 2, y = Math.floor(hn(i, 7, v + 21) * 22) + 2;
      R(g, '#2f6a3c', x, y + 3, 7, 1); R(g, '#3f7a4a', x + 1, y + 1, 1, 3); R(g, '#5fa860', x + 3, y, 1, 4); R(g, '#7fc874', x + 3, y, 1, 2); R(g, '#4a8a52', x + 5, y + 2, 1, 2);
    }
  };
  HI[','] = (g, v) => {
    R(g, '#3f9a48', 0, 0, PX, PX); speckle(g, PX, '#378f41', '#48a64f', v + 40, 0.1, 0.92);
    const tuft = (x, y, h) => {
      R(g, '#2c7a3a', x - 5, y - 1, 11, 2);
      R(g, '#2c7a3a', x - 4, y - h + 4, 2, h - 3); R(g, '#3a9544', x - 3, y - h + 5, 1, h - 5);
      R(g, '#7fd06a', x - 1, y - h, 3, h + 1); R(g, '#a8e88f', x, y - h, 1, h - 2); R(g, '#9be07f', x - 1, y - h + 1, 1, 2);
      R(g, '#4fb057', x + 3, y - h + 3, 2, h - 2); R(g, '#6cc668', x + 3, y - h + 3, 1, 3);
    };
    const rows = [[9, 5, 21], [16, 13, 27], [23, 4, 18], [30, 11, 25]];
    rows.forEach(([y, a, b], i) => [a, b].forEach((x, k) => { const jx = Math.floor(hn(i, k, v + 50) * 3) - 1, h = 7 + ((i + k + v) % 2); wrap(x + jx, xx => tuft(xx, y, h)); }));
  };
  HI.T = g => {
    ground32(g, 'grass', 0);
    ell(g, 'rgba(0,0,0,.2)', 16, 29.5, 10, 2.3);
    R(g, '#4a3018', 13, 21, 7, 10); R(g, '#6b4a2a', 14, 21, 4, 10); R(g, '#8a5a30', 14, 21, 1, 9); R(g, '#4a3018', 11, 29, 3, 2); R(g, '#4a3018', 19, 29, 3, 2);
    ell(g, '#1f5a2a', 16, 12.5, 14.2, 11.9);
    ell(g, '#2a7f36', 16, 12.5, 13, 10.8);
    ell(g, '#3c9a42', 15, 11, 12, 9.6);
    ell(g, '#56b34d', 13.5, 9, 9, 7.2);
    ell(g, '#7fd06a', 11, 6.5, 4.6, 3);
    ell(g, '#a8e88f', 9.5, 5.5, 2, 1.2);
    for (let i = 0; i < 26; i++) {
      const x = 3 + Math.floor(hn(i, 8, 3) * 25), y = 2 + Math.floor(hn(i, 9, 3) * 20);
      const dx = (x - 16) / 13, dy = (y - 12.5) / 10.5;
      if (dx * dx + dy * dy > 0.8) continue;
      if (x + y < 26) R(g, '#6fc860', x, y, 2, 1); else if (x + y > 31) R(g, '#256f31', x, y, 2, 1);
    }
  };
  HI.f = (g, v) => {
    ground32(g, 'grass', v);
    const cols = ['#ff8fb5', '#ffe45a', '#ffffff', '#b98cff'];
    for (let i = 0; i < 3; i++) {
      const x = 2 + i * 10 + Math.floor(hn(i, 2, v) * 3), y = 5 + Math.floor(hn(i, 3, v) * 14), c = cols[(v + i) % 4];
      R(g, '#2f8a3a', x + 2, y + 6, 1, 4); R(g, '#3f9a48', x + 3, y + 8, 3, 1);
      R(g, c, x + 2, y, 2, 2); R(g, c, x + 2, y + 4, 2, 2); R(g, c, x, y + 2, 2, 2); R(g, c, x + 4, y + 2, 2, 2);
      R(g, shade(c, -0.18), x + 2, y + 5, 2, 1); R(g, shade(c, -0.18), x + 4, y + 3, 2, 1);
      R(g, '#ffd24a', x + 2, y + 2, 2, 2); R(g, '#ff9a1a', x + 3, y + 3, 1, 1);
    }
  };
  HI['~'] = (g, v, f) => {
    R(g, '#4a9be8', 0, 0, PX, 12); R(g, '#3d8fe0', 0, 12, PX, 12); R(g, '#3584d6', 0, 24, PX, 8);
    const w = (x, y, len) => wrap(((x % PX) + PX) % PX, xx => { R(g, '#2f78c8', xx, y + 1, len, 1); R(g, '#8ccfff', xx, y, len, 1); R(g, '#d4efff', xx + 1, y, Math.max(1, len - 5), 1); });
    for (let i = 0; i < 4; i++) {
      const y = 3 + i * 8, x = f * 8 + i * 11;
      w(x, y, 9); w(x + 17, y + 4, 6);
    }
    for (let i = 0; i < 5; i++) R(g, '#ffffff', Math.floor(hn(i, f, 61) * 30) + 1, Math.floor(hn(i, f + 3, 61) * 30) + 1, 1, 1);
  };
  const roofHi = (base, dark, lite) => g => {
    R(g, base, 0, 0, PX, PX);
    for (let r = 0; r < 4; r++) {
      const y0 = r * 8, off = (r % 2) * 4;
      R(g, shade(base, -0.1), 0, y0 + 5, PX, 2); R(g, lite, 0, y0, PX, 1); R(g, shade(base, 0.12), 0, y0 + 1, PX, 1);
      for (let x = off; x < PX + 8; x += 8) { R(g, dark, x, y0 + 1, 1, 6); R(g, lite, x + 1, y0 + 1, 1, 3); }
      R(g, dark, 0, y0 + 7, PX, 1);
    }
    R(g, dark, 0, 30, PX, 2);
  };
  HI.R = roofHi('#d2553f', '#8f3326', '#f08a6c');
  HI.U = roofHi('#4a78d6', '#2a4690', '#80a6f4');
  HI.H = roofHi('#4aa860', '#2a7040', '#80d092');
  HI.M = roofHi('#8a5ac8', '#563590', '#b690ea');
  HI.N = roofHi('#8d8d9a', '#5a5a68', '#b8b8c6');
  const wallHi = g => {
    R(g, '#efe2c0', 0, 0, PX, PX);
    for (let r = 0; r < 4; r++) {
      const y0 = r * 8, seams = r % 2 ? [7, 23] : [15, 31];
      R(g, '#f7edd0', 0, y0, PX, 1); R(g, '#dccb9a', 0, y0 + 7, PX, 1);
      for (const x of seams) { R(g, '#dccb9a', x, y0, 1, 7); R(g, '#f7edd0', x + 1 < PX ? x + 1 : 0, y0 + 1, 1, 6); }
      for (let k = 0; k < 2; k++) R(g, '#e6d8b0', Math.floor(hn(r, k, 71) * 26), y0 + 3 + k, 3, 1);
    }
    R(g, '#cdb98a', 0, 28, PX, 4); R(g, '#b8a276', 0, 28, PX, 1); R(g, '#d8c698', 0, 29, PX, 1);
  };
  HI.Q = wallHi;
  HI.W = g => {
    wallHi(g);
    R(g, '#a8895a', 4, 24, 24, 3); R(g, '#c8a874', 4, 24, 24, 1); R(g, '#8a6a3a', 5, 27, 22, 1);
    R(g, '#4a3018', 5, 3, 22, 21); R(g, '#8a5a30', 6, 4, 20, 19); R(g, '#6b4a2a', 7, 5, 18, 17);
    for (let i = 0; i < 16; i++) R(g, i < 8 ? '#9fd6ff' : (i < 12 ? '#80c4f8' : '#62b0ee'), 8, 6 + i, 16, 1);
    R(g, '#6b4a2a', 15, 5, 2, 17); R(g, '#6b4a2a', 8, 13, 16, 2); R(g, '#8a5a30', 15, 5, 1, 17); R(g, '#8a5a30', 8, 13, 16, 1);
    for (let i = 0; i < 5; i++) R(g, '#ffffff', 9 + i, 11 - i, 2, 1);
    R(g, '#e8f6ff', 18, 8, 2, 1); R(g, '#e8f6ff', 19, 9, 2, 1);
  };
  HI.D = g => {
    wallHi(g);
    R(g, '#3a2410', 5, 2, 22, 30); R(g, '#4a3018', 6, 3, 20, 29);
    R(g, '#8a5a30', 7, 4, 18, 28); R(g, '#a87a44', 7, 4, 18, 1);
    for (const x of [12, 17, 22]) { R(g, '#6b4a2a', x, 5, 1, 27); R(g, '#9a6c3c', x + 1, 5, 1, 26); }
    R(g, '#6b4a2a', 7, 12, 18, 2); R(g, '#a87a44', 7, 14, 18, 1); R(g, '#6b4a2a', 7, 24, 18, 2); R(g, '#a87a44', 7, 26, 18, 1);
    R(g, '#8a5a30', 9, 6, 6, 5); R(g, '#7ac2ff', 10, 7, 4, 3); R(g, '#bfe6ff', 10, 7, 2, 1);
    R(g, '#a07018', 20, 17, 3, 4); R(g, '#ffd75a', 20, 17, 2, 3); R(g, '#fff4b0', 20, 17, 1, 1);
    R(g, '#2a1a0a', 7, 31, 18, 1);
  };
  HI['#'] = g => {
    R(g, '#5a4e46', 0, 0, PX, PX);
    const rows = [[0, 10, [0, 12, 22]], [10, 11, [0, 6, 19]], [21, 11, [0, 14, 25]]];
    rows.forEach(([y0, h, xs], ri) => xs.forEach((x0, i) => {
      const x1 = i + 1 < xs.length ? xs[i + 1] : PX, w = x1 - x0 - 1, sx = x0 + 1, sy = y0 + 1, sh = h - 1;
      R(g, '#8f8174', sx, sy, w, sh); R(g, '#a89a8c', sx, sy, w, 1); R(g, '#a89a8c', sx, sy, 1, sh - 1);
      R(g, '#6e6258', sx + 1, sy + sh - 1, w - 1, 1); R(g, '#6e6258', sx + w - 1, sy + 1, 1, sh - 1);
      R(g, '#9c8d80', sx + 2 + ((i + ri) % 3), sy + 3, 3, 1);
    }));
    R(g, '#b8aa9c', 0, 0, PX, 1);
  };
  HI['%'] = (g, v) => {
    R(g, '#2b2440', 0, 0, PX, PX);
    const tones = ['#352c4e', '#241c38', '#3a3158', '#2f2745'];
    for (let k = 0; k < 6; k++) {
      const cx = hn(k, 0, v + 90) * 32, cy = hn(k, 1, v + 90) * 32, n = 5, pts = [];
      for (let j = 0; j < n; j++) { const a = (j / n + hn(k, j, v + 91) * 0.15) * Math.PI * 2, r = 6 + hn(k, j + 5, v + 92) * 6; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      poly(g, tones[k % 4], pts);
    }
    for (let k = 0; k < 2; k++) {
      let x = Math.floor(hn(k, 3, v + 93) * 28) + 2, y = Math.floor(hn(k, 4, v + 93) * 10);
      for (let j = 0; j < 12; j++) { R(g, '#18122a', x, y, 1, 1); y++; x += hn(k, j, v + 94) < 0.5 ? 0 : (hn(k, j + 9, v + 94) < 0.5 ? 1 : -1); }
    }
    for (let i = 0; i < 8; i++) R(g, '#4a3f6c', Math.floor(hn(i, 5, v + 95) * 30), Math.floor(hn(i, 6, v + 95) * 30), 2, 1);
    R(g, '#4a3f6c', 0, 0, PX, 1);
  };
  HI.C = (g, v, f) => {
    ground32(g, 'cave', 2);
    ell(g, 'rgba(0,0,0,.25)', 16, 28.5, 12, 2.5);
    const ink = '#2b2440';
    outlinePoly(g, [[3, 28], [2, 19], [6, 13], [10, 19], [10, 28]], '#b98cff', ink);
    poly(g, '#9a6ae6', [[6, 14], [10, 19], [10, 28], [6, 28]]); R(g, '#e0c8ff', 4, 17, 1, 7);
    outlinePoly(g, [[22, 28], [21, 20], [25, 15], [29, 20], [29, 28]], '#7fe0c0', ink);
    poly(g, '#52c0a0', [[25, 16], [29, 20], [29, 28], [25, 28]]); R(g, '#c8fff0', 23, 20, 1, 6);
    outlinePoly(g, [[11, 29], [11, 10], [16, 2], [21, 10], [21, 29]], '#58b4ff', ink);
    poly(g, '#3a90e0', [[16, 3], [21, 10], [21, 29], [16, 29]]); R(g, '#bfe6ff', 13, 9, 1, 14); R(g, '#e8f6ff', 13, 9, 1, 3);
    if (f) { R(g, '#ffffff', 14, 6, 1, 1); R(g, '#ffffff', 27, 21, 1, 1); R(g, '#ffffff', 5, 15, 1, 1); } else { R(g, '#ffffff', 5, 19, 1, 1); R(g, '#ffffff', 14, 14, 1, 1); R(g, '#ffffff', 24, 23, 1, 1); }
  };

  // 透明部分に接する 1 ドットだけ薄く縁取る（外へはみ出す飾りの輪郭）
  const edge = c => {
    const g = c.getContext('2d'), im = g.getImageData(0, 0, PX, PX), d = im.data, hit = [];
    const al = (x, y) => d[(y * PX + x) * 4 + 3];
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      if (al(x, y) >= 40) continue;
      if ((x > 0 && al(x - 1, y) >= 200) || (x < PX - 1 && al(x + 1, y) >= 200) || (y > 0 && al(x, y - 1) >= 200) || (y < PX - 1 && al(x, y + 1) >= 200)) hit.push((y * PX + x) * 4);
    }
    for (const k of hit) { d[k] = 42; d[k + 1] = 31; d[k + 2] = 61; d[k + 3] = 120; }
    g.putImageData(im, 0, 0);
  };
  // 16×16 の絵を角をなめらかに保ったまま 2 倍にする (Scale2x/EPX)
  const epx = src => {
    const d = src.getContext('2d').getImageData(0, 0, TS, TS).data;
    const out = cv(PX), og = out.getContext('2d'), im = og.createImageData(PX, PX), o = im.data;
    const at = (x, y) => (Math.max(0, Math.min(TS - 1, y)) * TS + Math.max(0, Math.min(TS - 1, x))) * 4;
    const eq = (i, j) => d[i] === d[j] && d[i + 1] === d[j + 1] && d[i + 2] === d[j + 2] && d[i + 3] === d[j + 3];
    const put = (x, y, i) => { const k = (y * PX + x) * 4; o[k] = d[i]; o[k + 1] = d[i + 1]; o[k + 2] = d[i + 2]; o[k + 3] = d[i + 3]; };
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const p = at(x, y), a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), e = at(x, y + 1);
      let p1 = p, p2 = p, p3 = p, p4 = p;
      if (eq(c, a) && !eq(c, e) && !eq(a, b)) p1 = a;
      if (eq(a, b) && !eq(a, c) && !eq(b, e)) p2 = b;
      if (eq(e, c) && !eq(e, b) && !eq(c, a)) p3 = c;
      if (eq(b, e) && !eq(b, a) && !eq(e, c)) p4 = e;
      put(x * 2, y * 2, p1); put(x * 2 + 1, y * 2, p2); put(x * 2, y * 2 + 1, p3); put(x * 2 + 1, y * 2 + 1, p4);
    }
    og.putImageData(im, 0, 0);
    return out;
  };
  const buildTile = (ch, t, v, f) => {
    const c = cv(PX), g = ctx(c);
    if (HI[ch]) { HI[ch](g, v, f); return c; }
    const o = cv(TS), og = ctx(o);
    og.bg = null;
    t[1](og, v, f);
    if (og.bg) ground32(g, og.bg[0], og.bg[1]);
    const up = epx(o); edge(up);
    g.drawImage(up, 0, 0);
    return c;
  };

  let cache = null;
  SM.tileImg = (ch, x, y, frame) => {
    const t = T[ch] || T['.'];
    if (!T[ch]) ch = '.';
    const v = t[2] ? Math.floor(SM.hash(x, y, 5) * 4) : 0;
    const f = frame ? 1 : 0, key = ch + v + f;
    cache = cache || {};
    return cache[key] || (cache[key] = buildTile(ch, t, v, f));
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
  // 体の輪郭: 透明に接する 1 ドットを、隣の色を暗くした色で縁取る
  const outlineActor = c => {
    const g = c.getContext('2d'), im = g.getImageData(0, 0, PX, PX), d = im.data, hit = [];
    const al = (x, y) => d[(y * PX + x) * 4 + 3];
    const nb = [[0, -1], [-1, 0], [1, 0], [0, 1]];
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      if (al(x, y) >= 200) continue;
      for (const [dx, dy] of nb) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= PX || ny >= PX || al(nx, ny) < 200) continue;
        const k = (ny * PX + nx) * 4;
        hit.push([(y * PX + x) * 4, d[k], d[k + 1], d[k + 2]]);
        break;
      }
    }
    for (const [k, r, gg, b] of hit) { d[k] = Math.round(r * 0.4); d[k + 1] = Math.round(gg * 0.4); d[k + 2] = Math.round(b * 0.42); d[k + 3] = 255; }
    g.putImageData(im, 0, 0);
  };
  const pcache = {};
  const personImg = (look, dir, frame) => {
    const key = JSON.stringify(look) + dir + frame;
    let c = pcache[key];
    if (c) return c;
    c = cv(PX);
    const g = ctx(c);
    const side = dir === 'left' || dir === 'right', up = dir === 'up';
    const hair = look.hair, skin = look.skin, skinD = shade(skin, -0.12), ink = '#2a1f3d';
    const hairD = shade(hair, -0.22), hairL = shade(hair, 0.3);
    const r = (col, x, y, w, h) => R(g, col, x, y, w, h);
    const l1 = frame === 1 ? 2 : 0, l2 = frame === 2 ? 2 : 0;
    const pc = look.pants || '#3a3a50', shoe = '#3a2a3d', shoeL = '#6a5470';
    const sl = look.coat || look.shirt;
    ell(g, 'rgba(0,0,0,.22)', 16, 29, 8.5, 2.2);
    // 長い髪は体の後ろ
    if (look.long) { if (side) r(hair, 8, 9, 8, 14); else if (!up) r(hair, 8, 9, 16, 13); }
    // 足
    if (!side) {
      if (!look.coat && !look.skirt) {
        r(pc, 11, 23, 4, 5 - l1); r(pc, 17, 23, 4, 5 - l2);
        r(shade(pc, -0.2), 14, 24, 1, 4 - l1); r(shade(pc, -0.2), 17, 24, 1, 4 - l2);
      } else if (look.skirt) { r(skin, 12, 26, 3, 2 - l1); r(skin, 18, 26, 3, 2 - l2); }
      r(shoe, 10, 28 - l1, 5, 2); r(shoeL, 11, 28 - l1, 3, 1);
      r(shoe, 17, 28 - l2, 5, 2); r(shoeL, 18, 28 - l2, 3, 1);
    } else {
      const st = frame === 0 ? 0 : (frame === 1 ? 2 : -2), ax = 12 - st, bx = 15 + st;
      if (!look.coat && !look.skirt) { r(shade(pc, -0.18), ax, 23, 4, 5); r(pc, bx, 23, 4, 5); }
      else if (look.skirt) { r(skinD, ax + 1, 26, 3, 2); r(skin, bx + 1, 26, 3, 2); }
      r(shade(shoe, -0.1), ax, 28, 6, 2); r(shoe, bx, 28, 6, 2); r(shoeL, bx + 1, 28, 4, 1);
    }
    // からだ
    const tx = side ? 12 : 10, tw = side ? 8 : 12;
    if (look.coat) {
      const cx = side ? 11 : 9, cw = side ? 10 : 14;
      r(look.coat, cx, 16, cw, 11); r(shade(look.coat, -0.14), cx + cw - 4, 16, 4, 11); r(shade(look.coat, 0.14), cx, 16, 2, 10);
      r(shade(look.coat, -0.25), cx, 26, cw, 1);
      if (!side && !up) { r(look.shirt, 15, 16, 2, 9); r(shade(look.coat, -0.28), 15, 17, 1, 9); r(shade(look.coat, -0.35), 17, 20, 1, 1); r(shade(look.coat, -0.35), 17, 23, 1, 1); }
    } else {
      r(look.shirt, tx, 16, tw, look.skirt ? 7 : 8); r(shade(look.shirt, -0.14), tx + tw - 3, 16, 3, look.skirt ? 7 : 8); r(shade(look.shirt, 0.2), tx, 16, 2, 6);
      if (!look.skirt) r(shade(pc, -0.2), tx, 23, tw, 1);
    }
    if (look.skirt) {
      poly(g, look.skirt, side ? [[11, 22], [21, 22], [23, 28], [9, 28]] : [[10, 22], [22, 22], [25, 28], [7, 28]]);
      r(shade(look.skirt, -0.25), side ? 9 : 7, 27, side ? 14 : 18, 1);
      for (const x of (side ? [13, 17] : [12, 16, 20])) r(shade(look.skirt, -0.16), x, 23, 1, 4);
      r(shade(look.skirt, 0.18), side ? 11 : 10, 22, 3, 1);
    }
    if (!side && !up) { r(skin, 14, 16, 4, 1); r(skin, 15, 17, 2, 1); }
    // うで
    if (side) {
      const sx = frame === 1 ? -1 : (frame === 2 ? 1 : 0);
      r(sl, 15 + sx, 16, 3, 6); r(shade(sl, -0.16), 17 + sx, 16, 1, 6); r(skin, 15 + sx, 22, 3, 2); r(skinD, 17 + sx, 23, 1, 1);
    } else {
      const a1 = frame === 2 ? 1 : 0, a2 = frame === 1 ? 1 : 0;
      r(sl, 7, 16, 3, 6 - a1); r(shade(sl, -0.16), 7, 16, 1, 6 - a1); r(skin, 7, 22 - a1, 3, 2); r(skinD, 7, 23 - a1, 3, 1);
      r(sl, 22, 16, 3, 6 - a2); r(shade(sl, -0.16), 24, 16, 1, 6 - a2); r(skin, 22, 22 - a2, 3, 2); r(skinD, 22, 23 - a2, 3, 1);
    }
    // 頭
    const head = (x0, w) => { r(skin, x0 + 1, 7, w - 2, 1); r(skin, x0, 8, w, 8); r(skin, x0 + 1, 16, w - 2, 1); };
    if (up) {
      r(skinD, 13, 16, 6, 2);
      r(hair, 12, 4, 8, 1); r(hair, 10, 5, 12, 1); r(hair, 9, 6, 14, 9); r(hair, 10, 15, 12, 1);
      r(hairL, 12, 6, 6, 1); r(hairL, 11, 7, 2, 1); r(hairD, 10, 13, 12, 2); r(hairD, 16, 8, 1, 4);
      if (look.long) { r(hair, 9, 15, 14, 8); r(hairD, 9, 21, 14, 2); r(hairD, 16, 16, 1, 5); }
    } else if (side) {
      head(10, 12); r(skin, 22, 12, 1, 2);
      r(hair, 11, 4, 9, 1); r(hair, 9, 5, 13, 1); r(hair, 9, 6, 14, 3);
      r(hair, 9, 9, 6, 6); r(hair, 10, 15, 4, 1); r(hairD, 15, 9, 7, 1); r(hair, 18, 10, 3, 1);
      r(hairL, 11, 5, 6, 1); r(hairL, 10, 6, 2, 1); r(hairD, 9, 13, 5, 2);
      r(skinD, 14, 11, 3, 3);
      if (look.long) { r(hair, 9, 15, 6, 6); r(hairD, 9, 19, 6, 2); }
      r(ink, 18, 11, 2, 3); r('#ffffff', 18, 11, 1, 1);
      if (look.long) r(ink, 20, 11, 1, 1);
      r('rgba(255,110,110,.35)', 16, 14, 2, 1); r('#b5645a', 20, 15, 2, 1);
    } else {
      head(10, 12);
      r(hair, 12, 4, 8, 1); r(hair, 10, 5, 12, 1); r(hair, 9, 6, 14, 3); r(hairD, 9, 9, 14, 1);
      r(hair, 9, 10, 3, 1); r(hair, 14, 10, 4, 1); r(hair, 20, 10, 3, 1);
      r(hair, 9, 11, 2, 3); r(hair, 21, 11, 2, 3);
      r(hairL, 11, 6, 4, 1); r(hairL, 17, 6, 2, 1);
      if (look.long) { r(hair, 9, 14, 2, 8); r(hair, 21, 14, 2, 8); r(hairD, 9, 20, 2, 2); r(hairD, 21, 20, 2, 2); }
      r(ink, 12, 11, 2, 3); r(ink, 18, 11, 2, 3); r('#ffffff', 12, 11, 1, 1); r('#ffffff', 18, 11, 1, 1);
      if (look.long) { r(ink, 11, 12, 1, 1); r(ink, 20, 12, 1, 1); }
      r('rgba(255,110,110,.35)', 11, 14, 2, 1); r('rgba(255,110,110,.35)', 19, 14, 2, 1); r('#b5645a', 15, 15, 2, 1);
    }
    if (look.hat) {
      const h = look.hat, hd = shade(h, -0.2), hb = shade(h, -0.1);
      if (side) {
        r(h, 11, 2, 8, 1); r(h, 9, 3, 12, 1); r(h, 9, 4, 13, 3); r(shade(h, 0.25), 11, 3, 5, 1); r(hd, 9, 6, 13, 1);
        r(hb, 9, 7, 17, 2); r(shade(h, -0.3), 9, 8, 17, 1); r('rgba(0,0,0,.16)', 12, 9, 9, 1);
      } else {
        r(h, 12, 2, 8, 1); r(h, 10, 3, 12, 1); r(h, 9, 4, 14, 3); r(shade(h, 0.25), 11, 3, 5, 1); r(hd, 9, 6, 14, 1);
        if (up) r(hb, 9, 7, 14, 2);
        else { r(hb, 8, 7, 16, 2); r(shade(h, -0.3), 8, 8, 16, 1); r('rgba(0,0,0,.16)', 10, 9, 12, 1); }
      }
    }
    outlineActor(c);
    if (dir === 'left') { // 横向きの原画は右向きなので、左向きは反転する
      const f = cv(PX), fg = ctx(f);
      fg.translate(PX, 0); fg.scale(-1, 1); fg.drawImage(c, 0, 0);
      c = f;
    }
    pcache[key] = c;
    return c;
  };
  SM.personImg = personImg;
  SM.drawPerson = (g, x, y, dir, frame, look) => { g.drawImage(personImg(look, dir, frame), SM.rnd(x), SM.rnd(y) - 3, TS, TS); };

  // ふきだしの「!」と、ひろえるものの輝き（0.5 単位で描く）
  SM.drawBang = (g, x, y) => {
    const ink = '#2a1f3d';
    R(g, ink, x + 3.5, y - 14.5, 9, 12); R(g, ink, x + 3, y - 14, 10, 11);
    R(g, ink, x + 7, y - 2.5, 2, 1); R(g, ink, x + 7.5, y - 1.5, 1, 0.5);
    R(g, '#ffffff', x + 4, y - 13.5, 8, 10); R(g, '#ffffff', x + 4.5, y - 14, 7, 11);
    R(g, '#d2553f', x + 7, y - 12, 2, 5.5); R(g, '#e8806a', x + 7, y - 12, 0.5, 5.5);
    R(g, '#d2553f', x + 7, y - 5.5, 2, 1.5);
  };
  SM.drawSpark = (g, x, y, t) => {
    const k = Math.floor(t / 250) % 2;
    R(g, '#ffe45a', x + 6, y + 6.5, 4, 3); R(g, '#ffe45a', x + 6.5, y + 6, 3, 4); R(g, '#fff9d8', x + 7, y + 7, 2, 2);
    if (k) {
      R(g, '#ffe45a', x + 7.5, y + 3, 1, 10); R(g, '#ffe45a', x + 3, y + 7.5, 10, 1);
      R(g, '#fff9d8', x + 7.5, y + 5, 1, 6); R(g, '#fff9d8', x + 5, y + 7.5, 6, 1);
      R(g, '#ffe45a', x + 4.5, y + 4.5, 1, 1); R(g, '#ffe45a', x + 10.5, y + 4.5, 1, 1); R(g, '#ffe45a', x + 4.5, y + 10.5, 1, 1); R(g, '#ffe45a', x + 10.5, y + 10.5, 1, 1);
    }
  };
})(globalThis.SM = globalThis.SM || {});
