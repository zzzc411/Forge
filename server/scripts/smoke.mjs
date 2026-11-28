/**
 * 冒烟测试：不监听端口，直接调用 createApp 并用 fetch 打内部端口。
 * 用法：node server/scripts/smoke.mjs
 *
 * 注意：node:sqlite 会向 stderr 打印 ExperimentalWarning。
 * 在 PowerShell 下，stderr 的任何输出都会让命令的最终退出码变成 1，
 * 从而把"测试全过"误判成"测试失败"。这里统一屏蔽该警告（见过程文档 GB-05）。
 */
process.removeAllListeners('warning');
process.on('warning', (w) => {
  if (w.name === 'ExperimentalWarning') return;
  console.warn(w.message);
});

process.env.FORGE_DB = process.env.FORGE_DB || ':memory:';
process.env.FORGE_DATA_DIR = process.env.FORGE_DATA_DIR || 'node_modules/.forge-smoke';

const { createApp } = await import('../src/index.js');
const app = createApp();

const server = app.listen(0);
await new Promise((r) => server.once('listening', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

let pass = 0;
let fail = 0;
function check(name, cond, extra) {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.log(`  ✗ ${name}${extra ? ' → ' + JSON.stringify(extra) : ''}`);
  }
}

async function api(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

console.log('\n=== Forge 后端冒烟测试 ===\n');

const h = await api('GET', '/api/health');
check('健康检查', h.status === 200 && h.body.ok === true, h.body);

// 1. 创建模型
const m = await api('POST', '/api/meta/models', {
  key: 'widgets',
  label: '零件',
  pluralLabel: '零件',
  icon: 'box',
});
check('创建模型 widgets', m.status === 201, m.body);

// 2. 加属性
const f1 = await api('POST', '/api/meta/models/widgets/fields', {
  key: 'widget_code',
  label: '零件编码',
  type: 'string',
  required: true,
  unique_flag: true,
  searchable: true,
});
check('添加必填唯一属性', f1.status === 201, f1.body);

const f2 = await api('POST', '/api/meta/models/widgets/fields', {
  key: 'weight',
  label: '重量',
  type: 'number',
});
check('添加数字属性', f2.status === 201, f2.body);

const badField = await api('POST', '/api/meta/models/widgets/fields', {
  key: 'Bad-Key',
  label: '非法',
  type: 'string',
});
check('拒绝非法属性 key', badField.status === 422, badField.body);

// 3. 动态 API：CRUD
const c1 = await api('POST', '/api/data/widgets', { widget_code: 'W-001', weight: 1.5 });
check('动态创建记录', c1.status === 201 && c1.body.widget_code === 'W-001', c1.body);

const c1dup = await api('POST', '/api/data/widgets', { widget_code: 'W-001' });
check('唯一约束生效', c1dup.status === 409, c1dup.body);

const cMissing = await api('POST', '/api/data/widgets', {});
check('必填校验生效', cMissing.status === 422, cMissing.body);

await api('POST', '/api/data/widgets', { widget_code: 'W-002', weight: 3.2 });

const list = await api('GET', '/api/data/widgets?page=1&pageSize=10');
check('动态列表 API', list.status === 200 && list.body.total === 2, list.body);

const filtered = await api('GET', '/api/data/widgets?weight__gt=2');
check('运算符过滤 weight__gt=2', filtered.status === 200 && filtered.body.total === 1, filtered.body);

const searched = await api('GET', '/api/data/widgets?q=W-001');
check('全文搜索 q=', searched.status === 200 && searched.body.total === 1, searched.body);

const upd = await api('PATCH', `/api/data/widgets/${c1.body.id}`, { weight: 9 });
check('动态更新', upd.status === 200 && upd.body.weight === 9, upd.body);

// 4. 路由蓝图
const boot = await api('GET', '/api/meta/bootstrap');
const widgetRoutes = boot.body.routes.filter((r) => r.modelKey === 'widgets');
check('蓝图包含动态路由', widgetRoutes.length === 4, widgetRoutes);
check('蓝图包含新模型', !!boot.body.models.widgets, Object.keys(boot.body.models));

// 5. OpenAPI 动态生成
const oa = await api('GET', '/api/meta/_openapi.json');
check('OpenAPI 含动态路径', !!oa.body.paths['/api/data/widgets'], Object.keys(oa.body.paths));

// 6. 编码规则
await api('PUT', '/api/meta/rules', {});
const rule = await api('PUT', `/api/meta/rules/rule_widget`, {
  label: '零件编码规则',
  prefix: 'WDG',
  dateFormat: 'YYYYMM',
  seqWidth: 3,
  separator: '-',
});
check('创建编码规则', rule.status === 200, rule.body);

const code1 = await api('POST', '/api/services/_code/rule_widget', {});
const code2 = await api('POST', '/api/services/_code/rule_widget', {});
check('编码递增', /^WDG-\d{6}-001$/.test(code1.body.code) && /^WDG-\d{6}-002$/.test(code2.body.code), [
  code1.body,
  code2.body,
]);

// 7. 服务脚本
const svc = await api('POST', '/api/meta/services', {
  key: 'auto_code_widget',
  model_key: 'widgets',
  label: '按规则生成零件编码',
  kind: 'script',
  body: `const r = ctx.code('rule_widget', {});
            const rec = ctx.create('widgets', { ...ctx.input, widget_code: r.code });
            return rec;`,
});
check('创建服务', svc.status === 201, svc.body);

const run1 = await api('POST', '/api/services/auto_code_widget', { weight: 2 });
check(
  '服务执行并生成编码',
  run1.status === 200 && /^WDG-\d{6}-003$/.test(run1.body.data?.widget_code),
  run1.body
);

// 8. 沙箱：脚本内访问不到 require / process / setTimeout（隔离性验证）
await api('POST', '/api/meta/services', {
  key: 'isolation_probe',
  label: '隔离探测',
  kind: 'script',
  body: 'return { require: typeof require, process: typeof process, setTimeout: typeof setTimeout };',
});
const probe = await api('POST', '/api/services/isolation_probe', {});
check(
  '沙箱隔离（无 require/process/setTimeout）',
  probe.status === 200 &&
    probe.body?.data?.require === 'undefined' &&
    probe.body?.data?.process === 'undefined' &&
    probe.body?.data?.setTimeout === 'undefined',
  probe.body
);

// 8b. 编码规则并发安全：同时发起 20 次，编码不允许重复
const conc = await Promise.all(
  Array.from({ length: 20 }, () => api('POST', '/api/services/_code/rule_widget', {}))
);
const codes = conc.map((c) => c.body?.code).filter(Boolean);
check('编码并发唯一（20 次不重复）', new Set(codes).size === 20, {
  got: codes.length,
  unique: new Set(codes).size,
});

// 9. 引用字段
await api('POST', '/api/meta/models', { key: 'assemblies', label: '装配体', pluralLabel: '装配体' });
await api('POST', '/api/meta/models/assemblies/fields', {
  key: 'widget_id',
  label: '零件',
  type: 'relation',
  ref_model: 'widgets',
  ref_display: 'widget_code',
});
const asm = await api('POST', '/api/data/assemblies', { widget_id: c1.body.id });
check('引用关系创建', asm.status === 201, asm.body);
const asmList = await api('GET', '/api/data/assemblies');
check('引用显示名展开', asmList.body.items?.[0]?.widget_id_ref?.label === 'W-001', asmList.body.items?.[0]);

// 10. 删除保护
const delProtected = await api('DELETE', `/api/data/widgets/${c1.body.id}`);
check('被引用记录删除保护', delProtected.status === 409, delProtected.body);

// 11. 模型不可删除（被引用）
const delModel = await api('DELETE', '/api/meta/models/widgets');
check('被引用模型删除保护', delModel.status === 409, delModel.body);

// 12. 导出
const exp = await api('GET', '/api/meta/export');
check('元模型导出', exp.status === 200 && exp.body._format === 'forge.metamodel/v1', Object.keys(exp.body));

console.log(`\n=== 结果：通过 ${pass}，失败 ${fail} ===\n`);
server.close();
process.exit(fail ? 1 : 0);
