// ブラウザ通し試験：起動 → 会話 → 御三家えらび → 草むら遭遇 → 捕獲 → レベルアップ → 記録 → 再読み込み → つづきから
// 実行: node tests/e2e.mjs   （Chrome が必要。見つからなければスキップ）
import { serve } from './serve.mjs';
import { launch, hasChrome, sleep } from './cdp.mjs';
import { ok, step, counts, HELPERS, makeCtx } from './harness.mjs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

if (!hasChrome()) { console.log('e2e: Chrome が見つからないのでスキップします（CHROME_PATH で指定できます）'); process.exit(0); }

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS || '';
const tally = counts();

async function run() {
  const { server, port } = await serve();
  const b = await launch({ width: 420, height: 860 });
  const { E, shot, canvasText, touch, st, info, A, waitFor, mashToControl, walkTo, faceTalk } = makeCtx(b, SHOTS);

  try {
    await b.mobile(390, 780);

    // ---------- 起動（タイトル） ----------
    step('起動とタイトル');
    await b.goto(`http://127.0.0.1:${port}/index.html`);
    await waitFor('!!(globalThis.SM && SM.test && SM.scene)', 8000, 'ゲーム起動');
    await E('localStorage.clear()');
    await E(HELPERS);
    await E('SM.test.config({ fast: true, walk: 1, speed: 2 })');
    await sleep(300);
    ok(await E('document.getElementById("controls").getBoundingClientRect().height > 40'), 'スマホ表示で十字キー・ボタンが見える');
    ok(await E('document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1'), 'ページがスクロールしない');
    await shot('title');

    // 画面上の A ボタン（タッチ）で「はじめから」
    ok(await E('!SM.audio.ready'), '操作するまで音を出さない');
    await touch('btn-a');
    const hasMusic = name => E(`(async () => {
      const a = SM.audio;
      if (!await T.until(() => a.cur?.name === '${name}' && a.cur.source?.loop, 4000)) return false;
      const s = a.cur.source, meter = a.ctx.createAnalyser(), samples = new Float32Array(meter.fftSize);
      a.bgmBus.connect(meter);
      try {
        return s.buffer.numberOfChannels === 2 && s.loopStart > 0 && s.loopEnd < s.buffer.duration &&
          await T.until(() => {
            meter.getFloatTimeDomainData(samples);
            return samples.some(v => Math.abs(v) > 0.01);
          }, 1500);
      } finally { a.bgmBus.disconnect(meter); }
    })()`);
    ok(await hasMusic('title'), '最初のタップでステレオのタイトル曲が流れる');
    await sleep(250);
    await shot('name');
    await A(); await sleep(200); // ソラ
    await A(); await sleep(200); // はい
    await mashToControl();
    let s = await st(), i = await info();
    ok(s.name === 'ソラ' && i.map === 'house', '名前を決めて、家の中から はじまる', { name: s.name, map: i.map });

    // ---------- 会話 ----------
    step('おかあさんと会話');
    await faceTalk('right');
    await shot('talk');
    await mashToControl();
    s = await st();
    ok(s.bag.drop1 === 3, 'ほしのしずくを3こ もらえる', s.bag);

    // ---------- 町をあるいて研究所へ ----------
    step('家 → 町 → 星読堂');
    let w = await walkTo(3, 6);
    await waitFor('SM.test.info().map === "town" && SM.test.info().control');
    i = await info();
    ok(i.map === 'town', '家を出て町に出られる', i);
    await shot('town');
    const eyeX = await E(`(() => { const out = {}; for (const d of ['left', 'right']) { const g = SM.personImg(SM.LOOKS.hero, d, 0).getContext('2d'); for (let y = 9; y < 15; y++) for (let x = 0; x < 32; x++) { const p = g.getImageData(x, y, 1, 1).data; if (p[0] === 42 && p[1] === 31 && p[2] === 61) out[d] = x; } } return out; })()`);
    ok(eyeX.left < 16 && eyeX.right >= 16, '横向きの人物が 進む向きを むいている（目の位置）', eyeX);
    // ---------- なきごえ・うしろ姿・登場の動き ----------
    step('なきごえ・うしろ姿・登場の動き');
    const cr = await E(`(() => {
      const ids = SM.CREATURES.map(c => c.id), sig = new Set(), out = { n: ids.length, badCry: 0, badPose: 0, sameBack: 0, throws: 0, noMove: 0 };
      for (const id of ids) {
        const d = SM.cryDef(id);
        if (!d || !(d.dur > 0.1 && d.dur < 2) || !d.segs.length || d.segs.some(s => !isFinite(s.t) || !isFinite(s.dur) || !(s.dur > 0))) out.badCry++;
        sig.add(JSON.stringify(d));
        try { SM.audio.cry(id); } catch (e) { out.throws++; }
        for (const k of [0, 0.25, 0.5, 0.75, 1]) {
          const p = SM.motionPose(id, k);
          if (!['dx', 'dy', 'sx', 'sy', 'rot'].every(f => isFinite(p[f]))) out.badPose++;
        }
        const n0 = SM.motionPose(id, 0), n1 = SM.motionPose(id, 1);
        if ([n0, n1].some(p => Math.abs(p.dx) + Math.abs(p.dy) + Math.abs(p.rot) + Math.abs(p.sx - 1) + Math.abs(p.sy - 1) > 1e-9)) out.badPose++;
        let mv = 0; for (let k = 0.05; k < 1; k += 0.05) { const p = SM.motionPose(id, k); mv = Math.max(mv, Math.abs(p.dx) + Math.abs(p.dy) + Math.abs(p.rot) + Math.abs(p.sx - 1) + Math.abs(p.sy - 1)); }
        if (mv < 0.02) out.noMove++;
        const a = SM.sprite(id).getContext('2d').getImageData(0, 0, 64, 64).data, b = SM.sprite(id, false, true).getContext('2d').getImageData(0, 0, 64, 64).data;
        let diff = 0, op = 0; for (let i = 0; i < a.length; i += 4) { if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) diff++; if (b[i + 3]) op++; }
        if (diff < 40 || op < 300) out.sameBack++;
      }
      out.distinct = sig.size;
      return out;
    })()`);
    ok(cr.badCry === 0 && cr.distinct >= cr.n - 2, '全いきものに 鳴き声が ある（それぞれ ちがう）', cr);
    ok(cr.throws === 0, '鳴き声の再生で エラーが 出ない', cr);
    ok(cr.badPose === 0 && cr.noMove === 0, '登場の動きが ある（はじめと終わりは もとの姿）', cr);
    ok(cr.sameBack === 0, '全いきものに 前と ちがう うしろ姿が ある', cr);

    w = await walkTo(10, 0);
    await sleep(500);
    i = await info();
    ok(i.map === 'town', 'はじめの1ぴきを もらう前は 道路へ出られない（ガード）', i);
    await mashToControl();
    w = await walkTo(16, 5);
    await waitFor('SM.test.info().map === "lab" && SM.test.info().control');
    await shot('lab');

    // ---------- はじめの1ぴきをえらぶ ----------
    step('はじめの1ぴきを えらぶ');
    await E(`window.milestoneCount = 0;
      const play = SM.audio.playMilestone.bind(SM.audio);
      SM.audio.playMilestone = () => { milestoneCount++; play(); };`);
    w = await walkTo(3, 4);
    await E(`T.turn('up')`);
    await b.tap('KeyZ', 30); await sleep(150);
    await shot('starter');
    await mashToControl();
    s = await st();
    ok(s.party.length === 1 && s.party[0].sp === 4 && s.flags.starter, 'ホシトカゲが なかまに なった', s.party.map(m => m.sp));
    ok(s.bag.lantern === 5 && s.bag.note === 1, 'ランタンと ほしノートを もらえる', s.bag);

    step('ほしのしおり：スマホで 次の目標を みる');
    await waitFor('milestoneCount === 1', 8000, 'はじまりの灯の 鈴');
    ok((await canvasText()).includes('はじまりの灯'), '最初のなかまで 称号が 出る');
    await shot('milestone-toast');
    await touch('btn-menu');
    await touch('game', 125 / 160, 69 / 144);
    let text = await canvasText();
    ok(text.includes('★ はじまりの灯') && text.includes('1 / 3') && text.includes('ほしノートに 3しゅるい。'), '達成済みの星と 次の目標が わかる', text);
    await shot('milestones-mobile');
    await touch('game', 80 / 160, 46 / 144);
    text = await canvasText();
    ok(text.includes('ほしくず洞の ほこらで'), 'しおりの 別の目標も 直接タップで えらべる', text);
    await touch('btn-b');
    await touch('btn-b');
    ok((await info()).control && await E('milestoneCount === 1'), 'しおりを閉じても 鈴は 鳴り直さない');

    // ---------- 町から1ばんどうろへ ----------
    step('ひだまり道へ');
    w = await walkTo(5, 7);
    await E(`T.walk(['down'])`);
    await waitFor('SM.test.info().map === "town" && SM.test.info().control');
    w = await walkTo(10, 0);
    await waitFor('SM.test.info().map === "route1" && SM.test.info().control');
    await shot('route1');
    ok((await info()).map === 'route1', 'ひだまり道に出られる');
    ok(await hasMusic('route1'), 'ひだまり道で冒険曲が流れる');

    // ---------- 草むらで遭遇 → 捕獲 ----------
    step('草むらで 野生と であう');
    await E('SM.test.seed(11)');
    await walkTo(10, 22);
    let met = false, guard = 0;
    while (!met && guard++ < 300) {
      const dirs = guard % 2 ? ['right'] : ['left'];
      await E(`T.walk(${JSON.stringify(dirs)})`);
      met = await E('!!SM.battle.B');
    }
    ok(met, '草むらを歩くと 野生の いきものに であう', { steps: guard });
    await waitFor('SM.battle.B && SM.battle.B.waiting', 15000, 'コマンド入力待ち');
    ok(await hasMusic('battle'), '野生との戦いで戦闘曲に切り替わる');
    await sleep(300);
    await shot('battle-cmd');
    const point = await E(`(() => {
      const r = document.getElementById('game').getBoundingClientRect();
      return { x: r.left + r.width * 95 / 160, y: r.top + r.height * 111 / 144, id: 1 };
    })()`);
    await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await waitFor('!SM.battle.B.waiting && !!SM.input.top().tap', 2000, '直接タップで わざ一覧をひらく');
    await shot('moves');
    await b.tap('KeyX');
    await waitFor('SM.battle.B.waiting', 2000, 'わざ一覧から もどる');
    const bk = await E(`(async () => { const calls = [], o = SM.drawSprite; SM.drawSprite = function (c, id, x, y, sc, sil, fl, opt) { calls.push([id, !!(opt && opt.back)]); return o.apply(this, arguments); }; await new Promise(r => setTimeout(r, 150)); SM.drawSprite = o; return { calls, me: SM.battle.B.me.sp, foe: SM.battle.B.foe.sp }; })()`);
    ok(bk.calls.some(c => c[0] === bk.me && c[1]) && !bk.calls.some(c => c[0] === bk.foe && c[1] && c[0] !== bk.me), '戦いで じぶんの いきものは うしろ姿、あいては 正面', bk);
    const vw = await E(`(() => { let n = 0; const o = SM.audio.cry; SM.audio.cry = () => { n++; return 0; }; const V = SM.ui.viewer(); V.set(7); V.set(7); const a = !!V.pose(); V.set(null); const mid = V.pose(); V.set(7); globalThis.__V = V; SM.audio.cry = o; return { n, a, mid }; })()`);
    await sleep(800);
    ok(vw.n === 2 && vw.a && vw.mid === null && (await E('globalThis.__V.pose() === null')), 'ずかん・つよさ画面で 鳴き声と動きが 一度だけ 出る', vw);
    const foeSp = await E('SM.battle.B.foe.sp');

    step('ランタンで つかまえる');
    const before = await E('Object.keys(SM.test.state().caught).length');
    await E('SM.battle.B.foe.hp = 1');
    let throws = 0;
    for (;;) {
      await sleep(40);
      const battle = await E('SM.battle.B && { waiting: SM.battle.B.waiting, lastCmd: SM.battle.B.lastCmd }');
      if (!battle) break;
      if (battle.waiting) {
        if (throws >= 14) { ok(false, '14かい なげても つかまらない'); break; }
        throws++;
        if (battle.lastCmd !== 1) { await b.tap('ArrowRight', 30); await sleep(60); } // どうぐ（前回えらんだ位置から始まる）
        await A(); await sleep(150);                     // 開く
        await A(); await sleep(120);                     // ランタン
        if (throws === 1) await shot('battle-throw');
      } else { await A(); await sleep(60); }
    }
    await mashToControl();
    ok(await hasMusic('route1') && await E('SM.audio.cur.offset > 0'), '捕獲のジングル後は冒険曲の続きに戻る');
    s = await st();
    ok(s.party.length === 2 && s.party[1].sp === foeSp, 'つかまえて なかまに くわわる', { party: s.party.map(m => m.sp), foeSp });
    ok(Object.keys(s.caught).length >= before + (s.caught[foeSp] ? 0 : 1) && s.caught[foeSp], 'ほしノートに きろくされる', Object.keys(s.caught));
    ok(s.bag.lantern === 5 - throws, 'ランタンが へる', { lantern: s.bag.lantern, throws });

    // ---------- 戦って、レベルアップ ----------
    step('戦って レベルアップ');
    const lv0 = s.party[0].lv;
    await E('SM.test.state().party[0].exp = SM.toNext(SM.test.state().party[0].lv) - 1');
    met = false; guard = 0;
    while (!met && guard++ < 300) { await E(`T.walk(${JSON.stringify(guard % 2 ? ['right'] : ['left'])})`); met = await E('!!SM.battle.B'); }
    ok(met, 'もういちど であう');
    await waitFor('SM.battle.B && SM.battle.B.waiting', 15000, 'コマンド入力待ち');
    await E('SM.battle.B.foe.hp = 1');
    guard = 0;
    for (;;) {
      const waiting = await E('SM.battle.B ? !!SM.battle.B.waiting : null');
      if (waiting === null) break;
      if (guard++ > 60) { ok(false, '勝てない'); break; }
      if (waiting) { await A(); await sleep(150); await A(); await sleep(100); } else { await A(); await sleep(60); }
    }
    await shot('after-battle');
    await mashToControl();
    s = await st();
    ok(s.party[0].lv > lv0, 'けいけん値で レベルが あがる', { before: lv0, after: s.party[0].lv });

    // ---------- 記録 ----------
    step('メニューから きろく');
    await b.tap('Escape', 30); await sleep(200);
    await shot('menu');
    for (let k = 0; k < 3; k++) { await b.tap('ArrowDown', 30); await sleep(60); }
    await A(); await sleep(150); // きろく
    await A(); await sleep(150); // はい
    await shot('saved');
    await waitFor('!!localStorage.getItem("starling-monsters:v1")', 5000, 'セーブ');
    // メッセージとメニューを B で閉じる（A だと きろくを また選んでしまう）
    for (let k = 0; k < 12 && !(await info()).control; k++) { await b.tap('KeyX', 30); await sleep(200); }
    const saved = await E('localStorage.getItem("starling-monsters:v1")');
    ok(!!saved && JSON.parse(saved).party.length === 2, 'localStorage に きろくが のこる');
    s = await st(); i = await info();
    const snap = { name: s.name, lv: s.party[0].lv, n: s.party.length, map: i.map, x: i.x, y: i.y, money: s.money, steps: s.steps };

    // ---------- 再読み込み → つづきから ----------
    step('再読み込み → つづきから');
    await b.goto(`http://127.0.0.1:${port}/index.html`);
    await waitFor('!!(globalThis.SM && SM.test && SM.scene)', 8000, '再起動');
    await E(HELPERS);
    await E('SM.test.config({ fast: true })');
    await sleep(300);
    await shot('title-continue');
    await A(); // つづきから（先頭）
    await waitFor('SM.test.info().control && !!SM.test.state()', 8000, 'つづき');
    s = await st(); i = await info();
    ok(s.name === snap.name && s.party.length === snap.n && s.party[0].lv === snap.lv, 'なかまとレベルが もとどおり', { s: s.party.map(m => [m.sp, m.lv]) });
    ok(i.map === snap.map && i.x === snap.x && i.y === snap.y, 'いちも もとどおり', { i, snap });
    ok(s.money === snap.money && s.flags.starter && s.bag.note === 1, 'おかね・フラグ・どうぐも もとどおり');
    await shot('continued');
    await touch('btn-menu');
    await touch('game', 125 / 160, 69 / 144);
    text = await canvasText();
    ok(text.includes('★ はじまりの灯') && text.includes('2 / 3'), '再開後も 称号と 図鑑の種類数が もとどおり', text);
    await touch('btn-b');
    await touch('btn-b');

    step('しおりの鈴：BGM・ミュート・タブ復帰・画面きりかえ');
    const audio = await E(`(async () => {
      const a = SM.audio, c = a.ctx;
      if (!await T.until(() => c && c.state === 'running', 2000)) return { running: false };
      const track = a.cur, original = a.osc, notes = [];
      a.osc = function (...args) { if (args[6] === a.milestoneBus) notes.push(args[1]); return original.apply(this, args); };
      const visible = (hidden) => {
        Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      try {
        a.playMilestone();
        const once = a.milestoneBus;
        a.playMilestone();
        const distinct = notes.length === 4 && notes.every((n, i) => !i || n > notes[i - 1]);
        const noDuplicate = !!once && a.milestoneBus === once && a.cur === track;
        const analyser = c.createAnalyser(), samples = new Float32Array(analyser.fftSize);
        once?.connect(analyser);
        const audible = await T.until(() => {
          analyser.getFloatTimeDomainData(samples);
          return samples.some(v => Math.abs(v) > 0.02);
        }, 500);
        a.setSfx(false);
        a.playMilestone();
        const sfxMuted = !a.milestoneBus && notes.length === 4 && a.cur === track;
        a.setSfx(true); a.setBgm(false);
        a.playMilestone();
        const bgmMuted = !!a.milestoneBus && notes.length === 8;
        visible(true);
        const suspended = await T.until(() => c.state === 'suspended', 2000);
        a.playMilestone();
        const hidden = !a.milestoneBus && notes.length === 8;
        visible(false);
        const running = await T.until(() => c.state === 'running', 2000);
        const resumed = !a.milestoneBus && notes.length === 8 && a.cur === track;
        a.setBgm(true);
        a.playMilestone();
        await SM.world.load('town', 10, 8, 'down');
        const transition = !a.milestoneBus && notes.length === 12 && a.cur !== track && a.want === 'town';
        return { distinct, noDuplicate, audible, sfxMuted, bgmMuted, suspended, hidden, running, resumed, transition };
      } finally {
        delete document.hidden;
        a.osc = original; a.setBgm(true); a.setSfx(true);
      }
    })()`);
    ok(audio.distinct && audio.noDuplicate && audio.audible, '上がっていく 鈴の和音は 1回だけ、BGMは 止まらない', audio);
    ok(audio.sfxMuted && audio.bgmMuted, '音楽と 効果音の ミュートは 独立', audio);
    ok(audio.suspended && audio.hidden && audio.running && audio.resumed, '非表示で止まり、復帰しても 鈴が 鳴り直さない', audio);
    ok(audio.transition, 'マップの 曲が 切り替わると 前の 鈴は 残らない', audio);

    step('音源取得の遅れ・失敗');
    const delayed = await E(`(async () => {
      const a = SM.audio, load = a.loadScore, starts = [], start = AudioBufferSourceNode.prototype.start;
      let finish;
      const pending = new Promise(resolve => { finish = resolve; });
      try {
        const town = await a.prepare('town');
        a.buffers.clear();
        a.loadScore = key => key === 'skyguard' ? pending : Promise.reject(new Error('offline'));
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.loop && this.buffer !== a.noiseBuf) starts.push(this.buffer.duration);
          return start.apply(this, args);
        };
        a.music('battle'); a.music('cave');
        finish(town);
        return await T.until(() => a.cur?.name === 'cave' && a.cur.step > 0, 1500) && starts.length === 0;
      } finally { a.loadScore = load; AudioBufferSourceNode.prototype.start = start; }
    })()`);
    ok(delayed, '旧場面の遅れた曲は鳴らさず、取得に失敗した場面は合成曲で続ける');

    ok(b.errors.length === 0, 'JSエラーが 1ども 出ていない', b.errors);
  } catch (e) {
    tally.failed++;
    console.log('  FAIL 中断: ' + e.message);
    try { if (SHOTS) await b.screenshot(path.join(SHOTS, 'fail.png')); } catch { /* 無視 */ }
    if (b.errors.length) console.log('  JSエラー:', b.errors);
  } finally { await b.close(); server.close(); }
}

