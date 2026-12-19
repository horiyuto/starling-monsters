// ルールと内容の単体試験（ブラウザ不要）：node tests/rules.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadRules } from './balance.mjs';
import { loadMaps, validate } from './mapcheck.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SM = loadRules();
let n = 0, failed = 0;
const test = (name, fn) => {
  n++;
  try { fn(); console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + String(e.message).split('\n').join('\n       ')); }
};

console.log('ルールの単体試験');
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('タイプ相性：輪の次の2つに×1.5、前の2つに×0.67、ほかは等倍、星は常に等倍', () => {
  for (let t = 0; t < 6; t++) {
    assert.ok(near(SM.typeMul(t, (t + 1) % 6), 1.5));
    assert.ok(near(SM.typeMul(t, (t + 2) % 6), 1.5));
    assert.ok(near(SM.typeMul(t, (t + 3) % 6), 1));
    assert.ok(near(SM.typeMul(t, t), 1));
    assert.ok(near(SM.typeMul(t, (t + 4) % 6), 2 / 3));
    assert.ok(near(SM.typeMul(t, (t + 5) % 6), 2 / 3));
    assert.equal(SM.typeMul(t, 6), 1);
    assert.equal(SM.typeMul(6, t), 1);
  }
});

test('ダメージ：最低1、威力・レベル・相性・同タイプで増える', () => {
  const a = SM.newMon(4, 20), d = SM.newMon(7, 20), side = { atk: 0, def: 0 };
  const o = { crit: false, roll: 0.92 };
  const atkType = SM.typeOf(a);
  const weak = { n: 'x', t: atkType, p: 30, a: 100, pp: 10 }, strong = { ...weak, p: 90 };
  const dmg = (mv, att = a, def = d) => SM.calcDamage(att, side, mv, def, side, o).dmg;
  assert.ok(dmg(strong) > dmg(weak));
  assert.ok(dmg({ ...weak, p: 1 }) >= 1);
  const lowLv = SM.newMon(4, 5);
  assert.ok(dmg(weak, a) > dmg(weak, lowLv));
  const other = (atkType + 3) % 6;
  assert.ok(dmg(weak) > dmg({ ...weak, t: other }) * 1.15, '同タイプ補正');
  const foeType = SM.typeOf(d);
  const ring = t => SM.calcDamage(a, side, { ...weak, t }, d, side, { crit: false, roll: 1 });
  const good = [0, 1, 2, 3, 4, 5].find(t => SM.typeMul(t, foeType) > 1), bad = [0, 1, 2, 3, 4, 5].find(t => SM.typeMul(t, foeType) < 1);
  assert.ok(ring(good).eff > 1 && ring(bad).eff < 1);
  assert.equal(SM.calcDamage(a, side, weak, d, side, { crit: true, roll: 1 }).crit, true);
});

test('つかまえやすさ：0.02〜0.98、HPが減るほど・ねむりで上がる', () => {
  for (const c of SM.CREATURES) {
    const m = SM.newMon(c.id, 10), mx = SM.maxHp(m);
    for (const power of [0.5, 1, 1.7, 3]) {
      for (const hp of [1, Math.ceil(mx / 2), mx]) {
        m.hp = hp; m.st = null;
        const p = SM.catchChance(m, power);
        assert.ok(p >= 0.02 && p <= 0.98, `${c.name} p=${p}`);
      }
    }
    m.hp = mx; const full = SM.catchChance(m, 1);
    m.hp = 1; const low = SM.catchChance(m, 1);
    assert.ok(low >= full);
    m.st = 'sleep'; assert.ok(SM.catchChance(m, 1) >= low);
  }
});

test('けいけん：必要量は増え続け、まとめて上がり、最大レベルで止まる', () => {
  for (let L = 1; L < SM.MAXLV; L++) assert.ok(SM.toNext(L + 1) > SM.toNext(L));
  const m = SM.newMon(4, 5);
  const up = SM.gainExp(m, 100000);
  assert.equal(m.lv, SM.MAXLV);
  assert.equal(m.exp, 0);
  assert.equal(up.length, SM.MAXLV - 5);
  assert.ok(up.every((u, i) => u.lv === 6 + i));
  assert.equal(SM.gainExp(m, 999).length, 0);
  const f = SM.newMon(4, 10);
  const need = SM.toNext(10);
  assert.equal(SM.gainExp(f, need - 1).length, 0);
  assert.equal(SM.gainExp(f, 1).length, 1);
  assert.ok(SM.expYield(SM.newMon(4, 10), true) > SM.expYield(SM.newMon(4, 10), false));
});

test('わざ：どのタイプも Lv1 から わざを持ち、習得リストの わざは すべて実在する', () => {
  for (const c of SM.CREATURES) {
    const m = SM.newMon(c.id, 1);
    assert.ok(m.mv.length >= 1, c.name + ' が わざを持たない');
    assert.ok(m.mv.some(v => SM.MOVES[v.id].p > 0), c.name + ' に こうげきわざが ない');
    const big = SM.newMon(c.id, SM.MAXLV);
    assert.ok(big.mv.length <= 4);
  }
  SM.LEARN.forEach((list, t) => {
    for (const [lv, id] of list) assert.ok(SM.MOVES[id] && lv >= 1, `LEARN[${t}] の ${id}`);
  });
});

