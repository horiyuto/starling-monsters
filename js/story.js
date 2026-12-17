(function (SM) {
  'use strict';
  // 物語：登場人物のセリフ、トレーナー、イベントの流れ。すべてこのゲームのためのオリジナル。
  const ui = SM.ui, world = SM.world;
  const A = () => SM.audio;
  const S = () => SM.state;
  const flags = () => SM.state.flags;
  const say = (t, o) => ui.say(t, o);

  // ---------- トレーナー ----------
  // team は [種族ID, レベル]。pay は「いちばん高いレベル × pay」ルミ。
  const TR = SM.TRAINERS = {
    hall1: {
      name: 'みならいの トウマ', look: 'scout', team: [[11, 9], [11, 10]], pay: 16,
      pre: ['トウマ「おっと! ここから さきは\nぼくを たおして からだよ!」'],
      defeat: ['トウマ「つよい…! ししょうにも まけないでね!」'],
      post: ['トウマ「ししょうは おくに いるよ。\nきあいを いれて いこう!」']
    },
    r2a: {
      name: 'ほたる追いの タクミ', look: 'scout', team: [[9, 6], [24, 6]], pay: 14,
      pre: ['タクミ「ほたるの あかりに ひかれて きたのかい?\nぼくと しょうぶだ!」'],
      defeat: ['タクミ「あかりが きえちゃった…」'],
      post: ['タクミ「いきものは なかよくなるほど つよくなるんだ。\nだいじに そだてて ね!」']
    },
    r2b: {
      name: 'おさげの ミユ', look: 'girl', team: [[14, 7], [16, 7]], pay: 14,
      pre: ['ミユ「めが あったね!\nしょうぶ しょうぶ!」'],
      defeat: ['ミユ「えーん、まけちゃった!」'],
      post: ['ミユ「この さきの どうくつは くらいよ。\nくすりを わすれずに ね。」']
    },
    cave1: {
      name: 'さいくつ屋の ゴウ', look: 'miner', team: [[18, 10], [28, 10]], pay: 16,
      pre: ['ゴウ「こんな おくまで ひとりとは…\nどれ、うでを みせてもらおう!」'],
      defeat: ['ゴウ「はっはっは! いい あかりを もっとるな!」'],
      post: ['ゴウ「ほこらは もう すぐ そこだ。\nほしのかけらが ねむっとる はずだぞ。」']
    },
    rematch: {
      name: 'カナメ', look: 'keeper', team: [[17, 16], [25, 17], [13, 18]], pay: 30, boss: true,
      pre: ['カナメ「灯りを つないで たたかうぞ。\nこんどの 試練は ひとあじ ちがうぞ!」'],
      defeat: ['カナメ「みごと! きみたちの あかりは\n星のように まぶしいな。」'],
      victory: ['カナメ「なかまの ちからを あわせて\nまた いどみに こい!」']
    },
    keeper: {
      name: 'カナメ', look: 'keeper', team: [[12, 10], [27, 11], [13, 13]], pay: 60, boss: true,
      pre: [
        'カナメ「よく きたな、{name}。\nほしのかけらの かがやき…たしかに みとどけた。」',
        'カナメ「この 試練場は まちの あかりを まもる ばしょ。\nきみと なかまの きずなを みせてもらおう!」'
      ],
      defeat: ['カナメ「みごとだ…!\nきみと なかまの あかりは ほんものだ。」'],
      victory: ['カナメ「ここまでだ。\nなかまを やすませて また いどんで こい!」']
    }
  };

  // ライバルは主人公の選んだ相手に合わせて、輪で「弱い側」の仲間を選ぶ
  const RIVAL_PICK = { 4: 7, 7: 32, 32: 4 };
  const STARTERS = [4, 7, 32];
  const rivalSp = () => flags().rivalSp || 7;
  const rivalName = () => SM.byId(rivalSp()).name;

  function makeTrainer(id) {
    if (id === 'rival1') {
      const sp = rivalSp(), nm = SM.byId(sp).name;
      return {
        name: 'ヒナタ', look: 'rival', team: [[sp, 6]], pay: 20,
        pre: ['ヒナタ「まってたよ、{name}!\nぼくの ' + nm + 'と しょうぶだ!」'],
        defeat: ['ヒナタ「うそだろ…! ぼくの ' + nm + 'が まけるなんて!」'],
        victory: ['ヒナタ「やった! ぼくの かちだね!」']
      };
    }
    return TR[id];
  }

  // 戦いを呼び出す。bg は場所から決める
  async function fight(id, opt) {
    const T = makeTrainer(id), id0 = world.map.id;
    const team = T.team.map(([s, l]) => SM.newMon(s, l));
    const bg = id0 === 'hall' ? 'hall' : id0 === 'cave' ? 'cave' : 'grass';
    const trainer = { name: T.name, look: T.look, pre: T.pre, defeat: T.defeat, victory: T.victory, pay: T.pay };
    return world.battle({ kind: 'trainer', trainer, team, bg, boss: !!T.boss }, opt);
  }

  async function trainer(e) {
    const id = e.def.trainer, f = flags(), T = TR[id];
    if (f['t_' + e.id]) { await say(T.post); return; }
    const r = await fight(id);
    if (r.won) f['t_' + e.id] = true;
  }

  // ---------- 便利関数 ----------
  function giveMon(sp, lv) {
    const s = S(), m = SM.newMon(sp, lv);
    s.seen[sp] = true; s.caught[sp] = true;
    if (s.party.length < 6) s.party.push(m); else s.box.push(m);
    return m;
  }
  async function gift(id, n, text) {
    ui.addItem(id, n);
    A().sfx('item');
    await say(text || '{name}は ' + SM.ITEMS[id].n + (n > 1 ? 'を ' + n + 'こ' : 'を') + ' もらった!');
  }
  async function healParty() {
    await SM.fadeTo(1, 260);
    A().sfx('heal2');
    await SM.wait(900);
    for (const m of S().party) SM.restore(m);
    await SM.fadeTo(0, 260);
  }
  const caughtCount = () => Object.keys(S().caught).length;
  const ent = id => world.ent(id);
  const wait = ms => SM.wait(ms);

  // 少し待ちながら進む（ふさがれていたら待つ）
  async function stroll(e, dirs, ms) {
    for (const d of dirs) {
      const [dx, dy] = world.DV[d];
      for (let i = 0; i < 20 && world.blocked(e.x + dx, e.y + dy, e); i++) await wait(100);
      await world.slide(e, d, ms || 160);
    }
  }

  // ---------- シーン ----------
  async function endingCard() {
    A().music('ending');
    await SM.fadeTo(1, 500);
    await new Promise(res => {
      let t = 0;
      const stars = Array.from({ length: 72 }, (_, i) => [Math.floor(SM.hash(i, 3, 5) * 320) / 2, Math.floor(SM.hash(i, 7, 5) * 288) / 2, SM.hash(i, 9, 5) * 6]);
      const L = {
        update(dt) { t += dt; },
        draw(h) {
          h.fillStyle = '#0d0a26'; h.fillRect(0, 0, 160, 144);
          for (let i = 0; i < stars.length; i++) { const [x, y, p] = stars[i]; h.fillStyle = Math.sin(t / 400 + p) > 0 ? '#fff6c8' : '#6a5ec0'; h.fillRect(x, y, i % 4 ? 0.5 : 1, i % 4 ? 0.5 : 1); }
          const a = Math.min(1, t / 900);
          h.globalAlpha = a;
          SM.gfx.text(h, 'あかりの印を てにいれた!', 80, 14, '#ffe45a', 9, 'center');
          SM.gfx.text(h, 'ともしび町の あかりが', 80, 36, '#fff', 8, 'center');
          SM.gfx.text(h, 'ふたたび ともった。', 80, 48, '#fff', 8, 'center');
          SM.gfx.text(h, 'つかまえた いきもの ' + caughtCount() + ' / ' + SM.CREATURES.length, 80, 72, '#cfc7ff', 8, 'center');
          SM.gfx.text(h, 'あるいた ほすう ' + (S().steps || 0), 80, 84, '#cfc7ff', 8, 'center');
          SM.gfx.text(h, 'ほしあかりの たびは', 80, 104, '#fff', 8, 'center');
          SM.gfx.text(h, 'まだまだ つづく…', 80, 116, '#fff', 8, 'center');
          if (t > 1800 && Math.floor(t / 500) % 2) SM.gfx.tri(h, 150, 132, '#ffe45a', 'down');
          h.globalAlpha = 1;
        },
        key(k) { if ((k === 'a' || k === 'b') && t > (SM.cfg.fast ? 0 : 1800)) { ui.close(L); res(); } }
      };
      ui.open(L);
    });
    await SM.fadeTo(0, 400);
    A().music(world.map.music);
  }

  async function pickStarter(e) {
    const sp = e.def.sp, c = SM.byId(sp), ty = SM.TYPES[SM.SPDATA[sp].type];
    A().sfx('ok');
    const V = ui.viewer();
    const view = ui.screen(h => {
      SM.gfx.box(h, 36, 6, 88, 74);
      V.set(sp);
      V.draw(h, [38, 8, 84, 70], sp, 80, 40, 1.5);
      SM.gfx.text(h, c.name, 80, 62, '#fff', 8, 'center');
      SM.gfx.text(h, 'タイプ ' + ty.name, 80, 71, ty.col, 7, 'center');
    });
    let yes;
    try {
      await say(c.text);
      yes = await ui.ask(c.name + 'を えらびますか?');
    } finally { view.close(); }
    if (yes !== 0) return;

    const f = flags(), mine = giveMon(sp, 5);
    f.starter = true; f.rivalSp = RIVAL_PICK[sp];
    A().sfx('caught');
    await say('{name}は ' + c.name + 'を てにいれた!');
    const rv = ent('rival_lab');
    world.face(rv, 'left');
    await say(['ヒナタ「ふうん、' + c.name + 'か。\nじゃあ ぼくは この こに しよう!」', 'ヒナタは ' + rivalName() + 'を えらんだ。']);
    world.face(world.ent('prof'), 'right');
    await say(['ミオ博士「いい えらびだ!\nほしあかりも よろこんでいる。」', 'ミオ博士「そして これを わたそう。\nランタンだ。 ほしの あかりで いきものを よびよせ、なかまに できる。」']);
    await gift('lantern', 5);
    await say('ミオ博士「ほしノートも わたそう。\nであった いきものを じどうで きろくしてくれる。」');
    await gift('note', 1, '{name}は ほしノートを もらった!');
    await say(['ミオ博士「この まちの かなめ石の あかりが きえかけているのは しっているね。\nほたる街道の ほしくず洞に ほしのかけらが ねむっている。」', 'ミオ博士「それを もって 試練場の カナメさんを たずねるんだ。\nいきものたちと ともに ゆけ、{name}!」']);
    world.face(rv, 'down');
    await say('ヒナタ「ぼくは さきに いくよ!\nひだまり道で また あおう、{name}!」');
    await stroll(rv, ['left', 'down', 'down', 'left', 'left', 'down'], 150);
    A().sfx('door');
    f.rivalLeft = true;
    world.face(world.ent('prof'), 'right');
  }

  async function rivalRoute() {
    const f = flags(), rv = ent('rival_r1'), h = world.hero;
    A().sfx('alert'); rv.bang = 1;
    await wait(SM.cfg.fast ? 30 : 600);
    rv.bang = 0;
    const gap = h.y - rv.y;
    for (let i = 1; i < gap; i++) await world.slide(rv, 'down', 140);
    world.face(rv, h); world.face(h, rv);
    const r = await fight('rival1', { safe: true });
    world.face(rv, h);
    await say(r.won ? ['ヒナタ「くやしいけど…つよいね。\nぼくも もっと きたえるよ!」'] : ['ヒナタ「まだまだ だね!\nともしび町で なかまを やすませなよ。」']);
    await say('ヒナタ「ほたる街道の さきの ほしくず洞に ほしのかけらが あるらしい。\nさきに いくよ!」');
    for (let i = 0; i < gap + 3; i++) await world.slide(rv, 'up', 120);
    f.rival1 = true;
  }

  async function legend() {
    const f = flags();
    const go = await ui.ask('ほこらの ほしあかりに ランタンを かかげてみる?');
    if (go !== 0) return;
    await say(['ほしあかりが ゆらめき…', 'おおきな ひかりが ふってきた!']);
    A().music(null); A().sfx('encounter');
    await SM.flash(3, SM.cfg.fast ? 30 : 120, '#ffe9a0');
    await SM.fadeTo(1, 200);
    const r = await world.battle({ kind: 'wild', foe: SM.newMon(40, 15), bg: 'cave', noRun: true, music: 'boss' });
    if (r.caught) { f.legend = true; await say('ホウキボシは ほしあかりの なかまに なった!'); }
    else if (r.won) await say('ほしあかりは しずまった…\nまた ひかりが おとずれるかも しれない。');
  }

  // ---------- 会話・イベント ----------
  const SCRIPTS = {
    mom: async () => {
      const f = flags();
      if (!f.momTalk) {
        f.momTalk = true;
        await say(['{name}、おはよう!\nミオ博士が あなたを さがしていたわよ。', '星読堂は まちの みぎうえ。\nおおきな ほしの まどが めじるしよ。']);
        await gift('drop1', 3, 'おかあさんは ほしのしずくを 3こ くれた!');
        await say('いってらっしゃい、{name}!');
      } else {
        await say('ゆっくり やすんで いきなさい。');
        await healParty();
        await say('なかまも げんきに なったわね!');
      }
    },
    prof: async () => {
      const f = flags();
      if (!f.starter) {
        if (!f.profTalk) {
          f.profTalk = true;
          await say(['ミオ博士「やあ {name}! まっていたよ。\nこの まちでは むかしから ほしあかりに ひかれて いきものが よってくる。」',
            'ミオ博士「わたしは その いきものたちを しらべている。\nきみにも てつだって ほしいんだ。」']);
        }
        await say('ミオ博士「そこの だいに いる 3びきから\nいっぴき えらんで ともに たびに でてくれ。」');
        return;
      }
      // 図鑑のごほうび
      const marks = [[8, 'silver', 3], [16, 'seed', 2], [28, 'silver', 5]];
      for (let i = 0; i < marks.length; i++) {
        const [n, it, q] = marks[i];
        if (caughtCount() >= n && !f['dex' + i]) {
          f['dex' + i] = true;
          await say('ミオ博士「ほしノートが ' + n + 'しゅるいに なったね!\nすばらしい。 ごほうびを あげよう。」');
          await gift(it, q);
          return;
        }
      }
      if (f.badge) await say(['ミオ博士「あかりの印、みごとだったね!\nまちの あかりも もどって うれしいよ。」', 'ミオ博士「ほしノートは いま ' + caughtCount() + ' / ' + SM.CREATURES.length + 'しゅるい。\nまだ みぬ いきものが きっと いるよ。」']);
      else if (f.shard) await say('ミオ博士「ほしのかけらを てにいれたか!\nさあ かなめ石の 試練場へ むかうんだ。」');
      else await say('ミオ博士「ほしくず洞は ほたる街道の おく。\nくらいから きをつけてね。 ノートは いま ' + caughtCount() + 'しゅるいだ。」');
    },
    rival_lab: async () => {
      if (!flags().starter) await say('ヒナタ「{name}が さきに えらびなよ。\nぼくは そのあとで いい!」');
      else await say('ヒナタ「さあ いこう!」');
    },
    pedestal: e => pickStarter(e),
    nurse: async () => {
      const i = await ui.ask('ともしび亭へ ようこそ!\nなかまを やすませて いきますか?');
      if (i === 0) { await healParty(); await say('おまたせしました。\nなかまは みんな げんきですよ!'); }
      else await say('また いつでも どうぞ!');
    },
    box: async () => {
      await say('ほしあかりの はこだ。\nなかまを あずけたり ひきとったり できる。');
      await ui.boxMenu();
    },
    lodge_guest: () => say('あずかり所には なかまを たくさん あずけられるよ。\nそこの はこを しらべてごらん。'),
    clerk: async () => {
      await say('いらっしゃいませ!\nよろず屋へ ようこそ。');
      await ui.shop();
      await say('またの おこしを おまちして おります!');
    },
    shop_cust: () => say('ぎんのランタンは ふつうの ランタンより\nずっと つかまえやすいのよ。'),
    town_kid: () => say('くさむらを あるくと いきものが とびだしてくるよ!\nランタンを なげて なかまに しよう!'),
    town_woman: () => say('ともしび亭の あかりを みると ほっとするわ。\nつかれたら ベッドで ゆっくり やすんでね。'),
    town_guard: async () => {
      const f = flags();
      if (f.badge) await say('あかりの印を つけた きみは まちの ほこりだ!');
      else if (f.shard) await say('ほしのかけらを もっているな。\nさあ 試練場へ はいって いいぞ。');
      else await say('ここは かなめ石の 試練場だ。\nほしのかけらを もつ ものしか とびらは ひらかないぞ。');
    },
    town_elder: async () => {
      const f = flags();
      if (f.badge) await say('かなめ石の あかりが もどったのう…\nありがたい、ありがたい。');
      else await say(['むかし この まちは ほしあかりから うまれたと いう。', 'いま かなめ石の あかりが きえかけておる。\nほしくず洞の かけらが かぎじゃと いわれとるよ。']);
    },
    r1_kid: () => say('ここの くさむらは ちいさな いきものが おおいよ。\nつかれたら メニューの「きろく」を わすれずにね!'),
    rival_r1: () => rivalRoute(),
    rival_r1_trigger: () => rivalRoute(),
    granny: async () => {
      await say('おや {name}、よく きたね。\nあったかい おちゃでも おのみ。');
      await healParty();
      await say('これで また がんばれるね。');
    },
    hiker: () => say('ほしくず洞は くらくて ふしぎな いきものが おおいぞ。\nそうそう、いわには かぜや ゆめの わざが よく きくんだ。'),
    altar: async () => {
      const f = flags();
      if (!f.shard) {
        await say('ほこらの おくに ちいさな ほしが ねむっている…');
        A().sfx('glow');
        await SM.flash(2, SM.cfg.fast ? 30 : 140, '#ffe9a0');
        f.shard = true;
        await gift('shard', 1, '{name}は ほしのかけらを てにいれた!');
        await say('かけらが やさしく ひかった。\n試練場の とびらが ひらく ときが きた!');
      } else if (f.badge && !f.legend) await legend();
      else await say('しずかな ほしあかりが ゆれている。');
    },
    keeper: async () => {
      const f = flags();
      if (f.badge) {
        if (await ui.ask('カナメ「星つなぎの試練に いどむか?\nあいては 3体、さいこう Lv18だ。」') !== 0) return;
        const result = await fight('rematch');
        if (result.won && !f.rematch) {
          f.rematch = true;
          await gift('silver', 3, '星つなぎの試練を こえた!\nぎんのランタンを 3こ もらった!');
        }
        return;
      }
      const r = await fight('keeper');
      if (!r.won) return;
      f.badge = true;
      A().sfx('badge');
      await SM.flash(3, SM.cfg.fast ? 30 : 130, '#ffe9a0');
      await say(['カナメ「この「あかりの印」を うけとってくれ。\nまちの あかりを ふたたび ともした あかしだ。」', '{name}は あかりの印を てにいれた!']);
      await say('かなめ石の あかりが ふたたび ともった!');
      await endingCard();
      await say('カナメ「ほしくず洞の ほこらには まだ ふしぎな ひかりが ねむっておる。\nきみなら あえるかも しれんな。」');
    }
  };

  // ---------- 外から使う口 ----------
  SM.story = {
    scripts: SCRIPTS,
    async run(id, npc) {
      const fn = SCRIPTS[id];
      if (!fn) { console.warn('script not found: ' + id); return; }
      await fn(npc);
    },
    trainer,
    // ワープの通行チェック。通れるなら true
    async guard(name) {
      const f = flags();
      if (name === 'start') {
        if (f.starter) return true;
        await say('ミオ博士が まっている!\nまずは 星読堂へ いこう。');
        return false;
      }
      if (name === 'hall') {
        if (f.shard) {
          if (!f.hallOpen) { f.hallOpen = true; A().sfx('glow'); await say('ほしのかけらが とびらに ひびきあう…\nとびらが しずかに ひらいた!'); }
          return true;
        }
        await say('とびらは かたく とじている。\nほしのかけらを もつ ものだけが ひらけるらしい…');
        return false;
      }
      return true;
    },
    async intro() {
      await world.run(async () => {
        await say(['ふしぎな ゆめを みた。', 'ほしあかりの なかで だれかが {name}を よんでいる…', 'めを さますと いつもの わが家の あさだった。']);
      });
    },
    giveMon, STARTERS
  };

  SM.newState = (name, look) => ({
    name, look: look || 'hero', map: 'house', x: 3, y: 3, dir: 'down',
    party: [], box: [], bag: {}, money: 300, flags: {}, seen: {}, caught: {}, steps: 0
  });
})(globalThis.SM = globalThis.SM || {});
