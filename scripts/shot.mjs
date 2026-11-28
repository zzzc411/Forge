/**
 * 界面截图脚本。
 * 使用 Chrome DevTools Protocol（通过 Node 内置 WebSocket）驱动 headless Chrome，
 * 不依赖 puppeteer/playwright。
 *
 * 用法：node scripts/shot.mjs [--out docs/design]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'docs/design');
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.error('找不到 Chrome / Edge，请手动截图。');
  process.exit(1);
}

const API_PORT = 4200;
const WEB_PORT = 5200;
const CDP_PORT = 9333;

const procs = [];
function start(args, cwd, env = {}) {
  const p = spawn(args[0], args.slice(1), {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  p.stdout.on('data', () => {});
  p.stderr.on('data', () => {});
  procs.push(p);
  return p;
}
function stopAll() {
  for (const p of procs) {
    try {
      spawn('taskkill', ['/pid', String(p.pid), '/f', '/t'], { stdio: 'ignore', windowsHide: true });
    } catch {
      /* ignore */
    }
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, t = 30000) {
  const s = Date.now();
  while (Date.now() - s < t) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return true;
    } catch {
      /* retry */
    }
    await wait(200);
  }
  return false;
}

/* ------------------------- 极简 CDP 客户端 ------------------------- */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP 超时：${method}`));
        }
      }, 30000);
    });
  }
}

async function connect() {
  const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
  const tabs = await res.json();
  const page = tabs.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.addEventListener('open', r);
    ws.addEventListener('error', j);
  });
  return new CDP(ws);
}

(async () => {
  console.log('启动后端与前端…');
  start(['node', resolve(ROOT, 'server/src/index.js')], ROOT, {
    PORT: String(API_PORT),
    FORGE_DB: resolve(ROOT, 'data/forge.db'),
  });
  if (!(await waitFor(`http://127.0.0.1:${API_PORT}/api/health`))) throw new Error('后端未启动');

  start(['node', resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(WEB_PORT)], resolve(ROOT, 'web'), {
    FORGE_API_TARGET: `http://127.0.0.1:${API_PORT}`,
  });
  if (!(await waitFor(`http://127.0.0.1:${WEB_PORT}`))) throw new Error('前端未启动');

  console.log('启动 headless Chrome…');
  start(
    [
      chrome,
      `--remote-debugging-port=${CDP_PORT}`,
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=1440,960',
      '--user-data-dir=' + resolve(ROOT, 'node_modules/.chrome-profile'),
      'about:blank',
    ],
    ROOT
  );
  if (!(await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`))) throw new Error('CDP 未就绪');

  const cdp = await connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 960,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const shots = [
    ['preview-dashboard.png', '/', 2200],
    ['preview-materials.png', '/app/materials', 2400],
    ['preview-studio.png', '/studio/materials', 2600],
    ['preview-blueprint.png', '/studio/blueprint', 2000],
    ['preview-workorders.png', '/app/work_orders', 2200],
    ['preview-services.png', '/studio/services', 2000],
  ];

  for (const [file, path, delay] of shots) {
    await cdp.send('Page.navigate', { url: `http://localhost:${WEB_PORT}${path}` });
    await wait(delay);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(resolve(OUT, file), Buffer.from(data, 'base64'));
    console.log(`  ✓ ${file}`);
  }

  console.log('\n截图完成 →', OUT);
  stopAll();
  await wait(600);
  process.exit(0);
})().catch((e) => {
  console.error('截图失败：', e.message);
  stopAll();
  process.exit(1);
});
