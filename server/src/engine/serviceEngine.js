/**
 * 服务引擎（Service Engine）。
 *
 * 开发者可以在 Studio 里为模型写「服务」——一段 JavaScript 函数体。
 * 平台在 vm 沙箱中编译、执行，只暴露受控的 ctx API：
 *
 *   ctx.model               当前模型元数据
 *   ctx.input               调用方传入的参数
 *   ctx.query(model, params)   查询任意模型的记录
 *   ctx.get(model, id)         取单条记录
 *   ctx.create(model, data)    创建记录
 *   ctx.update(model, id, data)
 *   ctx.remove(model, id)
 *   ctx.count(model, params)
 *   ctx.code(ruleKey, vars)    按编码规则生成下一个编码（并发安全）
 *   ctx.log(...args)
 *
 * 安全模型（分层）：
 *   1. vm.createContext 隔离全局：无 require / process / fs / fetch
 *   2. 同步超时：vm 的 timeout 选项
 *   3. 整体超时：Promise.race 兜底异步超时（不阻塞主线程）
 *   4. 服务只能通过 ctx 访问数据，不能直接碰数据库句柄
 */
import vm from 'node:vm';
import { db, logChange } from '../db.js';
import { getModel } from '../meta/repository.js';
import { guard, rearm } from './watchdog.js';
import {
  listRecords,
  getRecord,
  createRecord,
  updateRecord,
  deleteRecord,
  HttpError,
} from './dataEngine.js';

const SERVICE_TIMEOUT_MS = Number(process.env.FORGE_SERVICE_TIMEOUT_MS || 2000);

// ---------------------------------------------------------------------------
// 编码规则（Code Rule）
// ---------------------------------------------------------------------------

/**
 * 按规则生成编码。
 * 规则：{ prefix, separator, dateFormat, seqWidth, scope }
 *   dateFormat: none | YYYY | YYYYMM | YYYYMMDD
 *   scope:      global | yearly | monthly | daily
 *
 * 并发安全依赖 SQLite 事务 + UPSERT + 唯一主键 (rule_key, period_key)。
 */
export function nextCode(ruleKey, vars = {}, actor = 'service') {
  const rule = getRule(ruleKey);
  if (!rule) throw new HttpError(404, `编码规则 "${ruleKey}" 不存在`);

  const dateFormat = rule.dateFormat || 'none';
  // 统一按东八区计算日期，避免服务器时区漂移
  const offsetMs = Number(process.env.FORGE_TZ_OFFSET_HOURS ?? 8) * 3600 * 1000;
  const now = new Date(Date.now() + offsetMs);
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');

  let datePart = '';
  let periodKey = 'global';
  switch (dateFormat) {
    case 'YYYY':
      datePart = yyyy;
      periodKey = yyyy;
      break;
    case 'YYYYMM':
      datePart = `${yyyy}${mm}`;
      periodKey = `${yyyy}${mm}`;
      break;
    case 'YYYYMMDD':
      datePart = `${yyyy}${mm}${dd}`;
      periodKey = `${yyyy}${mm}${dd}`;
      break;
    default:
      datePart = '';
      periodKey = 'global';
  }

  const seq = db.tx(() => {
    const existing = db.get(
      'SELECT last_value FROM forge_sequence WHERE rule_key = ? AND period_key = ?',
      ruleKey,
      periodKey
    );
    const next = Number(existing?.last_value ?? 0) + 1;
    if (existing) {
      db.run(
        `UPDATE forge_sequence SET last_value = ?, updated_at = datetime('now')
         WHERE rule_key = ? AND period_key = ?`,
        next,
        ruleKey,
        periodKey
      );
    } else {
      db.run(
        `INSERT INTO forge_sequence (rule_key, period_key, last_value) VALUES (?,?,?)`,
        ruleKey,
        periodKey,
        next
      );
    }
    return next;
  });

  const width = Number(rule.seqWidth ?? 4);
  const seqPart = String(seq).padStart(width, '0');
  const sep = rule.separator ?? '-';

  const tokens = [rule.prefix, datePart, seqPart].filter((s) => s != null && s !== '');
  let code = tokens.join(sep);

  const custom = vars && typeof vars === 'object' ? vars : {};
  code = code.replace(/\{(\w+)\}/g, (whole, name) => {
    if (name === 'seq') return seqPart;
    if (name === 'date') return datePart;
    if (name === 'prefix') return rule.prefix ?? '';
    if (name === 'yyyy') return yyyy;
    if (name === 'mm') return mm;
    if (name === 'dd') return dd;
    return custom[name] ?? whole;
  });

  return { code, seq, periodKey, ruleKey, rule: rule.label, actor };
}

