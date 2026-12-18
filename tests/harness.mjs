// ブラウザ試験の共通部品：結果の数え上げ、ページ側の歩行ヘルパー、操作の道具
import path from 'node:path';
import { sleep } from './cdp.mjs';

const tally = { failed: 0, n: 0 };
export const counts = () => tally;
export const ok = (cond, msg, extra) => {
  tally.n++;
  if (cond) console.log('  ok   ' + msg);
  else { tally.failed++; console.log('  FAIL ' + msg + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
};
export const step = s => console.log('\n■ ' + s);

// ページ側の補助（本物のキーイベントを window に投げて歩く）
export const HELPERS = `(() => {
  const CODE = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const DV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const fire = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms) => { const t0 = performance.now(); while (!fn()) { if (performance.now() - t0 > (ms || 5000)) return false; await nap(6); } return true; };
  // 歩行の更新と同じフレームで到着を調べ、短い fast の歩行でも押しすぎない。
  const untilFrame = (fn, ms) => new Promise(resolve => {
    const end = performance.now() + ms;
    const poll = () => {
      if (fn()) resolve(true);
      else if (performance.now() >= end) resolve(false);
      else requestAnimationFrame(poll);
    };
    requestAnimationFrame(poll);
  });
  const I = () => SM.test.info();
  window.T = {
    until, I,
    async walk(dirs) {
      let i = 0, good = true;
      const startMap = I().map;
      while (i < dirs.length && good) {
        let j = i; while (j < dirs.length && dirs[j] === dirs[i]) j++;
        const d = dirs[i], k = j - i, cur = I();
        if (cur.map !== startMap || cur.locked) { good = false; break; }
        const tx = cur.x + DV[d][0] * k, ty = cur.y + DV[d][1] * k;
        fire('keydown', CODE[d]);
        const reached = await untilFrame(() => { const q = I(); return (q.x === tx && q.y === ty) || q.map !== startMap || q.locked; }, 700 * k + 1500);
        fire('keyup', CODE[d]);
        await until(() => !I().moving, 1500);
        const q = I();
        if (!reached || q.map !== startMap || q.locked) good = false;
        i = j;
      }
      return { ok: good, info: I() };
    },
    async turn(d) { fire('keydown', CODE[d]); await nap(60); fire('keyup', CODE[d]); await nap(40); return I(); }
  };
})()`;

export function makeCtx(b, shotsDir) {
  const E = x => b.eval(x);
  const shot = async name => { if (shotsDir) await b.screenshot(path.join(shotsDir, name + '.png')); };
  const canvasText = () => E(`(() => {
    const text = SM.gfx.text, seen = [];
    SM.gfx.text = (h, s, ...args) => { seen.push(s); text(h, s, ...args); };
    try { SM.render(); } finally { SM.gfx.text = text; }
    return seen;
  })()`);
  const touch = async (id, x = 0.5, y = 0.5) => {
    const p = await E(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();
      return { x: r.x + r.width * ${x}, y: r.y + r.height * ${y}, id: 1 }; })()`);
    await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await sleep(60);
    await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const st = () => E('JSON.parse(JSON.stringify(SM.test.state()))');
  const info = () => E('SM.test.info()');
  const A = async (times = 1) => { for (let i = 0; i < times; i++) { await b.tap('KeyZ', 30); await sleep(45); } };
  const waitFor = async (expr, ms = 8000, what = expr) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await E(expr)) return true; await sleep(30); }
    ok(false, '待ち時間切れ: ' + what, await info().catch(() => null)); throw new Error('timeout: ' + what);
  };
  // 操作できる状態になるまで A を押して会話を進める
  const mashToControl = async (max = 160) => {
    for (let i = 0; i < max; i++) {
      if (await E('SM.test.info().control && !SM.battle.B')) return true;
      await b.tap('KeyZ', 30); await sleep(50);
    }
    ok(false, '会話が終わらない', await info()); throw new Error('mash timeout');
  };
  const walkTo = async (x, y, opt) => {
    const p = await E(`SM.test.path(${x}, ${y}, ${JSON.stringify(opt || {})})`);
    if (!p) { ok(false, `道が見つからない (${x},${y})`, await info()); throw new Error('no path'); }
    if (!p.length) return { ok: true, info: await info() };
    return E(`T.walk(${JSON.stringify(p)})`);
  };
  const faceTalk = async dir => { await E(`T.turn('${dir}')`); await b.tap('KeyZ', 30); await sleep(60); };
  // 戦いを最後まで進める（たたかう → 先頭のわざ）。勝負が つくか、max 回で あきらめる。onTick は 毎回よばれる
  const playBattle = async (max = 400, onTick) => {
    for (let g = 0; g < max; g++) {
      if (!(await E('!!SM.battle.B'))) return true;
      if (onTick) await onTick();
      if (await E('!!(SM.battle.B && SM.battle.B.waiting)')) { await A(); await sleep(150); await A(); await sleep(100); } else { await A(); await sleep(50); }
    }
    return false;
  };
  // ランタン（どうぐの先頭）を なげて つかまえる。野生のHPは先に 1 にしておく。なげた数を返す
  const throwLanterns = async (max = 14, onTick) => {
    await waitFor('SM.battle.B && SM.battle.B.waiting', 15000, 'コマンド入力待ち');
    await E('SM.battle.B.foe.hp = 1');
    let throws = 0;
    for (let g = 0; g < 600; g++) {
      await sleep(40);
      if (!(await E('!!SM.battle.B'))) return throws;
      if (await E('!!(SM.battle.B && SM.battle.B.waiting)')) {
        if (onTick) await onTick();
        if (throws >= max) { ok(false, max + 'かい なげても つかまらない'); return throws; }
        throws++;
        if (!(await E('!!(SM.battle.B && SM.battle.B.lastCmd === 1)'))) { await b.tap('ArrowRight', 30); await sleep(60); } // どうぐ（前回えらんだ位置から始まる）
        await A(); await sleep(150);                     // 開く
        await A(); await sleep(120);                     // ランタン
      } else { await A(); await sleep(60); }
    }
    ok(false, '戦いが 終わらない', await info());
    return throws;
  };
  return { E, shot, canvasText, touch, st, info, A, waitFor, mashToControl, walkTo, faceTalk, playBattle, throwLanterns };
}
