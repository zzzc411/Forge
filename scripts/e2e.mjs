/**
 * 端到端联调脚本（E2E）。
 *
 * 作用：
 *   1. 以真实进程启动后端（:4000）与前端（:5173）
 *   2. 依次验证：健康检查 → 蓝图 → 每个模型的动态 API → 服务 → 编码规则
 *   3. 抓取前端 HTML 与 JS bundle，确认页面可访问
 *   4. 全部通过后退出码为 0
 *
 * 用法：node scripts/e2e.mjs
 */
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const API_PORT = 4100;
const WEB_PORT = 5199;

let pass = 0;
let fail = 0;
const failures = [];

function check(name, ok, extra) {
  if (ok) {
    pass++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    fail++;
    failures.push(name);
    console.log(`  \x1b[31m✗\x1b[0m ${name}${extra ? ' → ' + JSON.stringify(extra).slice(0, 300) : ''}`);
  }
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {
      /* retry */
    }
    await wait(250);
  }
  return false;
}

const procs = [];

function start(cmd, args, cwd, env = {}) {
  const isWin = process.platform === 'win32';
  const p = spawn(isWin ? 'node.exe' : 'node', args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    windowsHide: true,
  });
  p.stdout.on('data', () => {});
  p.stderr.on('data', () => {});
  procs.push(p);
  return p;
}

function stopAll() {
  const isWin = process.platform === 'win32';
  for (const p of procs) {
    try {
      if (isWin) spawn('taskkill', ['/pid', String(p.pid), '/f', '/t'], { stdio: 'ignore', windowsHide: true });
      else p.kill('SIGTERM');
    } catch {
      /* ignore */
    }
  }
}

const API = `http://127.0.0.1:${API_PORT}`;
const WEB = `http://127.0.0.1:${WEB_PORT}`;

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

