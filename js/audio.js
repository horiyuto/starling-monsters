(function (SM) {
  'use strict';
  // BGMは書き下ろしのステレオ音源。鳴き声・効果音・ジングルはWeb Audioで合成する。
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = s => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const QUAL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10] };
  const chord = s => { const m = /^([A-G][#b]?)(m7|m|7)?$/.exec(s); return { root: midi(m[1] + '2'), iv: QUAL[m[2] || ''] }; };

  // 1小節の秒数と和音。前後に同じ演奏を巻き込んだ余白があり、圧縮時の端を再生しない。
  const HANDLE = 0.24;
  const score = (bar, names) => ({ bar, chords: names.split(' ').map(chord) });
  const SCORES = {
    lanterns: score(1.8, 'G D Em C Am D G D7 G Bm C G Am B7 Em D7 C G Am Bm C G Am D7'),
    sunpath: score(1.25, 'D Bm G A F#m Bm Em A7 D Bm G A Bm G A7 D Bm F#m G D Em Bm E A G A F#m Bm Em G A A7 D Bm G A F#m Bm Em A7 G D Em Bm G D A A7'),
    stardust: score(2.25, 'Em C Am B7 Em G C B7 Am D G B7 C Am B7 B7'),
    skyguard: score(1.5, 'Dm Bb Gm A7 Dm F Gm A Bb C Dm Dm Gm Bb A A7 F C Dm Bb Gm Dm Eb A Dm C Bb A Gm Bb F A7 Dm Bb C F Gm Dm Bb A7')
  };
  // 同じ組曲でも場面ごとに違う楽節から入る（先頭を0とした小節番号）。
  const CUES = {
    title: ['lanterns', 0], town: ['lanterns', 8], indoor: ['lanterns', 16],
    route1: ['sunpath', 0], route2: ['sunpath', 16], ending: ['sunpath', 32],
    cave: ['stardust', 0], battle: ['skyguard', 0], trainer: ['skyguard', 8], boss: ['skyguard', 24]
  };

  // file:// や音源を取得できない時の曲とジングル。lead は8分音符ごと（音名 / '-' 伸ばす / '.' 休符）。
  const SONGS = {
    title: { bpm: 108, wave: 'p25', bass: 'r . . . o . . .', drums: '', arp: 1,
      chords: 'C Am F G C Am F G',
      lead: 'E5 - - - G5 - C6 - | C6 - - - A5 - E5 - | F5 - A5 - C6 - - - | B5 - - - D6 - G5 - | G5 - E5 - C6 - E6 - | E6 - D6 - C6 - A5 - | A5 - C6 - F6 - E6 - | D6 - - - - - . .' },
    town: { bpm: 118, wave: 'p25', bass: 'r . o . r . o .', drums: 'k . h . s . h .', arp: 0,
      chords: 'C Am F G C Am Dm G F G Em Am F G C C',
      lead: 'E5 - G5 - E5 - C5 - | C5 - E5 - A5 - G5 E5 | A5 - C6 - A5 - F5 - | G5 - B5 - D6 - B5 G5 | E5 - G5 - C6 - B5 C6 | A5 - E5 - C5 - E5 A5 | F5 - A5 - D6 - C6 A5 | B5 - - - G5 . D5 . |' +
        'C6 - A5 - F5 - A5 C6 | D6 - B5 - G5 - B5 D6 | E6 - B5 - G5 - B5 E6 | C6 - A5 - E5 - A5 C6 | A5 - C6 - F6 - E6 C6 | D6 - B5 - G5 - B5 D6 | E6 - C6 - G5 - E5 G5 | C6 - - - . . . .' },
    indoor: { bpm: 100, wave: 'p25', bass: 'r . . . o . . .', drums: '', arp: 0,
      chords: 'F C Dm C F Bb C C',
      lead: 'A5 - - - C6 - A5 - | G5 - E5 - G5 - C6 - | A5 - F5 - A5 - D6 - | C6 - B5 - G5 - E5 - | A5 - C6 - F6 - C6 - | D6 - Bb5 - F5 - Bb5 - | C6 - E6 - G6 - E6 C6 | G5 - - - . . . .' },
    route1: { bpm: 138, wave: 'p125', bass: 'r . o . r . o .', drums: 'k . h . s . h .', arp: 0,
      chords: 'G D Em C G D C D Am Bm C D Em C D G',
      lead: 'G5 . B5 . D6 - B5 G5 | A5 - F#5 - D5 - F#5 A5 | G5 - B5 - E6 - D6 B5 | C6 - G5 - E5 - G5 C6 | B5 - G5 - D6 - B5 G5 | A5 - D6 - F#6 - E6 D6 | E6 - C6 - G5 - C6 E6 | D6 - - - A5 . . . |' +
        'A5 - C6 - E6 - C6 A5 | B5 - D6 - F#6 - D6 B5 | C6 - E6 - G6 - E6 C6 | D6 - A5 - F#5 - A5 D6 | E6 - B5 - G5 - B5 E6 | C6 - G5 - E5 - G5 C6 | A5 - D6 - F#6 - E6 D6 | G5 - - - . . . .' },
    route2: { bpm: 112, wave: 'p25', bass: 'r . . o r . . o', drums: 'k . . . s . . .', arp: 1,
      chords: 'D Bm G A D Bm G A',
      lead: 'F#5 - A5 - D6 - C#6 A5 | B5 - F#5 - D5 - F#5 B5 | B5 - D6 - G6 - F#6 D6 | E6 - C#6 - A5 - C#6 E6 | F#6 - D6 - A5 - D6 F#6 | D6 - B5 - F#5 - B5 D6 | B5 - G5 - E5 - G5 B5 | A5 - - - E5 . . .' },
    cave: { bpm: 96, wave: 'p25', bass: 'r - - - o - - -', drums: 'k . . . . . h .', arp: 1,
      chords: 'Am Am F E Am Am Dm E',
      lead: 'A4 - - - C5 - E5 - | A5 - - - G5 - E5 - | F5 - - - A5 - C6 - | B5 - - - G#5 - E5 - | A4 - C5 - E5 - A5 - | C6 - B5 - A5 - E5 - | D5 - F5 - A5 - D6 - | E6 - - - B5 - G#5 -' },
    battle: { bpm: 164, wave: 'p125', bass: 'r r o r r r o r', drums: 'k h s h k k s h', arp: 1,
      chords: 'Am G F E Am Dm F E',
      lead: 'A5 A5 . A5 C6 - E6 - | D6 D6 . D6 B5 - G5 - | C6 C6 . C6 A5 - F5 - | B5 - G#5 - E5 - G#5 B5 | A5 A5 . A5 C6 - E6 - | D6 - F6 - A6 - F6 D6 | C6 - A5 - F5 - A5 C6 | B5 - - - G#5 . E5 .' },
    trainer: { bpm: 172, wave: 'p125', bass: 'r r o r r r o r', drums: 'k h s h k k s h', arp: 1,
      chords: 'Dm C Bb A Dm Gm A A',
      lead: 'D5 D5 F5 A5 D6 - C6 A5 | C6 C6 E6 - G6 - E6 C6 | Bb5 Bb5 D6 - F6 - D6 Bb5 | A5 - C#6 - E6 - C#6 A5 | D6 - A5 - F5 - A5 D6 | G5 - Bb5 - D6 - Bb5 G5 | A5 A5 C#6 E6 A6 - E6 C#6 | A5 - - - . . . .' },
    boss: { bpm: 176, wave: 'p25', bass: 'r r o r r r o r', drums: 'k h s h k k s s', arp: 1,
      chords: 'Em C D B7 Em C Am B7',
      lead: 'E5 E5 G5 B5 E6 - D6 B5 | C6 C6 E6 - G6 - E6 C6 | D6 D6 F#6 - A6 - F#6 D6 | D#6 - F#6 - B5 - D#6 F#6 | G6 - E6 - B5 - G5 B5 | E6 - C6 - G5 - C6 E6 | A5 C6 E6 A6 - E6 C6 A5 | B5 - - - F#5 . . .' },
    ending: { bpm: 108, wave: 'p25', bass: 'r . . . o . . .', drums: '', arp: 1,
      chords: 'C G Am Em F C F G',
      lead: 'G5 - E5 - G5 - C6 - | B5 - G5 - D6 - B5 - | C6 - E6 - A5 - C6 - | B5 - G5 - E5 - G5 B5 | A5 - C6 - F6 - E6 C6 | E6 - G5 - C6 - E6 - | F6 - E6 - D6 - C6 A5 | B5 - - - D6 - - .' },
    // ジングル（効果音側で鳴らし、終わったら元の曲に戻る）
    victory: { bpm: 190, wave: 'p50', bass: 'r . o . r . o .', drums: 'k . s . k k s .', arp: 0, once: 1, sfx: 1,
      chords: 'C F G C', lead: 'G5 G5 G5 . C6 - - . | A5 - C6 - F6 - - . | D6 - B5 - G5 - D6 - | C6 - - - - - . .' },
    levelup: { bpm: 210, wave: 'p50', bass: 'r . o . r . o .', drums: '', arp: 0, once: 1, sfx: 1,
      chords: 'C C', lead: 'E5 G5 C6 E6 - . C6 E6 | G6 - - - - - . .' },
    heal: { bpm: 150, wave: 'p25', bass: 'r . . . . . . .', drums: '', arp: 0, once: 1, sfx: 1,
      chords: 'C G', lead: 'C5 - E5 - G5 - C6 - | E6 - D6 - C6 - - .' },
    caught: { bpm: 220, wave: 'p50', bass: 'r . o . r . o .', drums: 'k . s . k k s .', arp: 0, once: 1, sfx: 1,
      chords: 'C F G C', lead: 'C5 E5 G5 C6 - . G5 C6 | A5 - F5 A5 C6 - - . | B5 - G5 B5 D6 - F6 - | E6 - - - C6 - - .' },
    evolved: { bpm: 200, wave: 'p50', bass: 'r o r o r o r o', drums: 'k h s h k h s h', arp: 1, once: 1, sfx: 1,
      chords: 'F G Em Am F G C C', lead: 'A5 - C6 - F6 - E6 - | D6 - B5 - G5 - B5 - | E6 - - - B5 - G5 - | A5 - C6 - E6 - - - | F6 - E6 - C6 - A5 - | B5 - D6 - G6 - - - | E6 - - - - - - - | C7 - - - . . . .' },
    blackout: { bpm: 100, wave: 'p25', bass: 'r - - - f - - -', drums: '', arp: 0, once: 1, sfx: 1,
      chords: 'F Bb C F', lead: 'A5 - G5 - F5 - C5 - | D5 - F5 - Bb5 - A5 - | G5 - E5 - C5 - E5 - | F5 - - - - - . .' },
    badge: { bpm: 180, wave: 'p50', bass: 'r . o . r . o .', drums: 'k . s . k s s s', arp: 1, once: 1, sfx: 1,
      chords: 'G C D G', lead: 'G5 G5 G5 . B5 - - . | C6 - E6 - G6 - - . | F#6 - E6 - D6 - A5 - | G6 - - - - - . .' }
  };

  function parse(song) {
    const toks = song.lead.replace(/\|/g, ' ').trim().split(/\s+/);
    const lead = [];
    toks.forEach((t, i) => {
      if (t === '-') { const l = lead[lead.length - 1]; if (l && l.end === i) { l.len++; l.end++; } return; }
      if (t === '.') return;
      lead.push({ step: i, n: midi(t), len: 1, end: i + 1 });
    });
    const steps = toks.length, bars = Math.ceil(steps / 8);
    const chords = song.chords.split(/\s+/).map(chord);
    const bp = song.bass.split(/\s+/), dp = song.drums ? song.drums.split(/\s+/) : [];
    const bass = [], arp = [], drums = [];
    for (let b = 0; b < bars; b++) {
      const c = chords[b % chords.length];
      for (let i = 0; i < 8; i++) {
        const s = b * 8 + i, t = bp[i];
        if (t && t !== '.' && t !== '-') {
          let len = 1; while (bp[i + len] === '-') len++;
          const n = c.root + (t === 'o' ? 12 : t === 'f' ? 7 : t === 't' ? c.iv[1] : 0) + (c.root < 43 ? 12 : 0);
          bass.push({ step: s, n, len });
        }
        if (song.arp) arp.push({ step: s, n: c.root + 36 + c.iv[i % c.iv.length] + (i % 6 >= 3 ? 12 : 0), len: 1 });
        if (dp[i] && dp[i] !== '.') drums.push({ step: s, d: dp[i] });
      }
    }
    const at = a => { const m = new Map(); for (const e of a) { if (!m.has(e.step)) m.set(e.step, []); m.get(e.step).push(e); } return m; };
    return { steps, chords, lead: at(lead), bass: at(bass), arp: at(arp), drums: at(drums) };
  }

  // ---- 鳴き声：いきものごとの 手づくり合成 ----
  // 体型で 音色と ふしを きめ、大きさ(s)で 高さを、番号で こまかな ちがいを つける。すべてオリジナル。
  function seeded(id) {
    let a = (Math.imul(id + 1, 2654435761) + 0x9e3779b9) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 返り値: { dur, segs: [{wave,f0,f1,t,dur,vol,vib?:[Hz,深さ]} | {noise:true,t,dur,vol,freq,q,type}] }
  function cryDef(id) {
    const L = SM.byId(id).look, r = seeded(id), s = L.s || 1;
    const f = 560 / Math.pow(s, 1.15) * (0.82 + r() * 0.4);
    const up = r() < 0.5 ? 1 : -1, n = 1 + Math.floor(r() * 2), v = 0.9 + r() * 0.25;
    const segs = [];
    const T = (wave, f0, f1, t, dur, vol, vib) => segs.push({ wave, f0: Math.round(f0), f1: Math.round(f1), t, dur, vol, vib: vib || null });
    const Nz = (t, dur, vol, freq, q, type) => segs.push({ noise: true, t, dur, vol, freq, q, type: type || 'bandpass' });
    switch (L.b) {
      case 'beast':
        for (let i = 0; i < n + 1; i++) { T('p25', f * (1 + 0.1 * i) * (up > 0 ? 1.1 : 1.6), f * (up > 0 ? 1.7 : 0.95), i * 0.12, 0.09 * v, 0.11); T('triangle', f * 0.5, f * 0.5 * (up > 0 ? 1.3 : 0.8), i * 0.12, 0.09 * v, 0.1); }
        break;
      case 'round':
        T('triangle', f * 0.8, f * 1.25, 0, 0.1 * v, 0.17); T('sine', f * 1.05, f * 0.7, 0.12, 0.15 * v, 0.17); Nz(0.1, 0.08, 0.05, 3200, 0.6, 'highpass');
        break;
      case 'bug':
        T('sawtooth', f * 1.3, f * 1.3 * (up > 0 ? 1.15 : 0.9), 0, 0.22 * v, 0.045, [38, 0.08]); T('square', f * 2.6, f * 2.6, 0, 0.22 * v, 0.02, [41, 0.05]); Nz(0, 0.2, 0.04, 4200, 1.2);
        break;
      case 'rock':
        T('sawtooth', f * 0.34, f * 0.24, 0, 0.3 * v, 0.07, [17, 0.05]); T('triangle', f * 0.17, f * 0.12, 0, 0.3 * v, 0.2); Nz(0, 0.26, 0.16, 380, 0.8, 'lowpass');
        break;
      case 'bird':
        for (let i = 0; i < n + 2; i++) T('p125', f * (1.9 + 0.2 * (i % 2)) * (1 + 0.08 * up * i), f * 2.5 * (1 + 0.08 * up * i), i * 0.085, 0.07 * v, 0.09, [24, 0.05]);
        break;
      case 'jelly':
        T('sine', f * 1.0, f * 1.1, 0, 0.36 * v, 0.14, [7, 0.12]); T('sine', f * 1.5, f * 1.65, 0.06, 0.3 * v, 0.07, [9, 0.1]);
        break;
      case 'shell':
        Nz(0, 0.03, 0.2, 1900, 1.2); T('p50', f * 1.2, f * 0.5, 0, 0.07, 0.13); Nz(0.12, 0.03, 0.18, 2400, 1.2); T('p50', f * 1.6, f * 0.7, 0.12, 0.07, 0.11);
        break;
      case 'worm':
        T('triangle', f * 0.72, f * 0.55, 0, 0.3 * v, 0.16, [12, 0.18]); T('p25', f * 1.44, f * 1.1, 0.04, 0.22 * v, 0.04, [14, 0.14]);
        break;
      case 'wisp':
        T('sine', f * 1.2, f * 1.55, 0, 0.45 * v, 0.1, [5, 0.1]); T('sine', f * 1.8, f * 2.3, 0.05, 0.4 * v, 0.06, [6, 0.1]);
        break;
      case 'snow':
        T('triangle', f * 1.0, f * 0.95, 0, 0.12 * v, 0.15); T('p50', f * 2, f * 1.9, 0, 0.12 * v, 0.025); T('triangle', f * 0.75, f * 0.7, 0.15, 0.17 * v, 0.15); T('p50', f * 1.5, f * 1.4, 0.15, 0.17 * v, 0.025);
        break;
      case 'drop':
        for (let i = 0; i < n + 1; i++) T('sine', f * 0.8 * (1 + 0.25 * i), f * 1.9 * (1 + 0.25 * i), i * 0.1, 0.08 * v, 0.14);
        break;
      case 'shroom':
        Nz(0, 0.12, 0.09, 1500, 0.5, 'lowpass'); T('triangle', f * 0.6, f * 0.9, 0.02, 0.15 * v, 0.14); Nz(0.17, 0.1, 0.07, 1100, 0.5, 'lowpass'); T('triangle', f * 0.8, f * 0.55, 0.19, 0.14 * v, 0.12);
        break;
      case 'sheep':
        T('sawtooth', f * 0.9, f * 0.82, 0, 0.3 * v, 0.06, [28, 0.1]); T('triangle', f * 0.45, f * 0.41, 0, 0.3 * v, 0.1, [28, 0.08]);
        break;
      case 'serp':
        Nz(0, 0.32, 0.11, 5200, 0.7, 'highpass'); T('p25', f * 0.6, f * 1.2, 0.04, 0.22 * v, 0.08, [10, 0.08]);
        break;
      default:
        T('p25', f, f * 1.4, 0, 0.14 * v, 0.12);
    }
    let dur = 0; for (const x of segs) dur = Math.max(dur, x.t + x.dur);
    return { dur, segs };
  }
  SM.cryDef = cryDef;

  class Audio {
    constructor() {
      this.ctx = null; this.sfxOn = true; this.bgmOn = true;
      this.want = null; this.cur = null; this.jingle = null; this.parsed = {};
      this.last = {}; this.paused = false; this.milestoneBus = null;
      this.buffers = new Map(); this.positions = {};
    }
    get ready() { return !!this.ctx; }
    unlock() {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC || this.paused) return;
      if (!this.ctx) {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 未対応 */ }
        const c = this.ctx = new AC();
        this.out = c.createDynamicsCompressor(); this.out.threshold.value = -12; this.out.ratio.value = 4; this.out.connect(c.destination);
        this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(this.out);
        this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxOn ? 0.8 : 0; this.sfxBus.connect(this.master);
        this.bgmBus = c.createGain(); this.bgmBus.gain.value = this.bgmOn ? 0.42 : 0; this.bgmBus.connect(this.master);
        this.bgmMix = c.createGain(); this.bgmMix.connect(this.bgmBus);
        this.waves = {};
        for (const [k, d] of [['p125', 0.125], ['p25', 0.25], ['p50', 0.5]]) {
          const N = 32, re = new Float32Array(N), im = new Float32Array(N);
          for (let n = 1; n < N; n++) re[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * d);
          this.waves[k] = c.createPeriodicWave(re, im);
        }
        const len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.timer = setInterval(() => this.tick(), 25);
        if (this.want) this.start(this.want);
      }
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.resume();
    }
    suspend() {
      this.paused = true;
      this.cancelMilestone();
      if (this.ctx && this.ctx.state !== 'closed') this.ctx.suspend().catch(e => console.warn('音声の一時停止に失敗', e));
    }
    resume() {
      this.paused = false;
      if (this.ctx && this.ctx.state !== 'closed') this.ctx.resume().catch(e => console.warn('音声の再開に失敗', e));
    }
    setSfx(on) {
      this.sfxOn = on;
      if (!on) this.cancelMilestone();
      if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.02);
    }
    setBgm(on) {
      this.bgmOn = on;
      if (!this.ctx) return;
      this.bgmBus.gain.setTargetAtTime(on ? 0.42 : 0, this.ctx.currentTime, 0.02);
      if (on && !this.cur && !this.jingle) this.start(this.want);
    }

    // ---- 発音の部品 ----
    osc(wave, f0, f1, t0, dur, vol, bus, curve) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      if (this.waves[wave]) o.setPeriodicWave(this.waves[wave]); else o.type = wave;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
      if (curve === 'hold') { g.gain.setValueAtTime(vol, t0 + dur * 0.8); g.gain.linearRampToValueAtTime(0, t0 + dur); }
      else g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(bus || this.sfxBus); o.start(t0); o.stop(t0 + dur + 0.02);
      return o;
    }
    noise(t0, dur, vol, freq, q, bus, type) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf; s.loop = true;
      f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
      g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      s.connect(f); f.connect(g); g.connect(bus || this.sfxBus);
      s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
    }
    seq(wave, notes, step, vol, t0, dur) {
      notes.forEach((n, i) => { if (n != null) this.osc(wave, hz(typeof n === 'string' ? midi(n) : n), 0, t0 + i * step, dur || step * 0.95, vol, null, 'hold'); });
    }
    gate(k, s) { const t = this.ctx.currentTime; if (t - (this.last[k] || 0) < s) return false; this.last[k] = t; return true; }

    // ---- 鳴き声 ----
    voice(sg, t0) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), d = sg.dur;
      o.type = sg.wave;
      o.frequency.setValueAtTime(sg.f0, t0);
      if (sg.f1 && sg.f1 !== sg.f0) o.frequency.exponentialRampToValueAtTime(sg.f1, t0 + d);
      if (sg.vib) {
        const l = c.createOscillator(), lg = c.createGain();
        l.frequency.value = sg.vib[0]; lg.gain.value = sg.f0 * sg.vib[1];
        l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + d + 0.02);
      }
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(sg.vol, t0 + 0.01);
      g.gain.setValueAtTime(sg.vol, t0 + d * 0.5); g.gain.exponentialRampToValueAtTime(0.0008, t0 + d);
      o.connect(g); g.connect(this.sfxBus); o.start(t0); o.stop(t0 + d + 0.02);
    }
    // いきものの 鳴き声を 鳴らす。返り値は 長さ(秒)。音が出せない時は 0
    cry(id) {
      if (!this.ctx || this.paused || this.ctx.state !== 'running') return 0;
      try {
        const def = cryDef(id), t0 = this.ctx.currentTime + 0.01;
        for (const sg of def.segs) {
          if (sg.noise) this.noise(t0 + sg.t, sg.dur, sg.vol, sg.freq, sg.q, null, sg.type);
          else this.voice(sg, t0 + sg.t);
        }
        return def.dur;
      } catch (e) { return 0; }
    }

    // ---- イベント → 効果音 ----
    sfx(e, d = {}) {
      if (!this.ctx || this.paused || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + 0.005;
      switch (e) {
        case 'move': this.osc('p25', 880, 0, t, 0.03, 0.07); break;
        case 'ok': this.seq('p25', ['C6', 'G6'], 0.04, 0.1, t); break;
        case 'cancel': this.seq('p25', ['G5', 'C5'], 0.05, 0.1, t); break;
        case 'text': if (this.gate('text', 0.045)) this.osc('p125', 1500, 0, t, 0.015, 0.035); break;
        case 'bump': if (this.gate('bump', 0.2)) this.osc('triangle', 120, 80, t, 0.06, 0.2); break;
        case 'door': this.seq('p25', ['E5', 'A5', 'E6'], 0.05, 0.1, t); this.noise(t, 0.12, 0.08, 1200, 0.8); break;
        case 'alert': this.seq('p50', ['E6', 'E6'], 0.07, 0.12, t); break;
        case 'launch': {
          const pitch = [330, 494, 660, 165, 440, 247, 554][d.type];
          this.osc('triangle', pitch, pitch * 2, t, 0.12, 0.14);
          this.osc('p25', pitch * 1.5, pitch * 3, t + 0.06, 0.1, 0.045);
          break;
        }
        case 'encounter': this.osc('p25', 200, 1800, t, 0.4, 0.1); this.osc('p125', 400, 3200, t + 0.05, 0.35, 0.06); this.noise(t, 0.4, 0.1, 1200, 0.5); break;
        case 'hit': this.noise(t, 0.08, 0.28, 1500, 0.9); this.osc('p50', 260, 110, t, 0.08, 0.14); break;
        case 'super': this.noise(t, 0.14, 0.38, 900, 0.7); this.osc('p50', 420, 90, t, 0.16, 0.18); this.osc('p25', 840, 180, t + 0.04, 0.14, 0.1); break;
        case 'weak': this.noise(t, 0.06, 0.1, 700, 1); this.osc('p25', 200, 150, t, 0.07, 0.07); break;
        case 'crit': this.noise(t, 0.18, 0.42, 1100, 0.6); this.osc('p125', 1200, 200, t, 0.18, 0.18); break;
        case 'miss': this.osc('p25', 700, 300, t, 0.14, 0.08); break;
        case 'faint': this.osc('p25', 520, 60, t, 0.7, 0.14); this.osc('triangle', 260, 40, t, 0.7, 0.25); break;
        case 'buff': this.seq('p125', ['C6', 'E6', 'G6'], 0.04, 0.09, t); break;
        case 'debuff': this.seq('p125', ['G5', 'E5', 'C5'], 0.045, 0.1, t); break;
        case 'sleep': this.seq('p25', ['E5', 'D5', 'C5', 'B4'], 0.09, 0.09, t); break;
        case 'burn': this.noise(t, 0.25, 0.14, 2600, 0.8); this.osc('p125', 300, 600, t, 0.2, 0.07); break;
        case 'heal': this.seq('p125', ['C6', 'E6', 'G6', 'C7', 'G6', 'C7'], 0.05, 0.09, t); break;
        case 'hpTick': if (this.gate('hpTick', 0.035)) this.osc('p50', 900, 0, t, 0.015, 0.04); break;
        case 'throw': this.osc('p25', 300, 1500, t, 0.3, 0.09); break;
        case 'land': this.noise(t, 0.06, 0.15, 500, 1); this.osc('triangle', 200, 120, t, 0.06, 0.2); break;
        case 'wobble': this.osc('p50', 330, 220, t, 0.09, 0.13); this.osc('triangle', 165, 110, t, 0.09, 0.2); break;
        case 'break': this.noise(t, 0.15, 0.3, 2200, 0.8); this.seq('p25', ['G5', 'D5'], 0.06, 0.12, t); break;
        case 'catchOk': this.seq('p125', ['C6', 'E6', 'G6', 'C7'], 0.045, 0.1, t); break;
        case 'run': this.noise(t, 0.3, 0.14, 800, 0.5); this.osc('p25', 700, 160, t, 0.3, 0.07); break;
        case 'item': this.seq('p125', ['E6', 'G6', 'C7'], 0.05, 0.1, t); break;
        case 'buy': this.seq('p50', ['B5', 'E6'], 0.06, 0.1, t); break;
        case 'learn': this.seq('p25', ['C6', 'E6', 'G6', 'E6', 'G6', 'C7'], 0.06, 0.1, t); break;
        case 'save': this.seq('p125', ['G6', 'E6', 'G6', 'C7'], 0.06, 0.11, t); break;
        case 'glow': this.seq('p125', ['A5', 'C#6', 'E6', 'A6', 'E6', 'A6'], 0.08, 0.09, t); break;
        case 'evolve': for (let i = 0; i < 24; i++) this.osc('p125', hz(72 + (i % 8) * 2 + Math.floor(i / 8) * 5), 0, t + i * 0.13, 0.1, 0.07, null, 'hold'); break;
        case 'victory': this.jingleOnce('victory'); break;
        case 'levelup': this.jingleOnce('levelup'); break;
        case 'heal2': this.jingleOnce('heal'); break;
        case 'caught': this.jingleOnce('caught'); break;
        case 'evolved': this.jingleOnce('evolved'); break;
        case 'blackout': this.jingleOnce('blackout'); break;
        case 'badge': this.jingleOnce('badge'); break;
      }
    }

    // 流れている曲の和音で 短い鈴を鳴らす。曲は止めず、鈴の間だけ音量を下げる。
    playMilestone() {
      const c = this.ctx;
      if (!c || this.paused || c.state !== 'running' || !this.sfxOn || this.jingle || this.milestoneBus) return;
      const bus = this.milestoneBus = c.createGain();
      bus.connect(this.sfxBus);
      const s = this.cur;
      const { root, iv } = s?.source ? s.score.chords[Math.floor(this.position(s) / s.score.bar)]
        : s?.p ? s.p.chords[Math.floor(Math.max(0, s.step - 1) / 8) % s.p.chords.length] : chord('C');
      const t = c.currentTime + 0.015;
      const pitch = root + 36;
      this.osc('triangle', hz(pitch), 0, t, 0.24, 0.17, bus);
      this.osc('triangle', hz(pitch + iv[1]), 0, t + 0.095, 0.26, 0.15, bus);
      this.osc('sine', hz(pitch + 7), 0, t + 0.19, 0.36, 0.17, bus);
      const end = this.osc('triangle', hz(pitch + 12), 0, t + 0.26, 0.36, 0.16, bus);
      end.onended = () => {
        bus.disconnect();
        if (this.milestoneBus === bus) this.milestoneBus = null;
      };
      this.bgmMix.gain.setTargetAtTime(0.35, c.currentTime, 0.025);
      this.bgmMix.gain.setTargetAtTime(1, t + 0.43, 0.08);
    }
    cancelMilestone() {
      const bus = this.milestoneBus;
      if (!bus) return;
      this.milestoneBus = null;
      // 予約済みの音も切る。タブ復帰やミュート解除で鳴り直さないようにする。
      bus.disconnect();
      const t = this.ctx.currentTime, gain = this.bgmMix.gain;
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(1, t, 0.025);
    }

    // ---- BGMシーケンサ ----
    music(name) {
      if (this.want === name) return;
      this.cancelMilestone();
      this.want = name;
      if (!this.ctx) return;
      if (this.jingle) return; // ジングル後に want を流す
      this.start(name);
    }
    async loadScore(key) {
      const response = await fetch('music/' + key + '.mp3', { mode: 'same-origin', redirect: 'error' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      const { bar, chords } = SCORES[key];
      if (buffer.duration < HANDLE + bar * chords.length) throw new Error('曲が途中で切れています');
      return buffer;
    }
    prepare(name) {
      if (!this.ctx || !this.bgmOn || !CUES[name] || location.protocol === 'file:') return null;
      // 暗転・遭遇演出の間に先読みし、展開した音源は直近2曲だけ保持する。
      const [key] = CUES[name];
      const pending = this.buffers.get(key) || this.loadScore(key).catch(e => {
        console.warn(`${key} の音源を読み込めないため、合成曲を使います`, e);
        return null;
      });
      this.buffers.delete(key);
      this.buffers.set(key, pending);
      if (this.buffers.size > 2) this.buffers.delete(this.buffers.keys().next().value);
      return pending;
    }
    position(s) {
      return (s.offset + this.ctx.currentTime - s.t) % (s.score.bar * s.score.chords.length);
    }
    fadeOut() {
      const s = this.cur;
      if (!s) return;
      this.cur = null;
      const t = this.ctx.currentTime;
      s.bus.gain.setTargetAtTime(0, t, 0.035);
      if (s.source) {
        if (s.key !== 'skyguard') this.positions[s.name] = this.position(s);
        s.source.stop(t + 0.18);
      }
    }
    async start(name) {
      this.fadeOut();
      if (!name || !CUES[name] || !this.bgmOn) return;
      const c = this.ctx, [key, first] = CUES[name];
      const s = this.cur = { name, key, score: SCORES[key], bus: c.createGain() };
      s.bus.connect(this.bgmMix);
      const buffer = await this.prepare(name);
      // デコード中に別のマップ、戦闘、ジングルに移った場合は鳴らさない。
      if (this.cur !== s) return;
      if (buffer) {
        const source = s.source = c.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = HANDLE;
        source.loopEnd = HANDLE + s.score.bar * s.score.chords.length;
        source.connect(s.bus);
        source.onended = () => s.bus.disconnect();
        s.offset = this.positions[name] ?? first * s.score.bar;
        s.t = c.currentTime;
        s.bus.gain.value = 0;
        s.bus.gain.setTargetAtTime(1, s.t, 0.025);
        source.start(s.t, HANDLE + s.offset);
        return;
      }
      this.buffers.delete(key);
      s.song = SONGS[name];
      s.p = this.parsed[name] || (this.parsed[name] = parse(s.song));
      s.step = 0; s.t = c.currentTime + 0.06;
    }
    stop() { this.cancelMilestone(); this.want = null; this.fadeOut(); this.jingle = null; }
    jingleOnce(name) {
      if (!this.ctx || this.paused) return;
      this.cancelMilestone();
      const p = this.parsed[name] || (this.parsed[name] = parse(SONGS[name]));
      this.jingle = { name, song: SONGS[name], p, step: 0, t: this.ctx.currentTime + 0.03 };
      this.fadeOut();
    }
    tick() {
      if (!this.ctx || this.paused || this.ctx.state !== 'running') return;
      const ahead = this.ctx.currentTime + 0.12;
      if (this.jingle) {
        if (this.play(this.jingle, ahead, this.sfxBus)) { this.jingle = null; if (this.want) this.start(this.want); }
        return;
      }
      if (this.cur?.p) this.play(this.cur, ahead, this.cur.bus);
    }
    play(s, ahead, bus) {
      const dt = 60 / s.song.bpm / 2;
      if (s.t < this.ctx.currentTime - 0.25) s.t = this.ctx.currentTime + 0.02; // 中断後の追いつき防止
      while (s.t < ahead) {
        if (s.step >= s.p.steps) { if (s.song.once) return true; s.step = 0; }
        const i = s.step, t = s.t;
        for (const e of s.p.lead.get(i) || []) this.osc(s.song.wave, hz(e.n), 0, t, e.len * dt * 0.92, 0.11, bus, 'hold');
        for (const e of s.p.bass.get(i) || []) this.osc('triangle', hz(e.n), 0, t, e.len * dt * 0.85, 0.3, bus, 'hold');
        for (const e of s.p.arp.get(i) || []) this.osc('p50', hz(e.n), 0, t, dt * 0.5, 0.035, bus);
        for (const e of s.p.drums.get(i) || []) {
          if (e.d === 'k') { this.osc('triangle', 160, 45, t, 0.1, 0.45, bus); }
          else if (e.d === 's') this.noise(t, 0.09, 0.16, 1800, 0.8, bus);
          else this.noise(t, 0.03, 0.07, 7000, 1, bus, 'highpass');
        }
        s.step++; s.t += dt;
      }
      return false;
    }
  }
  SM.SONGS = SONGS;
  SM.parseSong = parse;
  SM.Audio = Audio;
  SM.audio = new Audio();
})(globalThis.SM = globalThis.SM || {});
