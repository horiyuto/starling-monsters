// 戦闘バランスの簡易シミュレーション（rules/content を vm で読み込む）
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function loadRules() {
  const ctx = vm.createContext({ console, Math, JSON, performance: { now: () => 0 } });
  ctx.globalThis = ctx;
  for (const f of ['core', 'creatures', 'content', 'rules']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  }
  return ctx.SM;
}

// 簡易AI：期待ダメージが最大のわざを選ぶ
export function bestMove(SM, a, d) {
  let best = null, bv = -1;
  for (const v of a.mv) {
    if (v.pp <= 0) continue;
    const mv = SM.MOVES[v.id];
    if (!mv.p) continue;
    const e = SM.calcDamage(a, { atk: 0, def: 0 }, mv, d, { atk: 0, def: 0 }, { crit: false, roll: 0.92 }).dmg * mv.a / 100;
    if (e > bv) { bv = e; best = v; }
  }
  return best || SM.byId && { id: 'akugaki', pp: 1 };
}

// 1対1の戦い。items は回復回数。勝てば true
export function duel(SM, team, foes, healItems) {
  const side = { atk: 0, def: 0 };
  let ti = 0, fi = 0, turns = 0, items = healItems;
  const exp = (a, d) => { const v = bestMove(SM, a, d); return SM.calcDamage(a, side, SM.MOVES[v.id], d, side, { crit: false, roll: 0.92 }).dmg; };
  // 場に出ている相手に対して、いちばん有利な生き残りを選ぶ
  const choose = f => {
    let bi = -1, bv = -1;
    team.forEach((m, i) => { if (m.hp > 0) { const v = exp(m, f) / Math.max(1, exp(f, m)) * (m.hp / SM.maxHp(m) + 0.3); if (v > bv) { bv = v; bi = i; } } });
    return bi;
  };
  let lastFoe = -1;
  while (fi < foes.length && turns < 600) {
    if (fi !== lastFoe || team[ti].hp <= 0) { lastFoe = fi; ti = choose(foes[fi]); if (ti < 0) break; }
    const p = team[ti], f = foes[fi]; turns++;
    if (f.hp <= 0) { fi++; continue; }
    if (p.hp < SM.maxHp(p) * 0.3 && items > 0) { items--; p.hp = Math.min(SM.maxHp(p), p.hp + 80); }
    else {
      const v = bestMove(SM, p, f), mv = SM.MOVES[v.id]; v.pp--;
      if (SM.rng.chance(mv.a / 100)) f.hp = Math.max(0, f.hp - SM.calcDamage(p, side, mv, f, side).dmg);
    }
    if (f.hp > 0) {
      const v = bestMove(SM, f, p), mv = SM.MOVES[v.id]; v.pp--;
      if (SM.rng.chance(mv.a / 100)) p.hp = Math.max(0, p.hp - SM.calcDamage(f, side, mv, p, side).dmg);
    }
  }
  return fi >= foes.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const SM = loadRules();
  const mk = (sp, lv) => SM.newMon(sp, lv);
  const cases = {
    '灯(リュウセイ L14)': () => [mk(5, 14), mk(2, 11)],
    '風(ワタグモ L14)': () => [mk(8, 14), mk(2, 11)],
    '雫(オオシズク L14)': () => [mk(33, 14), mk(2, 11)],
    '雫(L14)のみ': () => [mk(33, 14)],
    '灯(L12)': () => [mk(5, 12)]
  };
  for (const [name, fn] of Object.entries(cases)) {
    let win = 0; const N = 400;
    for (let i = 0; i < N; i++) {
      SM.rng.seed(i + 1);
      const keeper = SM.TRAINERS ? SM.TRAINERS.keeper.team.map(([s, l]) => mk(s, l)) : [mk(12, 10), mk(27, 11), mk(13, 13)];
      if (duel(SM, fn(), keeper, 3)) win++;
    }
    console.log(name, 'keeper勝率', (win / N * 100).toFixed(0) + '%');
  }
}
