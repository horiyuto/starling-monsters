// マップの形・ワープ先・到達可能性を調べて、図を出力する補助スクリプト。
// 使い方: node tests/mapcheck.mjs [map-id]
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadMaps() {
  const ctx = { console, performance: { now: () => 0 } };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['core', 'creatures', 'content', 'rules', 'maps']) vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  // 通れないタイルは tiles.js の定義と同じ（DOM が要らないので手で再現せず、ソースから読む）
  const src = fs.readFileSync(path.join(root, 'js', 'tiles.js'), 'utf8');
  const solid = new Set(); const known = new Set();
  for (const m of src.matchAll(/^\s+'(.)': \[(\d),/gm)) { known.add(m[1]); if (m[2] === '1') solid.add(m[1]); }
  return { SM: ctx.SM, solid, known };
}

export function validate({ SM, solid, known }) {
  const errors = [];
  for (const m of Object.values(SM.MAPS)) {
    if (m.rows.some(r => r.length !== m.w)) errors.push(`${m.id}: 行の長さが不ぞろい`);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (!known.has(m.rows[y][x])) errors.push(`${m.id}: 未定義のタイル '${m.rows[y][x]}' (${x},${y})`);
    const at = (x, y) => m.rows[y] && m.rows[y][x];
    const blockedByObj = new Set(m.npcs.filter(n => n.kind !== 'prop' || true).map(n => n.x + ',' + n.y));
    for (const w of m.warps) {
      const t = SM.MAPS[w.to];
      if (!t) { errors.push(`${m.id}: ワープ先 ${w.to} がない`); continue; }
      if (solid.has(at(w.x, w.y))) errors.push(`${m.id}: ワープ(${w.x},${w.y}) が通れないタイル`);
      if (!t.rows[w.ty] || solid.has(t.rows[w.ty][w.tx])) errors.push(`${m.id}→${w.to}: 到着点(${w.tx},${w.ty}) が通れない`);
      if (t.warps.some(v => w.tx >= v.x && w.tx < v.x + v.w && w.ty >= v.y && w.ty < v.y + v.h)) errors.push(`${m.id}→${w.to}: 到着点がワープ上にある（行ったり来たりになる）`);
      if (!t.warps.some(v => v.to === m.id)) errors.push(`${w.to} から ${m.id} に戻るワープがない`);
    }
    for (const n of m.npcs) {
      if (solid.has(at(n.x, n.y)) && n.kind !== 'starter' && n.kind !== 'prop') errors.push(`${m.id}: ${n.id} が通れないタイルの上 (${n.x},${n.y})`);
    }
    // 到達可能性：どのワープ到着点からでも、ワープ・人物の前に立てる
    const starts = [];
    for (const o of Object.values(SM.MAPS)) for (const w of o.warps) if (w.to === m.id) starts.push([w.tx, w.ty]);
    if (m.id === 'house') starts.push([3, 3]);
    const seen = new Set(); const q = starts.slice();
    for (const [x, y] of q) seen.add(x + ',' + y);
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (seen.has(k) || nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
        if (solid.has(at(nx, ny)) || m.npcs.some(n => n.x === nx && n.y === ny && n.kind !== 'item' && !n.hideIf)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    for (const w of m.warps) if (!seen.has(w.x + ',' + w.y) && !(w.guard)) errors.push(`${m.id}: ワープ(${w.x},${w.y}) に行けない`);
    for (const w of m.warps) if (w.guard && ![[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => seen.has((w.x + dx) + ',' + (w.y + dy)))) errors.push(`${m.id}: 守られたワープ(${w.x},${w.y}) の前に行けない`);
    const near = n => [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => seen.has((n.x + dx) + ',' + (n.y + dy)) || (n.x + dx >= 0 && at(n.x + dx, n.y + dy) === 'c' && seen.has((n.x + 2 * dx) + ',' + (n.y + 2 * dy))));
    for (const n of m.npcs) if (!near(n) && !seen.has(n.x + ',' + n.y)) errors.push(`${m.id}: ${n.id} (${n.x},${n.y}) に話しかけられない`);
    for (const t of m.triggers) if (!seen.has(t.x + ',' + t.y)) errors.push(`${m.id}: トリガー(${t.x},${t.y}) に行けない`);
    for (const s of m.signs) if (!near(s)) errors.push(`${m.id}: 看板(${s.x},${s.y}) に話しかけられない`);
    if (m.enc) {
      let tall = 0; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if ((m.rows[y][x] === ',' || m.rows[y][x] === ':') && seen.has(x + ',' + y)) tall++;
      if (tall < 10) errors.push(`${m.id}: 野生の出る場所が少ない (${tall})`);
    }
  }
  return errors;
}

if (import.meta.url === 'file:///' + process.argv[1].replace(/\\/g, '/') || process.argv[1].endsWith('mapcheck.mjs')) {
  const L = loadMaps();
  const only = process.argv[2];
  for (const m of Object.values(L.SM.MAPS)) {
    if (only && only !== m.id) continue;
    console.log(`\n== ${m.id} ${m.name} ${m.w}x${m.h}`);
    const rows = m.rows.map(r => r.split(''));
    for (const n of m.npcs) rows[n.y][n.x] = n.kind === 'item' ? '*' : n.kind === 'trainer' ? '!' : n.kind === 'starter' ? 'o' : '@';
    for (const w of m.warps) for (let j = 0; j < w.h; j++) for (let i = 0; i < w.w; i++) if (rows[w.y + j][w.x + i] !== '@') rows[w.y + j][w.x + i] = '>';
    console.log('   ' + [...Array(m.w).keys()].map(i => i % 10).join(''));
    rows.forEach((r, y) => console.log(String(y).padStart(2) + ' ' + r.join('')));
  }
  const errs = validate(L);
  console.log(errs.length ? '\nERRORS:\n' + errs.join('\n') : '\nマップ検証: OK');
  if (errs.length) process.exitCode = 1;
}