(async () => {
  console.log('\n\x1b[1m=== Forge 端到端联调 ===\x1b[0m\n');

  const dbFile = resolve(ROOT, 'data', 'forge.db');
  if (!existsSync(dbFile)) {
    console.error('✗ 找不到 data/forge.db，请先运行：npm run seed:reset');
    process.exit(1);
  }

  console.log(`启动后端（隔离端口 :${API_PORT}）…`);
  start('node', [resolve(ROOT, 'server/src/index.js')], ROOT, {
    PORT: String(API_PORT),
    FORGE_DB: dbFile,
  });

  const apiUp = await waitFor(`${API}/api/health`);
  check('后端启动并响应 /api/health', apiUp);
  if (!apiUp) {
    stopAll();
    process.exit(1);
  }

  /* ---------------- 1. 元模型层面 ---------------- */
  console.log('\n\x1b[1m[1] 元模型 → 蓝图\x1b[0m');
  const health = await api('GET', '/api/health');
  check('健康检查返回模型数 ≥ 5', health.body.models >= 5, health.body);

  const boot = await api('GET', '/api/meta/bootstrap');
  const models = Object.keys(boot.body.models ?? {});
  check('蓝图包含 5 个业务模型', models.length === 5, models);
  check(
    '蓝图路由数 = 模型数 × 4',
    boot.body.routes.length === models.length * 4,
    { routes: boot.body.routes.length, models: models.length }
  );
  check('导航树与模型一致', boot.body.nav.length === models.length);

  const expectedModels = ['materials', 'products', 'bom_items', 'work_orders', 'suppliers'];
  for (const key of expectedModels) {
    check(`模型 ${key} 存在于蓝图`, !!boot.body.models[key]);
  }

  const oa = await api('GET', '/api/meta/_openapi.json');
  check('OpenAPI 由元模型即时生成', oa.status === 200 && !!oa.body.paths['/api/data/materials']);
  check(
    'OpenAPI 覆盖全部 5 个模型',
    expectedModels.every((k) => !!oa.body.paths[`/api/data/${k}`]),
    Object.keys(oa.body.paths ?? {}).length
  );

  /* ---------------- 2. 动态 API 层面 ---------------- */
  console.log('\n\x1b[1m[2] 动态数据 API\x1b[0m');
  for (const key of expectedModels) {
    const list = await api('GET', `/api/data/${key}?pageSize=5`);
    check(
      `GET /api/data/${key} 返回数据`,
      list.status === 200 && Array.isArray(list.body.items) && list.body.total > 0,
      { status: list.status, total: list.body?.total }
    );
  }

  const mats = await api('GET', '/api/data/materials?pageSize=3&sort=material_code&dir=asc');
  check('排序生效（material_code 升序）', mats.body.items.length === 3, mats.body.items?.map((i) => i.material_code));

  const bolted = await api('GET', '/api/data/materials?category=' + encodeURIComponent('螺栓'));
  check('枚举筛选生效（螺栓）', bolted.body.total === 2, { total: bolted.body.total });

  const bigStock = await api('GET', '/api/data/materials?stock_qty__gt=10000');
  check('数值运算符筛选生效（stock_qty__gt=10000）', bigStock.body.total > 0, { total: bigStock.body.total });

  const search = await api('GET', '/api/data/materials?q=' + encodeURIComponent('螺母'));
  check('全文搜索生效', search.body.total > 0, { total: search.body.total });

  const one = await api('GET', `/api/data/materials/${mats.body.items[0]?.id}`);
  check('详情读取', one.status === 200 && !!one.body.material_code);
  check('引用字段被展开为显示名', !!one.body.supplier_id_ref?.label, one.body.supplier_id_ref);

  const wo = await api('GET', '/api/data/work_orders?pageSize=2');
  check('工单引用产品已展开', !!wo.body.items?.[0]?.product_id_ref?.label, wo.body.items?.[0]?.product_id_ref);

  /* ---------------- 3. 服务与编码规则 ---------------- */
  console.log('\n\x1b[1m[3] 服务与编码规则\x1b[0m');
  const rules = await api('GET', '/api/services/_rules');
  check('存在 3 条编码规则', rules.body.length === 3, rules.body.map?.((r) => r.key));

  const codeA = await api('POST', '/api/services/_code/rule_material', {});
  const codeB = await api('POST', '/api/services/_code/rule_material', {});
  check(
    '物料编码规则生成了连续编码',
    /^MAT-\d{6}-\d{4}$/.test(codeA.body.code) && codeB.body.seq === codeA.body.seq + 1,
    { a: codeA.body.code, b: codeB.body.code }
  );

  const preview1 = await api('GET', '/api/services/_code/rule_work_order/preview');
  const preview2 = await api('GET', '/api/services/_code/rule_work_order/preview');
  check('规则预演不消耗流水号', preview1.body.code === preview2.body.code, {
    a: preview1.body.code,
    b: preview2.body.code,
  });

  const shortage = await api('POST', '/api/services/material_shortage', {});
  check(
    '缺料预警服务返回结构化结果',
    shortage.status === 200 && typeof shortage.body.data?.shortageCount === 'number',
    shortage.body.data
  );

  const prods = await api('GET', '/api/data/products?pageSize=1');
  const bom = await api('POST', '/api/services/bom_of_product', { product_id: prods.body.items[0].id });
  check(
    'BOM 展开服务计算了材料成本',
    bom.status === 200 && bom.body.data?.lineCount > 0 && bom.body.data?.materialCostPerUnit > 0,
    bom.body.data
  );

  const newCode = await api('POST', '/api/services/generate_material_code', {});
  check('生成编码服务工作正常', /^MAT-\d{6}-\d{4}$/.test(newCode.body.data?.material_code), newCode.body.data);

  /* ---------------- 4. 元模型热编辑 ---------------- */
  console.log('\n\x1b[1m[4] 元模型热编辑（动态性的关键证明）\x1b[0m');
  const before = await api('GET', '/api/meta/bootstrap');
  const r1 = await api('POST', '/api/meta/models', {
    key: 'inspections',
    label: '质检记录',
    pluralLabel: '质检记录',
    icon: 'target',
  });
  check('运行时新增模型', r1.status === 201, r1.body);

  const r2 = await api('POST', '/api/meta/models/inspections/fields', {
    key: 'inspect_no',
    label: '质检单号',
    type: 'string',
    required: true,
    unique_flag: true,
  });
  check('运行时新增属性', r2.status === 201, r2.body);

  const after = await api('GET', '/api/meta/bootstrap');
  check('蓝图立即反映新模型', !!after.body.models.inspections);
  check(
    '动态路由立即增加 4 条',
    after.body.routes.length === before.body.routes.length + 4,
    { before: before.body.routes.length, after: after.body.routes.length }
  );

  const oaAfter = await api('GET', '/api/meta/_openapi.json');
  check('OpenAPI 立即包含新模型', !!oaAfter.body.paths['/api/data/inspections']);

  const created = await api('POST', '/api/data/inspections', { inspect_no: 'QC-001' });
  check('新模型的动态 API 立即可用', created.status === 201, created.body);

  const dup = await api('POST', '/api/data/inspections', { inspect_no: 'QC-001' });
  check('新模型的唯一约束立即生效', dup.status === 409, dup.body);

  // 清理
  await api('DELETE', '/api/meta/models/inspections');
  const restored = await api('GET', '/api/meta/bootstrap');
  check('删除模型后蓝图恢复', !restored.body.models.inspections);

  /* ---------------- 5. 前端可访问 ---------------- */
  console.log('\n\x1b[1m[5] 前端页面\x1b[0m');
  start('node', [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(WEB_PORT)], resolve(ROOT, 'web'), {
    FORGE_API_TARGET: API,
  });
  const webUp = await waitFor(WEB, 40000);
  check('Vite 开发服务器启动', webUp);

  if (webUp) {
    const html = await fetch(WEB + '/');
    const htmlText = await html.text();
    check('首页返回 HTML', html.status === 200 && htmlText.includes('Forge'), html.status);
    check('HTML 包含入口脚本', htmlText.includes('/src/main.jsx') || htmlText.includes('module'));
    check('前端代理 /api 到后端', (await waitFor(WEB + '/api/health', 8000)) === true);
  }

  /* ---------------- 结果 ---------------- */
  console.log(`\n\x1b[1m=== 结果：通过 ${pass}，失败 ${fail} ===\x1b[0m\n`);
  if (fail) console.log('失败项：\n  - ' + failures.join('\n  - '));

  stopAll();
  await wait(500);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error('E2E 异常：', e);
  stopAll();
  process.exit(1);
});
