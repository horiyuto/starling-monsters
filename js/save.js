(function (SM) {
  'use strict';
  // セーブ：localStorage に JSON で保存。こわれたデータは「セーブなし」として扱う。
  const KEY = 'starling-monsters:v1', CFG = 'starling-monsters:settings';
  const store = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
  const num = (v, d) => (Number.isFinite(v) ? v : d);

  function cleanMon(m) {
    if (!m || !SM.byId(m.sp)) return null;
    const lv = SM.clamp(Math.floor(num(m.lv, 1)), 1, SM.MAXLV);
    const out = SM.newMon(m.sp, lv);
    out.exp = Math.max(0, Math.floor(num(m.exp, 0)));
    if (Array.isArray(m.iv) && m.iv.length === 4) out.iv = m.iv.map(v => SM.clamp(Math.floor(num(v, 0)), 0, 3));
    if (Array.isArray(m.mv) && m.mv.length) {
      const mv = m.mv.filter(q => q && SM.MOVES[q.id]).slice(0, 4).map(q => ({ id: q.id, pp: SM.clamp(Math.floor(num(q.pp, 0)), 0, SM.MOVES[q.id].pp) }));
      if (mv.length) out.mv = mv;
    }
    out.hp = SM.clamp(Math.floor(num(m.hp, SM.maxHp(out))), 0, SM.maxHp(out));
    out.st = m.st || null;
    out.slp = num(m.slp, 0);
    return out;
  }

  function sanitize(d) {
    if (!d || typeof d !== 'object' || d.v !== 1) return null;
    const s = SM.newState(String(d.name || 'ソラ').slice(0, 6), SM.LOOKS[d.look] ? d.look : 'hero');
    s.party = (d.party || []).map(cleanMon).filter(Boolean).slice(0, 6);
    if (!s.party.length) return null;
    s.box = (d.box || []).map(cleanMon).filter(Boolean).slice(0, 200);
    for (const k in (d.bag || {})) if (SM.ITEMS[k] && d.bag[k] > 0) s.bag[k] = Math.min(99, Math.floor(d.bag[k]));
    s.money = Math.max(0, Math.floor(num(d.money, 0)));
    s.flags = d.flags && typeof d.flags === 'object' ? d.flags : {};
    s.seen = d.seen && typeof d.seen === 'object' ? d.seen : {};
    s.caught = d.caught && typeof d.caught === 'object' ? d.caught : {};
    s.steps = Math.max(0, Math.floor(num(d.steps, 0)));
    const mp = SM.MAPS[d.map];
    if (mp && Number.isInteger(d.x) && Number.isInteger(d.y) && d.x >= 0 && d.y >= 0 && d.x < mp.w && d.y < mp.h) {
      s.map = d.map; s.x = d.x; s.y = d.y; s.dir = ['up', 'down', 'left', 'right'].includes(d.dir) ? d.dir : 'down';
    } else { s.map = 'house'; s.x = 3; s.y = 3; s.dir = 'down'; }
    return s;
  }

  SM.save = {
    exists() { const ls = store(); try { return !!(ls && sanitize(JSON.parse(ls.getItem(KEY)))); } catch (e) { return false; } },
    save() {
      const ls = store(), s = SM.state;
      if (!ls || !s) return false;
      try {
        ls.setItem(KEY, JSON.stringify({
          v: 1, name: s.name, look: s.look, map: s.map, x: s.x, y: s.y, dir: s.dir,
          party: s.party, box: s.box, bag: s.bag, money: s.money, flags: s.flags, seen: s.seen, caught: s.caught, steps: s.steps
        }));
        return true;
      } catch (e) { return false; }
    },
    load() { const ls = store(); try { return ls ? sanitize(JSON.parse(ls.getItem(KEY))) : null; } catch (e) { return null; } },
    clear() { const ls = store(); try { if (ls) ls.removeItem(KEY); } catch (e) { /* noop */ } },
    saveSettings() {
      const ls = store();
      try { if (ls) ls.setItem(CFG, JSON.stringify({ speed: SM.cfg.speed, bgm: SM.cfg.bgm, sfx: SM.cfg.sfx })); } catch (e) { /* noop */ }
    },
    loadSettings() {
      const ls = store();
      try {
        const d = ls && JSON.parse(ls.getItem(CFG));
        if (!d) return;
        if ([1, 2, 3].includes(d.speed)) SM.cfg.speed = d.speed;
        if (typeof d.bgm === 'boolean') SM.cfg.bgm = d.bgm;
        if (typeof d.sfx === 'boolean') SM.cfg.sfx = d.sfx;
      } catch (e) { /* noop */ }
    }
  };
})(globalThis.SM = globalThis.SM || {});