// 配置のちがいでも起動できるか：サブパス（Pages 想定）と file://
async function bootCheck(label, makeUrl, serveOpt) {
  step('起動確認: ' + label);
  const sv = serveOpt ? await serve(0, serveOpt) : null;
  const b = await launch({ width: 420, height: 860 });
  try {
    await b.mobile(390, 780);
    await b.goto(makeUrl(sv && sv.port));
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { up = await b.eval('!!(globalThis.SM && SM.test && SM.scene)'); if (!up) await sleep(100); }
    await sleep(500);
    const miss = await b.eval('["core","creatures","sprites","audio","content","rules","tiles","maps","ui","battle","world","story","save","main"].filter(k => !(k === "core" ? SM.gfx : true))');
    ok(up, 'ゲームが 起動する');
    ok(b.errors.length === 0, 'JSエラー・読み込みエラーが ない', b.errors);
    ok(miss.length === 0, '部品が そろっている');
  } finally { await b.close(); if (sv) sv.server.close(); }
}

console.log('E2E: 星灯りモンスターズ');
await run();
await bootCheck('/starling-monsters/ サブパス', p => `http://127.0.0.1:${p}/starling-monsters/index.html`, '/starling-monsters');
await bootCheck('file:// で直接開く', () => pathToFileURL(path.join(ROOT, 'index.html')).href, null);
console.log(`\n${tally.failed ? '失敗あり' : 'すべて成功'}（${tally.n - tally.failed}/${tally.n}）`);
process.exit(tally.failed ? 1 : 0);