export function getRule(ruleKey) {
  const row = db.get(`SELECT * FROM forge_meta_service WHERE key = ? AND kind = 'codemod'`, ruleKey);
  if (!row) return null;
  let body;
  try {
    body = JSON.parse(row.body || '{}');
  } catch {
    body = {};
  }
  return { ...body, key: row.key, label: row.label, modelKey: row.model_key };
}

export function listRules() {
  return db.all(`SELECT * FROM forge_meta_service WHERE kind = 'codemod' ORDER BY key`).map((r) => {
    let body = {};
    try {
      body = JSON.parse(r.body || '{}');
    } catch {
      body = {};
    }
    return { ...body, key: r.key, label: r.label, modelKey: r.model_key };
  });
}

// ---------------------------------------------------------------------------
// 沙箱上下文
// ---------------------------------------------------------------------------

export function buildContext(service, input, actor = 'service') {
  const logs = [];
  const model = service.modelKey ? getModel(service.modelKey) : null;

  const ctx = {
    model,
    input: input ?? {},
    actor,
    log: (...args) =>
      logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    query: (modelKey, params = {}) => listRecords(modelKey, params),
    get: (modelKey, id) => getRecord(modelKey, id),
    create: (modelKey, data) => createRecord(modelKey, data),
    update: (modelKey, id, data) => updateRecord(modelKey, id, data),
    remove: (modelKey, id) => deleteRecord(modelKey, id),
    code: (ruleKey, vars = {}) => nextCode(ruleKey, vars, actor),
    count: (modelKey, params = {}) => listRecords(modelKey, params).total,
  };

  return { ctx, logs };
}

/** 语法检查（Studio 保存时调用） */
export function checkServiceSyntax(body) {
  try {
    // eslint-disable-next-line no-new-func
    new Function(`return (async function(ctx){ "use strict";\n${body}\n})`);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e.message };
  }
}

/**
 * 执行服务。
 *
 * 超时策略分两层：
 *   1. `guard` 提供异步超时（Promise.race），适用于 await 挂起的情况；
 *      并对被熔断的服务直接返回 503。
 *   2. 若脚本是同步死循环（while(true){}），任何 JS 机制都无法在同一线程中断它，
 *      此时由 `watchdog`（见 watchdog.js）检测到事件循环卡死 → 记录 → 退出 → 重启，
 *      重启后该服务自动熔断，平台整体保持可用。
 *
 * 服务被重新保存时会自动解除熔断（rearm），开发者改好即可恢复。
 */
export async function runService(serviceKey, input, actor = 'service') {
  const row = db.get('SELECT * FROM forge_meta_service WHERE key = ?', serviceKey);
  if (!row) throw new HttpError(404, `服务 "${serviceKey}" 不存在`);
  if (row.kind !== 'script') throw new HttpError(400, `服务 "${serviceKey}" 不是脚本类型`);

  const service = {
    key: row.key,
    modelKey: row.model_key,
    label: row.label,
    kind: row.kind,
    body: row.body,
  };

  const { ctx, logs } = buildContext(service, input, actor);
  const started = Date.now();

  let fn;
  try {
    const sandbox = vm.createContext(Object.create(null));
    fn = vm.runInContext(`(async function(ctx){ "use strict";\n${row.body}\n})`, sandbox, {
      timeout: SERVICE_TIMEOUT_MS,
      filename: `service:${serviceKey}`,
    });
  } catch (e) {
    throw new HttpError(400, `服务脚本编译失败：${e.message}`);
  }

  const data = await guard(
    serviceKey,
    () =>
      new Promise((resolve, reject) => {
        Promise.resolve()
          .then(() => fn(ctx))
          .then(resolve)
          .catch((e) => reject(e instanceof HttpError ? e : new HttpError(500, `服务执行出错：${e.message}`)));
      }),
    SERVICE_TIMEOUT_MS
  );

  return {
    ok: true,
    service: serviceKey,
    data: data ?? null,
    logs,
    elapsedMs: Date.now() - started,
  };
}
