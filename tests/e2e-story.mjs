// ブラウザ通し試験（物語編）：よろず屋 → ともしび亭 → ライバル・進化 → 街道のトレーナー → ほしくず洞 → 試練場 → 伝説 → 負けたとき
// 序盤は e2e.mjs が見ているので、ここでは強いなかまの記録から始めて 後半の場面を ひととおり 通す。
// 実行: node tests/e2e-story.mjs   （Chrome が必要。見つからなければスキップ）
import { serve } from './serve.mjs';
import { launch, hasChrome, sleep } from './cdp.mjs';
import { ok, step, counts, HELPERS, makeCtx } from './harness.mjs';

if (!hasChrome()) { console.log('e2e-story: Chrome が見つからないのでスキップします（CHROME_PATH で指定できます）'); process.exit(0); }

const SHOTS = process.env.SHOTS || '';
const tally = counts();

// 序盤を終えた直後の記録（ライバルは 主人公の ホシトカゲ(4) に合わせて 7 番を選んでいる）
const SAVE = {
  v: 1, name: 'ソラ', look: 'hero', map: 'town', x: 10, y: 8, dir: 'down',
  party: [{ sp: 4, lv: 30 }, { sp: 7, lv: 30 }, { sp: 32, lv: 30 }], box: [],
  bag: { lantern: 30, drop1: 3, note: 1 }, money: 1000,
  flags: { momTalk: true, profTalk: true, starter: true, rivalSp: 7, rivalLeft: true },
  seen: { 4: true, 7: true, 32: true }, caught: { 4: true, 7: true, 32: true }, steps: 0
};