test('進化：しんかレベルで だけ 起き、HPの割合を保ち、輪に ならない', () => {
  for (const c of SM.CREATURES) {
    const d = SM.SPDATA[c.id];
    if (!c.next) { assert.equal(d.evoLv, 0, c.name); continue; }
    assert.ok(d.evoLv > 1, c.name + ' の しんかレベル');
    const lo = SM.newMon(c.id, d.evoLv - 1), hi = SM.newMon(c.id, d.evoLv);
    assert.equal(SM.evolveTarget(lo), 0);
    assert.equal(SM.evolveTarget(hi), c.next);
    let id = c.id, steps = 0;
    while (SM.byId(id).next && steps < 5) { id = SM.byId(id).next; steps++; }
    assert.ok(steps < 5, c.name + ' の しんかが おわらない');
  }
  const m = SM.newMon(4, 30); m.hp = Math.floor(SM.maxHp(m) / 2);
  const f = m.hp / SM.maxHp(m);
  SM.evolve(m);
  assert.notEqual(m.sp, 4);
  assert.ok(Math.abs(m.hp / SM.maxHp(m) - f) < 0.05);
});

test('ほしのしおり：捕まえた種類と 各試練の結果を 既存のきろくから 復元する', () => {
  const state = {
    caught: { 4: true, 7: true, 32: false, 999: true },
    seen: { 3: true, 32: true }, flags: { starter: true, shard: true, badge: true }
  };
  const earned = () => Array.from(SM.milestones(state).filter(e => e.done), e => e.title);
  assert.deepEqual(earned(), ['はじまりの灯', 'ほしくずの探し手', '町をてらす灯']);
  assert.equal(SM.milestones(state)[1].progress, '2 / 3');
  state.caught[32] = true;
  assert.deepEqual(earned(), ['はじまりの灯', 'なかまの輪', 'ほしくずの探し手', '町をてらす灯']);
  for (const id of [1, 2, 3, 5]) state.caught[id] = true;
  state.flags.rematch = true;
  assert.equal(SM.milestones(state)[4].progress, '7 / 8');
  assert.ok(!earned().includes('星の書き手') && !earned().includes('ほこらの友'));
  state.caught[40] = true; state.flags.legend = true;
  assert.equal(earned().length, 7);
});

test('野生の出現表：実在する いきもの・レベルの範囲が正しい', () => {
  for (const [key, t] of Object.entries(SM.ENC)) {
    assert.ok(t.rate > 0 && t.rate < 1, key);
    for (const [sp, lo, hi, w] of t.list) { assert.ok(SM.byId(sp), key + ':' + sp); assert.ok(lo <= hi && w > 0); }
  }
  SM.rng.seed(7);
  for (const key of Object.keys(SM.ENC)) for (let i = 0; i < 50; i++) { const m = SM.pickWild(key); assert.ok(m.hp === SM.maxHp(m) && m.mv.length); }
});

test('せかい：マップの つながりと 到達可能性', () => {
  const errs = validate(loadMaps());
  assert.deepEqual(errs, []);
});

// ---------- オリジナル内容の確認 ----------
// 他社の商標・固有名詞が ゲーム・文書に まぎれていないか、リポジトリ全体を調べる（元の素材 reference/ は対象外）
const BANNED = [
  'ポケモン', 'ポケットモンスター', 'モンスターボール', 'ジムリーダー', 'ポケモンセンター', 'ピカチュウ', 'ポケギア', 'ポケモン図鑑',
  'pokemon', 'pokémon', 'pokeball', 'pikachu', 'nintendo', '任天堂', 'game freak', 'ゲームフリーク', 'pm_crystal', 'gameboy', 'game boy'
];
const SKIP_DIR = new Set(['.git', 'node_modules', 'reference']);
const TEXT = /\.(js|mjs|html|css|md|json|yml|yaml|txt)$/i;
const ROM = /\.(gb|gbc|gba|sav|rom|nes|sfc|smc|nds|7z|zip)$/i;
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (SKIP_DIR.has(e.name) ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
const files = walk(root);

test('他社の商標・固有名詞が ふくまれていない', () => {
  const self = path.resolve(fileURLToPath(import.meta.url));
  const hits = [];
  for (const f of files) {
    if (!TEXT.test(f) || path.resolve(f) === self) continue;
    const s = fs.readFileSync(f, 'utf8').toLowerCase();
    for (const w of BANNED) if (s.includes(w.toLowerCase())) hits.push(path.relative(root, f) + ': ' + w);
  }
  assert.deepEqual(hits, []);
});

test('ゲームソフトの ROM・セーブ・圧縮ファイルが ふくまれていない', () => {
  assert.deepEqual(files.filter(f => ROM.test(f)).map(f => path.relative(root, f)), []);
});

test('外部への通信・CDN を使っていない（相対パスのみ）', () => {
  const hits = [];
  for (const f of files) {
    if (!/\.(js|html|css)$/i.test(f) || path.relative(root, f).startsWith('tests')) continue;
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/(?:src|href)\s*=\s*["'](https?:)?\/\/[^"']+|url\(\s*["']?(https?:)?\/\/|\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\b|@import\s+url|importScripts/g)) {
      // 同一オリジンに限定した同梱曲の読み込みだけ許可する。
      if (f === path.join(root, 'js', 'audio.js') && s.startsWith("fetch('music/' + key + '.mp3', { mode: 'same-origin', redirect: 'error' })", m.index)) continue;
      hits.push(path.relative(root, f) + ': ' + m[0].slice(0, 40));
    }
  }
  assert.deepEqual(hits, []);
});

console.log(`\n${failed ? '失敗あり' : 'すべて成功'}（${n - failed}/${n}）`);
process.exit(failed ? 1 : 0);
