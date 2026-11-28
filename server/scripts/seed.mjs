/**
 * 种子数据：紧固件生产车间管理系统。
 *
 * 这个脚本不是「建表 + 插数据」，而是**像平台用户一样**调用 API：
 * 先定义元模型（模型 / 属性 / 服务 / 视图），再让平台把数据表铸出来，最后灌入业务数据。
 *
 * 用法：node server/scripts/seed.mjs [--reset]
 */
import { rmSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const DB_DIR = process.env.FORGE_DATA_DIR || resolve(ROOT, 'data');

if (process.argv.includes('--reset')) {
  for (const f of ['forge.db', 'forge.db-wal', 'forge.db-shm']) {
    const p = resolve(DB_DIR, f);
    if (existsSync(p)) rmSync(p);
  }
  console.log('· 已清空旧数据库');
}

const { createApp } = await import('../src/index.js');
const app = createApp();
const server = app.listen(0);
await new Promise((r) => server.once('listening', r));
const port = server.address().port;
const BASE = `http://127.0.0.1:${port}`;

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${json?.message ?? text}`);
  return json;
}

const log = (m) => console.log('· ' + m);

/* ========================================================================== */
/* 一、定义元模型                                                              */
/* ========================================================================== */

log('定义元模型…');

const MODELS = [
  ['materials', '物料', '物料', 'cube', '车间在用的原材料与标准件，物料编码由编码规则自动生成。', 10],
  ['products', '产品', '产品', 'box', '对外销售的产品型号，含规格与标准包装量。', 20],
  ['bom_items', 'BOM 明细', 'BOM 明细', 'layers', '产品与其组成物料的关系，一行代表一种用料及其数量。', 30],
  ['work_orders', '工单', '工单', 'clipboard', '下达给车间的生产任务，关联产品、计划数量与交期。', 40],
  ['suppliers', '供应商', '供应商', 'truck', '物料来源，含交期与评级。', 50],
];

const FIELD_DEFS = {
  materials: [
    { key: 'name', label: '物料名称', type: 'string', required: true, searchable: true },
    { key: 'material_code', label: '物料编码', type: 'string', unique_flag: true, searchable: true, help_text: '由编码规则 MAT-YYYYMM-NNNN 自动生成' },
    { key: 'category', label: '物料类别', type: 'enum', options_json: JSON.stringify(['螺栓', '螺母', '垫片', '原材料', '半成品']), required: true },
    { key: 'spec', label: '规格型号', type: 'string', searchable: true, help_text: '如 M6×20、φ12' },
    { key: 'material_grade', label: '材质', type: 'enum', options_json: JSON.stringify(['碳钢', '不锈钢 304', '不锈钢 316', '黄铜', '合金钢']) },
    { key: 'unit', label: '计量单位', type: 'enum', options_json: JSON.stringify(['个', 'kg', '米', '卷']) , required: true },
    { key: 'stock_qty', label: '库存数量', type: 'number' },
    { key: 'safety_stock', label: '安全库存', type: 'number' },
    { key: 'unit_price', label: '单价（元）', type: 'number' },
    { key: 'supplier_id', label: '主供应商', type: 'relation', ref_model: 'suppliers', ref_display: 'name' },
    { key: 'is_active', label: '在用', type: 'boolean', default_value: '1' },
    { key: 'remark', label: '备注', type: 'text' },
  ],
  products: [
    { key: 'name', label: '产品名称', type: 'string', required: true, searchable: true },
    { key: 'product_code', label: '产品编码', type: 'string', unique_flag: true, searchable: true },
    { key: 'spec', label: '规格', type: 'string', searchable: true },
    { key: 'standard', label: '执行标准', type: 'string', help_text: '如 GB/T 5782' },
    { key: 'surface_treatment', label: '表面处理', type: 'enum', options_json: JSON.stringify(['本色', '镀锌', '发黑', '达克罗']) },
    { key: 'pack_qty', label: '标准包装（个/箱）', type: 'integer' },
    { key: 'list_price', label: '指导价（元）', type: 'number' },
    { key: 'description', label: '产品说明', type: 'text' },
  ],
  bom_items: [
    { key: 'product_id', label: '所属产品', type: 'relation', ref_model: 'products', ref_display: 'name', required: true },
    { key: 'material_id', label: '组成物料', type: 'relation', ref_model: 'materials', ref_display: 'material_code', required: true },
    { key: 'qty_per_unit', label: '单位用量', type: 'number', required: true, help_text: '每生产 1 个产品需要的物料数量' },
    { key: 'loss_rate', label: '损耗率', type: 'number', help_text: '0.02 表示 2%' },
    { key: 'position', label: '装配位置', type: 'string' },
  ],
  work_orders: [
    { key: 'order_no', label: '工单号', type: 'string', unique_flag: true, searchable: true },
    { key: 'product_id', label: '生产产品', type: 'relation', ref_model: 'products', ref_display: 'name', required: true },
    { key: 'plan_qty', label: '计划数量', type: 'integer', required: true },
    { key: 'done_qty', label: '已完成数量', type: 'integer' },
    { key: 'status', label: '状态', type: 'enum', options_json: JSON.stringify(['待下达', '生产中', '已完工', '已暂停']), required: true },
    { key: 'start_date', label: '开工日期', type: 'date' },
    { key: 'due_date', label: '交期', type: 'date' },
    { key: 'workshop', label: '车间', type: 'enum', options_json: JSON.stringify(['冷镦车间', '热处理车间', '表面处理车间', '包装车间']) },
    { key: 'remark', label: '备注', type: 'text' },
  ],
  suppliers: [
    { key: 'name', label: '供应商名称', type: 'string', required: true, searchable: true },
    { key: 'contact', label: '联系人', type: 'string' },
    { key: 'phone', label: '联系电话', type: 'string' },
    { key: 'lead_days', label: '交期（天）', type: 'integer' },
    { key: 'rating', label: '评级', type: 'enum', options_json: JSON.stringify(['A', 'B', 'C']) },
  ],
};

for (const [key, label, plural, icon, description, navOrder] of MODELS) {
  await call('POST', '/api/meta/models', { key, label, pluralLabel: plural, icon, description, navOrder, domain: 'fastener' });
}

for (const [modelKey, fields] of Object.entries(FIELD_DEFS)) {
  for (const f of fields) {
    await call('POST', `/api/meta/models/${modelKey}/fields`, f);
  }
}

/* -------- 视图：显式声明，展示「视图可被定义」 -------- */

await call('PUT', '/api/meta/models/materials/views/list', {
  label: '物料清单',
  definition: {
    columns: ['material_code', 'name', 'category', 'spec', 'material_grade', 'stock_qty', 'unit', 'supplier_id', 'is_active'],
    pageSize: 20,
    orderBy: 'material_code',
    orderDir: 'asc',
  },
});

await call('PUT', '/api/meta/models/materials/views/form', {
  label: '编辑物料',
  definition: {
    formLayout: 'double',
    formFields: ['material_code', 'name', 'category', 'spec', 'material_grade', 'unit', 'unit_price', 'stock_qty', 'safety_stock', 'supplier_id', 'is_active', 'remark'],
  },
});

await call('PUT', '/api/meta/models/work_orders/views/list', {
  label: '工单看板',
  definition: {
    columns: ['order_no', 'product_id', 'plan_qty', 'done_qty', 'status', 'start_date', 'due_date', 'workshop'],
    pageSize: 20,
    orderBy: 'due_date',
    orderDir: 'asc',
  },
});

await call('PUT', '/api/meta/models/bom_items/views/list', {
  label: 'BOM 明细',
  definition: {
    columns: ['product_id', 'material_id', 'qty_per_unit', 'loss_rate', 'position'],
    pageSize: 30,
    orderBy: 'product_id',
  },
});

/* -------- 编码规则 -------- */

for (const [key, label, prefix, dateFormat, seqWidth, modelKey] of [
  ['rule_material', '物料编码规则', 'MAT', 'YYYYMM', 4, 'materials'],
  ['rule_product', '产品编码规则', 'PDS', 'YYYYMM', 4, 'products'],
  ['rule_work_order', '工单号规则', 'WO', 'YYYYMMDD', 3, 'work_orders'],
]) {
  await call('PUT', `/api/meta/rules/${key}`, { label, prefix, dateFormat, seqWidth, separator: '-', modelKey });
}

/* -------- 服务 -------- */

await call('POST', '/api/meta/services', {
  key: 'generate_material_code',
  model_key: 'materials',
  label: '按规则生成物料编码',
  kind: 'script',
  body: `// 若调用方未提供编码，则按编码规则生成，避免重复
if (!ctx.input.material_code) {
  const r = ctx.code('rule_material', {});
  ctx.log('生成物料编码', r.code);
  return { material_code: r.code };
}
return { material_code: ctx.input.material_code };`,
});

await call('POST', '/api/meta/services', {
  key: 'create_material_with_code',
  model_key: 'materials',
  label: '新建物料（自动编码）',
  kind: 'script',
  body: `// 一条完整的业务动作：先取编码，再落库
const code = ctx.input.material_code || ctx.code('rule_material', {}).code;
const rec = ctx.create('materials', { ...ctx.input, material_code: code });
return rec;`,
});

await call('POST', '/api/meta/services', {
  key: 'material_shortage',
  model_key: 'materials',
  label: '物料缺料预警',
  kind: 'script',
  body: `// 库存低于安全库存的物料
const all = ctx.query('materials', { pageSize: 200 });
const short = all.items.filter(
  (m) => m.safety_stock != null && m.stock_qty != null && m.stock_qty < m.safety_stock
);
return {
  totalChecked: all.total,
  shortageCount: short.length,
  items: short.map((m) => ({
    code: m.material_code,
    name: m.name,
    stock: m.stock_qty,
    safety: m.safety_stock,
    gap: m.safety_stock - m.stock_qty,
  })),
};`,
});

await call('POST', '/api/meta/services', {
  key: 'bom_of_product',
  model_key: 'bom_items',
  label: '查询产品 BOM',
  kind: 'script',
  body: `// 按 product_id 展开某个产品的完整用料
const productId = ctx.input.product_id;
if (!productId) throw new Error('缺少参数 product_id');
const product = ctx.get('products', productId);
const rows = ctx.query('bom_items', { product_id: productId, pageSize: 200 });
let materialCost = 0;
const lines = rows.items.map((r) => {
  const m = r.material_id_ref ? r.material_id_ref.raw : null;
  const unitPrice = m && m.unit_price ? m.unit_price : 0;
  const qty = (r.qty_per_unit || 0) * (1 + (r.loss_rate || 0));
  const lineCost = qty * unitPrice;
  materialCost += lineCost;
  return {
    material: m ? m.material_code : '（已删除）',
    name: m ? m.name : '',
    qtyPerUnit: r.qty_per_unit,
    lossRate: r.loss_rate,
    effectiveQty: Number(qty.toFixed(4)),
    lineCost: Number(lineCost.toFixed(4)),
  };
});
return {
  product: { code: product.product_code, name: product.name, spec: product.spec },
  lineCount: lines.length,
  materialCostPerUnit: Number(materialCost.toFixed(4)),
  lines,
};`,
});

await call('POST', '/api/meta/services', {
  key: 'issue_work_order',
  model_key: 'work_orders',
  label: '下达工单（自动取号）',
  kind: 'script',
  body: `// 业务规则：先检查产品是否存在，再取工单号并落库
const productId = ctx.input.product_id;
if (!productId) throw new Error('缺少 product_id');
ctx.get('products', productId);

const orderNo = ctx.input.order_no || ctx.code('rule_work_order', {}).code;
const rec = ctx.create('work_orders', {
  ...ctx.input,
  order_no: orderNo,
  status: ctx.input.status || '待下达',
  done_qty: 0,
});
return rec;`,
});

await call('POST', '/api/meta/services', {
  key: 'advance_work_order',
  model_key: 'work_orders',
  label: '推进工单进度',
  kind: 'script',
  body: `const { id, add_qty } = ctx.input;
const wo = ctx.get('work_orders', id);
const done = (wo.done_qty || 0) + (Number(add_qty) || 0);
const status = done >= wo.plan_qty ? '已完工' : '生产中';
const updated = ctx.update('work_orders', id, { done_qty: Math.min(done, wo.plan_qty), status });
return { order_no: updated.order_no, done_qty: updated.done_qty, plan_qty: updated.plan_qty, status: updated.status };`,
});

log('元模型定义完成');

/* ========================================================================== */
/* 二、灌入业务数据                                                            */
/* ========================================================================== */

log('写入业务数据…');

const suppliers = [];
for (const s of [
  { name: '宁波恒信紧固件有限公司', contact: '王建国', phone: '0574-8821xxxx', lead_days: 7, rating: 'A' },
  { name: '江苏华钢材料有限公司', contact: '李敏', phone: '0512-6673xxxx', lead_days: 12, rating: 'A' },
  { name: '东莞精锻五金厂', contact: '陈志远', phone: '0769-2245xxxx', lead_days: 5, rating: 'B' },
  { name: '上海标件贸易商行', contact: '张倩', phone: '021-5233xxxx', lead_days: 3, rating: 'B' },
]) {
  suppliers.push(await call('POST', '/api/data/suppliers', s));
}
const S = (i) => suppliers[i].id;

const materialSeeds = [
  { name: '六角螺栓 M6×20', category: '螺栓', spec: 'M6×20', material_grade: '碳钢', unit: '个', stock_qty: 18500, safety_stock: 10000, unit_price: 0.12, supplier_id: S(0) },
  { name: '六角螺栓 M8×30', category: '螺栓', spec: 'M8×30', material_grade: '不锈钢 304', unit: '个', stock_qty: 6200, safety_stock: 8000, unit_price: 0.35, supplier_id: S(0) },
  { name: '六角螺母 M6', category: '螺母', spec: 'M6', material_grade: '碳钢', unit: '个', stock_qty: 24000, safety_stock: 12000, unit_price: 0.05, supplier_id: S(0) },
  { name: '平垫片 φ6', category: '垫片', spec: 'φ6×12×1.6', material_grade: '碳钢', unit: '个', stock_qty: 9800, safety_stock: 15000, unit_price: 0.02, supplier_id: S(2) },
  { name: '弹簧垫圈 φ6', category: '垫片', spec: 'φ6', material_grade: '碳钢', unit: '个', stock_qty: 31000, safety_stock: 10000, unit_price: 0.03, supplier_id: S(2) },
  { name: '冷镦钢盘条 SWRCH22A', category: '原材料', spec: 'φ5.5', material_grade: '碳钢', unit: 'kg', stock_qty: 4200, safety_stock: 3000, unit_price: 6.8, supplier_id: S(1) },
  { name: '不锈钢棒 304', category: '原材料', spec: 'φ10', material_grade: '不锈钢 304', unit: 'kg', stock_qty: 860, safety_stock: 1200, unit_price: 28.5, supplier_id: S(1) },
  { name: '圆头螺钉 M4×12', category: '半成品', spec: 'M4×12', material_grade: '不锈钢 316', unit: '个', stock_qty: 5400, safety_stock: 5000, unit_price: 0.18, supplier_id: S(3) },
  { name: '内六角螺钉 M5×16', category: '半成品', spec: 'M5×16', material_grade: '合金钢', unit: '个', stock_qty: 2100, safety_stock: 4000, unit_price: 0.42, supplier_id: S(3) },
  { name: '防松尼龙圈', category: '半成品', spec: 'M6 专用', material_grade: '黄铜', unit: '个', stock_qty: 15000, safety_stock: 6000, unit_price: 0.07, supplier_id: S(2) },
];

const materials = [];
let mi = 1;
for (const m of materialSeeds) {
  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  const code = `MAT-2026${month}-${String(mi++).padStart(4, '0')}`;
  materials.push(await call('POST', '/api/data/materials', { ...m, material_code: code, is_active: true }));
}
const M = (i) => materials[i].id;

const products = [];
const productSeeds = [
  { name: '标准六角螺栓组件', spec: 'M6×20 配螺母垫片', standard: 'GB/T 5782', surface_treatment: '镀锌', pack_qty: 1000, list_price: 0.42 },
  { name: '不锈钢六角螺栓', spec: 'M8×30', standard: 'GB/T 5783', surface_treatment: '本色', pack_qty: 500, list_price: 1.15 },
  { name: '防松螺母组件', spec: 'M6 尼龙锁紧', standard: 'GB/T 889.1', surface_treatment: '达克罗', pack_qty: 2000, list_price: 0.28 },
];
let pi = 1;
for (const p of productSeeds) {
  const code = `PDS-202611-${String(pi++).padStart(4, '0')}`;
  products.push(await call('POST', '/api/data/products', { ...p, product_code: code }));
}
const P = (i) => products[i].id;

const bomSeeds = [
  [P(0), M(0), 1, 0.02, '主体'],
  [P(0), M(2), 1, 0.02, '配螺母'],
  [P(0), M(3), 2, 0.03, '配平垫'],
  [P(0), M(4), 1, 0.03, '配弹垫'],
  [P(1), M(1), 1, 0.02, '主体'],
  [P(1), M(6), 0.012, 0.05, '原料折算'],
  [P(2), M(2), 1, 0.02, '主体'],
  [P(2), M(9), 1, 0.01, '防松圈'],
  [P(2), M(3), 1, 0.03, '配平垫'],
];
for (const [product_id, material_id, qty_per_unit, loss_rate, position] of bomSeeds) {
  await call('POST', '/api/data/bom_items', { product_id, material_id, qty_per_unit, loss_rate, position });
}

const woStatus = ['生产中', '已完工', '待下达', '生产中', '已暂停'];
const workshops = ['冷镦车间', '热处理车间', '表面处理车间', '包装车间'];
const createdWos = [];
for (let i = 0; i < 5; i++) {
  const r = await call('POST', '/api/services/issue_work_order', {
    product_id: P(i % 3),
    plan_qty: [5000, 2000, 8000, 3000, 1200][i],
    done_qty: [3200, 2000, 0, 1500, 300][i],
    status: woStatus[i],
    start_date: `2026-11-${String(10 + i).padStart(2, '0')}`,
    due_date: `2026-11-${String(20 + i * 2).padStart(2, '0')}`,
    workshop: workshops[i % 4],
  });
  createdWos.push(r.data ?? r);
}

// 演示「推进工单」服务：给第一张工单再加 200 件
const firstWo = createdWos[0];
await call('POST', '/api/services/advance_work_order', { id: firstWo.id, add_qty: 200 });

log('数据写入完成');
server.close();
console.log('\n✅ 种子数据已就绪\n');
process.exit(0);
