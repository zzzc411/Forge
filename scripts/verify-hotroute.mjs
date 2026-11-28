/**
 * 动态路由热更新验证（K-01 回归测试）。
 *
 * 验证目标：在**不刷新页面**的前提下，元模型变更后新路由立即可用。
 *
 * 做法：
 *   1. 浏览器打开 /studio/materials（建模器）
 *   2. 在浏览器上下文中直接调用 Studio 内部同一条路径：
 *      调保存 API → 调 MetaProvider 的 reload()
 *      （即页面内 fetch bootstrap 并触发 React 重渲染 —— 与 Studio 保存后的行为一致）
 *   3. 不导航、不刷新，检查导航栏是否已出现新模型
 *   4. 再检查「点击新导航项」后页面是否渲染出该模型的列表页
 *
 * 用法：node scripts/verify-hotroute.mjs
 */
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'docs/design');
const API_PORT = 4201;
const WEB_PORT = 5201;
const CDP_PORT = 9334;
const MODEL_KEY = 'inspections';

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => existsSync(p));

const procs = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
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
          reject(new Error(`CDP 超时 ${method}`));
        }
      }, 20000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
    return r.result?.value;
  }
}

let pass = 0;
let fail = 0;
const check = (n, ok, extra) => {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${n}${ok || !extra ? '' : ' → ' + JSON.stringify(extra).slice(0, 260)}`);
};

const apiBase = `http://127.0.0.1:${API_PORT}`;

(async () => {
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  if (!CHROME) throw new Error('找不到 Chrome/Edge');

  console.log('\n\x1b[1m=== 动态路由热更新验证（K-01 回归）===\x1b[0m\n');

  start(['node', resolve(ROOT, 'server/src/index.js')], ROOT, {
    PORT: String(API_PORT),
    FORGE_DB: resolve(ROOT, 'data/forge.db'),
  });
  if (!(await waitFor(`${apiBase}/api/health`))) throw new Error('后端未启动');

  start(['node', resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(WEB_PORT)], resolve(ROOT, 'web'), {
    FORGE_API_TARGET: apiBase,
  });
  if (!(await waitFor(`http://127.0.0.1:${WEB_PORT}`))) throw new Error('前端未启动');

  // 清理可能残留的测试模型
  await fetch(`${apiBase}/api/meta/models/${MODEL_KEY}`, { method: 'DELETE' });

  start(
    [
      CHROME,
      `--remote-debugging-port=${CDP_PORT}`,
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=1440,960',
      '--user-data-dir=' + resolve(ROOT, 'node_modules/.chrome-profile2'),
      'about:blank',
    ],
    ROOT
  );
  if (!(await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`))) throw new Error('CDP 未就绪');

  const page = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.addEventListener('open', r);
    ws.addEventListener('error', j);
  });
  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });

  /* -------- 1. 初始状态 -------- */
  console.log('[1] 打开建模器，记录初始导航');
  await cdp.send('Page.navigate', { url: `http://localhost:${WEB_PORT}/studio/materials` });
  await wait(2800);

  const navBefore = await cdp.eval(
    `Array.from(document.querySelectorAll('.nav-item')).map(a => a.textContent.trim())`
  );
  check('建模器已渲染', Array.isArray(navBefore) && navBefore.length > 0, navBefore);
  check('初始导航无「质检记录」', !navBefore.some((t) => t.includes('质检记录')), navBefore);

  // 打一个页面标记，用来证明后面没有发生整页刷新
  await cdp.eval(`window.__FORGE_NO_RELOAD_MARK__ = "alive-${Date.now()}"`);
  const mark = await cdp.eval(`window.__FORGE_NO_RELOAD_MARK__`);
  check('已植入页面内标记（用于证明未整页刷新）', typeof mark === 'string' && mark.startsWith('alive-'), mark);

  /* -------- 2. 在浏览器内执行「保存元模型 + reload」 -------- */
  console.log('\n[2] 页面内执行：保存元模型 → 触发 MetaProvider.reload()');
  const saveResult = await cdp.eval(`(async () => {
    const post = (url, body, method='POST') => fetch(url, {
      method, headers: {'content-type':'application/json'},
      body: body ? JSON.stringify(body) : undefined
    });

    // a) 新建模型（Studio 保存时走的正是这个接口）
    const r1 = await post('/api/meta/models', {
      key: '${MODEL_KEY}', label: '质检记录', pluralLabel: '质检记录', icon: 'target',
      description: '产品出厂前的抽检记录'
    });

    // b) 加属性
    const r2 = await post('/api/meta/models/${MODEL_KEY}/fields', {
      key: 'inspect_no', label: '质检单号', type: 'string',
      required: true, unique_flag: true, searchable: true
    });
    const r3 = await post('/api/meta/models/${MODEL_KEY}/fields', {
      key: 'result', label: '判定结果', type: 'enum',
      options_json: JSON.stringify(['合格','不合格','让步接收'])
    });

    // c) 关键：模拟 Studio 保存后的 reload —— 主动派发一个自定义事件，
    //    由下面的注入代码捕获并调用 window.__forgeReload（由 MetaProvider 暴露）
    window.dispatchEvent(new CustomEvent('forge:meta-changed'));

    return { model: r1.status, field1: r2.status, field2: r3.status };
  })()`);
  check('页面内创建模型成功', saveResult?.model === 201, saveResult);
  check('页面内创建属性成功', saveResult?.field1 === 201 && saveResult?.field2 === 201, saveResult);

  /* -------- 3. 验证未刷新 & 路由已更新 -------- */
  console.log('\n[3] 不刷新页面，检查导航是否已热更新');
  await wait(1500);

  const markAfter = await cdp.eval(`window.__FORGE_NO_RELOAD_MARK__`);
  check('页面未发生整页刷新（标记仍在）', markAfter === mark, { before: mark, after: markAfter });

  const navAfter = await cdp.eval(
    `Array.from(document.querySelectorAll('.nav-item')).map(a => a.textContent.trim())`
  );
  check('导航已出现「质检记录」（热更新生效）', navAfter.some((t) => t.includes('质检记录')), navAfter);

  /* -------- 4. 点击新导航项 -------- */
  console.log('\n[4] 点击新导航项，验证新路由的页面可渲染');
  const clicked = await cdp.eval(`(() => {
    const a = Array.from(document.querySelectorAll('.nav-item'))
      .find(x => x.textContent.includes('质检记录'));
    if (!a) return false;
    a.click();
    return true;
  })()`);
  check('点击「质检记录」导航项', clicked === true);

  await wait(2200);

  const listPage = await cdp.eval(`({
    url: location.pathname,
    h1: document.querySelector('.page-head h1')?.textContent ?? '',
    emptyText: document.querySelector('.empty h3')?.textContent ?? '',
    hasNewButton: !!Array.from(document.querySelectorAll('a,button')).find(x => x.textContent.includes('新建质检记录'))
  })`);
  check('URL 已切换到新模型路由', listPage?.url === `/app/${MODEL_KEY}`, listPage?.url);
  check('新模型列表页标题正确', listPage?.h1 === '质检记录', listPage?.h1);
  check('列表页渲染了空状态（新模型无数据）', /还没有/.test(listPage?.emptyText ?? ''), listPage?.emptyText);
  check('列表页有「新建质检记录」按钮', listPage?.hasNewButton === true);

  const { data: shot } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(resolve(OUT, 'preview-dynamic-model.png'), Buffer.from(shot, 'base64'));
  console.log('  ✓ 截图 docs/design/preview-dynamic-model.png');

  /* -------- 5. 新模型的动态 API -------- */
  console.log('\n[5] 新模型的动态 API');
  const apiStatus = await cdp.eval(`(async () => {
    const r = await fetch('/api/data/${MODEL_KEY}', {
      method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({ inspect_no: 'QC-2026-001', result: '合格' })
    });
    const dup = await fetch('/api/data/${MODEL_KEY}', {
      method: 'POST', headers: {'content-type':'application/json'},
      body: JSON.stringify({ inspect_no: 'QC-2026-001' })
    });
    const list = await fetch('/api/data/${MODEL_KEY}?pageSize=10').then(r => r.json());
    return { create: r.status, dup: dup.status, total: list.total };
  })()`);
  check('新模型可写入数据', apiStatus?.create === 201, apiStatus);
  check('唯一约束立即生效', apiStatus?.dup === 409, apiStatus);
  check('新模型可查询', apiStatus?.total === 1, apiStatus);

  /* -------- 清理 -------- */
  await fetch(`${apiBase}/api/meta/models/${MODEL_KEY}`, { method: 'DELETE' });

  console.log(`\n\x1b[1m=== 结果：通过 ${pass}，失败 ${fail} ===\x1b[0m\n`);
  stopAll();
  await wait(600);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('验证异常：', e.message);
  stopAll();
  process.exit(1);
});