async function run() {
  const { server, port } = await serve();
  const b = await launch({ width: 1024, height: 768 });
  const { E, shot, canvasText, st, info, A, waitFor, mashToControl, walkTo, faceTalk, playBattle, throwLanterns } = makeCtx(b, SHOTS);
  const url = `http://127.0.0.1:${port}/index.html`;
  const ready = '!!(globalThis.SM && SM.test && SM.scene)';
  const here = async map => { await waitFor(`SM.test.info().map === "${map}" && SM.test.info().control`, 12000, map + 'に着く'); return info(); };
  const loadMap = async (map, x, y, dir) => { await E(`SM.world.load(${JSON.stringify(map)}, ${x}, ${y}, ${JSON.stringify(dir)})`); await here(map); };
  const walk = dirs => E(`T.walk(${JSON.stringify(dirs)})`);
  // B で メッセージや メニューを とじて、操作できる状態に もどす
  const backOut = async (max = 30) => {
    for (let k = 0; k < max; k++) {
      if (await E('SM.test.info().control && !SM.battle.B')) return;
      await b.tap('KeyX', 30); await sleep(150);
    }
    ok(false, 'メニューが とじない', await info()); throw new Error('backOut');
  };
  // 先頭のわざが へんかわざだと 戦いが すすまないので、威力の高い順に ならべ PP も 満たしておく
  const tune = () => E('SM.test.state().party.forEach(m => { m.mv.sort((a, c) => SM.MOVES[c.id].p - SM.MOVES[a.id].p); m.mv.forEach(v => { v.pp = SM.MOVES[v.id].pp; }); })');
  // 戦って 勝ち、操作できるまで 進める（歩いている途中の 野生との であいも ここで かたづける）
  const winBattle = async (what, onTick) => {
    await waitFor('!!SM.battle.B', 8000, what + 'の戦い');
    const done = await playBattle(500, async () => {
      if (await E('!!(SM.battle.B && SM.battle.B.waiting)')) await tune();
      if (onTick) await onTick();
    });
    ok(done, what + ': 戦いが 終わる');
    await mashToControl();
  };
  const sideFight = async () => { if (await E('!!SM.battle.B')) await winBattle('とちゅうの 野生'); };

  try {
    await b.goto(url);
    await waitFor(ready, 8000, 'ゲーム起動');
    await E('localStorage.clear()');
    await E(`localStorage.setItem("starling-monsters:v1", ${JSON.stringify(JSON.stringify(SAVE))})`);
    await b.goto(url);
    await waitFor(ready, 8000, '再起動');
    await E(HELPERS);
    await E('SM.test.config({ fast: true, walk: 1, speed: 2 })');
    await E(`window.milestoneCount = 0;
      const play = SM.audio.playMilestone.bind(SM.audio);
      SM.audio.playMilestone = () => { milestoneCount++; play(); };`);
    await sleep(300);
    await A(); // つづきから
    await here('town');
    let s = await st();
    ok(s.party.length === 3 && s.party[0].lv === 30, 'つよいなかまで はじまる');

    step('旧きろくのしおりを PC で ひらく');
    ok(await E('getComputedStyle(document.getElementById("controls")).display === "none"'), 'PCで 画面のボタンは 隠れる');
    await b.tap('Escape');
    await b.tap('ArrowUp'); await b.tap('ArrowUp');
    await A();
    const old = await canvasText();
    ok(old.includes('★ はじまりの灯') && old.includes('★ なかまの輪') && old.includes('3 / 8'), '旧きろくの 称号も さかのぼって 灯る', old);
    ok(await E('milestoneCount === 0'), '旧きろくを よみこんでも お祝いは 鳴らない');
    await shot('milestones-pc');
    await backOut();

    // ---------- よろず屋 ----------
    step('よろず屋で かいものを する');
    await walkTo(17, 11);
    await here('shop');
    await walkTo(3, 3);
    await waitFor('T.I().x === 3 && T.I().y === 3', 2000, 'よろず屋の カウンター前');
    const money0 = (await st()).money, lantern0 = (await st()).bag.lantern;
    await faceTalk('up');
    await sleep(600);
    await shot('shop');
    await A(); await sleep(250);      // かう
    await shot('shop-buy');
    await A(); await sleep(250);      // ランタン
    await A(); await sleep(300);      // 1こ
    await backOut();
    s = await st();
    ok(s.money < money0 && s.bag.lantern === lantern0 + 1 && money0 - s.money === 40, 'ランタンを かえて ルミが へる', { money0, money: s.money, lantern0, lantern: s.bag.lantern });

    // ---------- ともしび亭 ----------
    step('ともしび亭で やすむ・あずける');
    await loadMap('lodge', 4, 3, 'up');
    await E('SM.test.state().party.forEach(m => { m.hp = 1; })');
    await faceTalk('up');
    await sleep(500);
    await A(); await sleep(500);      // はい
    await backOut();
    s = await st();
    ok(s.party.every(m => m.hp > 1), 'ベッドで なかまが かいふくする', s.party.map(m => m.hp));
    await walkTo(1, 2);
    await faceTalk('up');
    await sleep(500);
    await A(); await sleep(250);      // あずける
    await shot('box');
    await b.tap('ArrowDown', 30); await sleep(80);
    await A(); await sleep(350);      // 2ひきめを
    await backOut();
    s = await st();
    ok(s.party.length === 2 && s.box.length === 1, 'あずかり所に あずけられる', { party: s.party.length, box: s.box.length });
    await faceTalk('up');
    await sleep(500);
    await b.tap('ArrowDown', 30); await sleep(80);
    await A(); await sleep(250);      // ひきとる
    await A(); await sleep(350);      // 1ぴきめを
    await backOut();
    s = await st();
    ok(s.party.length === 3 && s.box.length === 0, 'あずかり所から ひきとれる', { party: s.party.length, box: s.box.length });

    // ---------- ライバル・進化 ----------
    step('ひだまり道で ライバルと しょうぶ → 進化');
    await loadMap('route1', 12, 16, 'up');
    await E('SM.test.seed(5)');
    const sp0 = (await st()).party.map(m => m.sp);
    await walk(['up', 'up']);
    let shotRival = false, shotEvo = false;
    await winBattle('ライバル', async () => {
      if (!shotRival && await E('!!(SM.battle.B && SM.battle.B.waiting)')) { shotRival = true; await shot('rival'); }
      if (!shotEvo && await E('!!(SM.battle.B && SM.battle.B.evo)')) { shotEvo = true; await sleep(1300); await shot('evolve'); }
    });
    s = await st();
    ok(s.party.every((m, i) => m.sp !== sp0[i]), 'つよく そだった なかまが しんかする', { before: sp0, after: s.party.map(m => m.sp) });
    ok(s.caught[s.party[0].sp] === true, 'しんかごの すがたが ほしノートに のる');
    ok(shotEvo, '進化の 場面が 見える');
    await mashToControl();

    // ---------- ほたる街道 ----------
    step('ほたる街道の トレーナー');
    await loadMap('route2', 9, 16, 'right');
    await walk(['right']);
    await winBattle('街道の トレーナー1');
    ok((await st()).flags.t_r2_a === true, '1にんめに 勝てる');
    await loadMap('route2', 15, 16, 'up');
    await walk(['up']);
    await winBattle('街道の トレーナー2');
    ok((await st()).flags.t_r2_b === true, '2にんめに 勝てる');
    await loadMap('route2', 9, 5, 'up');
    await faceTalk('up');          // 登山者
    await mashToControl();
    await shot('route2');

    // ---------- ほしくず洞 ----------
    step('ほしくず洞で ほしのかけらを さがす');
    await loadMap('route2', 8, 3, 'up');
    await walk(['up', 'up']);
    await here('cave');
    ok((await info()).map === 'cave', 'ほしくず洞に はいれる');
    await shot('cave');
    await E('SM.test.seed(9)');
    await loadMap('cave', 4, 13, 'up');
    // 草むらの 野生と であうことも あるので、さいくつ屋に 勝つまで くりかえす
    for (let k = 0; k < 8 && !(await st()).flags.t_cave_t; k++) {
      if (await E('!!SM.battle.B')) await winBattle('洞の 戦い');
      else if (await E('SM.test.info().control')) await walk(['up']);
      await sleep(300);
    }
    ok((await st()).flags.t_cave_t === true, '洞の トレーナーに 勝てる');
    await loadMap('cave', 9, 2, 'up');
    await faceTalk('up');
    await sleep(500);
    await shot('altar');
    await mashToControl();
    s = await st();
    ok(s.flags.shard === true && s.bag.shard === 1, 'ほしのかけらを てにいれる', { shard: s.bag.shard });
    await waitFor('milestoneCount === 1', 8000, 'かけらの お祝い');

    // ---------- 試練場 ----------
    step('かなめ石の試練場で あかりの印を てにいれる');
    await loadMap('town', 10, 14, 'down');
    await walk(['down']);
    await here('hall');
    await shot('hall');
    await walk(['up']);
    await winBattle('試練場の だいいちもん');
    ok((await st()).flags.t_hall_t1 === true, '試練場の トレーナーに 勝てる');
    await walkTo(3, 4);
    await waitFor('T.I().x === 3 && T.I().y === 4', 2000, 'カナメの 前');
    await faceTalk('up');
    await winBattle('試練場の ぬし');
    s = await st();
    ok(s.flags.badge === true, 'あかりの印を もらえる', s.flags);
    await waitFor('milestoneCount === 2', 8000, 'あかりの印の お祝い');

    // ---------- 伝説 ----------
    step('ほこらで 伝説の いきものに であう');
    const species = Object.keys(s.caught).length;
    ok(species === 7, '進化で ほしノートが 7しゅるいに なる', species);
    await loadMap('cave', 9, 2, 'up');
    await faceTalk('up');
    await sleep(500);
    await A();                         // はい
    await waitFor('!!SM.battle.B', 15000, '伝説の戦い');
    await waitFor('SM.battle.B.waiting', 15000, '伝説の戦い');
    await shot('legend');
    const throws = await throwLanterns(30, () => E('SM.test.state().party.forEach(m => { m.hp = SM.maxHp(m); m.st = null; })'));
    await shot('legend-caught');
    await mashToControl();
    s = await st();
    ok(s.flags.legend === true && [...s.party, ...s.box].some(m => m.sp === 40), 'ホウキボシを つかまえる', { throws, legend: s.flags.legend });
    await waitFor('milestoneCount === 3', 8000, 'ほこらの お祝い');
    const batch = await canvasText();
    ok(batch.includes('ほしのしおり +2') && batch.includes('ほこらの友'), '捕獲で 二つの称号が 灯っても お祝いは 一度だけ', batch);

    step('星つなぎの試練の 初勝利と再挑戦');
    await loadMap('hall', 3, 4, 'up');
    const silver = s.bag.silver || 0;
    for (let round = 0; round < 2; round++) {
      await E('SM.state.party.forEach(SM.restore)');
      await faceTalk('up');
      await sleep(500);
      await A();
      await winBattle('星つなぎの試練');
      s = await st();
      ok(s.flags.rematch && s.bag.silver === silver + 3, 'ぎんのランタンは 初勝利のみ（' + (round + 1) + '戦目）');
      if (round === 0) await waitFor('milestoneCount === 4', 6000, '星つなぎの お祝い');
    }
    ok(await E('milestoneCount === 4'), '星つなぎの試練の お祝いも 初勝利のみ');

    // ---------- 負けたとき ----------
    step('負けると ともしび亭で めざめる');
    await E('SM.test.seed(3)');
    await loadMap('route1', 3, 21, 'right');
    await E('(() => { const S = SM.test.state(); S.party = [SM.newMon(4, 1)]; S.party[0].hp = 1; })()');
    const money1 = (await st()).money;
    let met = false;
    for (let g = 0; !met && g < 300; g++) { await walk([g % 2 ? 'left' : 'right']); met = await E('!!SM.battle.B'); }
    ok(met, '草むらで であう');
    await waitFor('SM.battle.B && SM.battle.B.waiting', 15000, 'コマンド入力待ち');
    await E('SM.battle.B.foe.hp = 9999');
    ok(await playBattle(300), '負けて 戦いが 終わる');
    await mashToControl();
    const i = await info();
    s = await st();
    ok(i.map === 'lodge', 'ともしび亭で めをさます', i);
    ok(s.money < money1, 'ルミを すこし おとす', { money1, money: s.money });
    ok(await E('SM.test.state().party[0].hp === SM.maxHp(SM.test.state().party[0])'), 'なかまが げんきに なっている');

    ok(b.errors.length === 0, 'JSエラーが 1ども 出ていない', b.errors);
  } catch (e) {
    tally.failed++;
    console.log('  FAIL 中断: ' + e.message);
    try { if (SHOTS) await b.screenshot(SHOTS + '/fail-story.png'); } catch { /* 無視 */ }
    if (b.errors.length) console.log('  JSエラー:', b.errors);
  } finally { await b.close(); server.close(); }
}

console.log('E2E（物語編）: 星灯りモンスターズ');
await run();
console.log(`\n${tally.failed ? '失敗あり' : 'すべて成功'}（${tally.n - tally.failed}/${tally.n}）`);
process.exit(tally.failed ? 1 : 0);
