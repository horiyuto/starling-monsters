// 手元での確認用：起動して画面を保存するだけ。node tests/smoke.mjs [out.png]
import { serve } from './serve.mjs';
import { launch, sleep } from './cdp.mjs';
import path from 'node:path';
import os from 'node:os';

const out = process.argv[2] || path.join(os.tmpdir(), 'sm-smoke.png');
const { server, port } = await serve();
const b = await launch({ width: 420, height: 860 });
try {
  await b.mobile(390, 780);
  await b.goto(`http://127.0.0.1:${port}/index.html`);
  await sleep(1200);
  await b.screenshot(out);
  console.log('screenshot:', out);
  console.log('errors:', b.errors.length ? b.errors : 'なし');
} finally { await b.close(); server.close(); }
