// Chrome DevTools Protocol の最小ヘルパー（依存なし。Node 22+ の WebSocket を使う）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(p => p && fs.existsSync(p));

export const hasChrome = () => !!CHROME;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch(opt = {}) {
  if (!CHROME) throw new Error('Chrome が見つかりません（CHROME_PATH を指定してください）');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-chrome-'));
  const proc = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions',
    '--autoplay-policy=no-user-gesture-required', `--window-size=${opt.width || 480},${opt.height || 900}`, 'about:blank'
  ], { stdio: 'ignore' });
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    try { port = Number(fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* 待つ */ }
  }
  if (!port) { proc.kill(); throw new Error('Chrome のデバッグポートを取得できません'); }
  let list = [];
  for (let i = 0; i < 50 && !list.length; i++) {
    try { list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter(t => t.type === 'page'); } catch { /* 待つ */ }
    if (!list.length) await sleep(100);
  }
  const ws = new WebSocket(list[0].webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map(), handlers = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) for (const h of handlers) h(m.method, m.params);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const errors = [];
  handlers.push((method, p) => {
    if (method === 'Runtime.exceptionThrown') errors.push('exception: ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text));
    else if (method === 'Runtime.consoleAPICalled' && p.type === 'error') errors.push('console.error: ' + p.args.map(a => a.value ?? a.description).join(' '));
    else if (method === 'Log.entryAdded' && p.entry.level === 'error') errors.push('log: ' + p.entry.text + ' ' + (p.entry.url || ''));
  });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');

  const api = {
    send, errors,
    on: h => handlers.push(h),
    async goto(url) {
      const loaded = new Promise(res => handlers.push(m => { if (m === 'Page.loadEventFired') res(); }));
      await send('Page.navigate', { url });
      await loaded;
    },
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async key(code, down) {
      const KEY = { ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39], KeyZ: ['z', 90], KeyX: ['x', 88], Escape: ['Escape', 27], Enter: ['Enter', 13] };
      const [key, vk] = KEY[code] || [code, 0];
      await send('Input.dispatchKeyEvent', { type: down ? 'rawKeyDown' : 'keyUp', code, key, windowsVirtualKeyCode: vk });
    },
    async tap(code, hold = 40) { await api.key(code, true); await sleep(hold); await api.key(code, false); },
    async screenshot(file) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    },
    async mobile(width, height) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    },
    async close() {
      try { ws.close(); } catch { /* 無視 */ }
      proc.kill();
      await sleep(300);
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* 無視 */ }
    }
  };
  return api;
}
