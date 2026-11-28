/**
 * 数据引擎（Data Engine）—— Forge 的「铸造」核心。
 *
 * 它在请求到来的瞬间完成：
 *   1. 读元模型（模型 + 属性）
 *   2. 从 query string 解析过滤 / 排序 / 分页 / 搜索
 *   3. 拼装参数化 SQL（防注入）并在物理表上执行
 *   4. 把结果按属性类型转换、展开引用关系
 *
 * 没有任何代码生成步骤 —— 模型改完立即生效。
 */
import { db } from '../db.js';
import { getModel, dataTableName } from '../meta/repository.js';
import { FIELD_TYPES } from '../meta/types.js';
import { randomUUID } from 'node:crypto';

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export { HttpError };

const RESERVED_QUERY = new Set([
  'page', 'pageSize', 'sort', 'dir', 'q', 'fields', 'expand', 'count', 'all',
]);

/** 解析查询参数为结构化查询对象 */
export function parseQuery(model, query) {
  const filters = [];
  for (const [rawKey, rawVal] of Object.entries(query)) {
    if (RESERVED_QUERY.has(rawKey)) continue;

    // 支持 field__gt / field__gte / field__lt / field__lte / field__ne / field__in / field__like
    const m = rawKey.match(/^([a-z0-9_]+)__([a-z]+)$/);
    let fieldKey = m ? m[1] : rawKey;
    let op = m ? m[2] : 'eq';

    // 引用字段也可以按 ref_model_id 直接查
    const cm = fieldKey.match(/^(.+)_id$/);
    if (cm && model.businessFieldMap[cm[1]]?.type === 'relation') fieldKey = cm[1];

    const field = model.businessFieldMap[fieldKey];
    if (!field) continue; // 未知字段静默忽略，避免前端传脏参数直接 500

    if (Array.isArray(rawVal)) {
      filters.push({ field, op: 'in', value: rawVal });
      continue;
    }
    if (op === 'in') {
      filters.push({ field, op, value: String(rawVal).split(',').filter((s) => s !== '') });
      continue;
    }
    if (rawVal === '') continue;
    filters.push({ field, op, value: rawVal });
  }

  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(query.pageSize) || 20));

  let sort = query.sort && model.businessFieldMap[query.sort] ? query.sort : null;
  if (!sort) sort = defaultSortField(model);
  const dir = String(query.dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  const search = typeof query.q === 'string' ? query.q.trim() : '';

  return { filters, page, pageSize, sort, dir, search };
}

function defaultSortField(model) {
  const first = model.businessFields.find((f) => f.unique || ['string', 'integer', 'number'].includes(f.type));
  return first ? first.key : null;
}

function buildWhere(model, q) {
  const clauses = [];
  const params = [];

  for (const { field, op, value } of q.filters) {
    const col = `"${field.key}"`;
    const ftype = FIELD_TYPES[field.type];
    const cast = (v) => (ftype ? ftype.cast(v) : v);

    switch (op) {
      case 'eq':
        clauses.push(`${col} = ?`);
        params.push(cast(value));
        break;
      case 'ne':
        clauses.push(`(${col} IS NULL OR ${col} <> ?)`);
        params.push(cast(value));
        break;
      case 'gt':
        clauses.push(`${col} > ?`);
        params.push(cast(value));
        break;
      case 'gte':
        clauses.push(`${col} >= ?`);
        params.push(cast(value));
        break;
      case 'lt':
        clauses.push(`${col} < ?`);
        params.push(cast(value));
        break;
      case 'lte':
        clauses.push(`${col} <= ?`);
        params.push(cast(value));
        break;
      case 'like':
        clauses.push(`${col} LIKE ?`);
        params.push(`%${value}%`);
        break;
      case 'in':
        if (value.length === 0) {
          clauses.push('1 = 0');
        } else {
          clauses.push(`${col} IN (${value.map(() => '?').join(',')})`);
          params.push(...value.map(cast));
        }
        break;
      case 'isnull':
        clauses.push(`${col} IS NULL`);
        break;
      default:
        break;
    }
  }

  if (q.search) {
    const searchable = model.businessFields.filter(
      (f) => f.searchable || ['string', 'text', 'enum'].includes(f.type)
    );
    if (searchable.length) {
      clauses.push(`(${searchable.map((f) => `"${f.key}" LIKE ?`).join(' OR ')})`);
      for (let i = 0; i < searchable.length; i++) params.push(`%${q.search}%`);
    }
  }

  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

/** 把 DB 行按属性类型解码为 API 形状 */
export function decodeRow(model, row, { expand = false } = {}) {
  if (!row) return null;
  const out = { id: row.id };
  for (const f of model.businessFields) {
    let v = row[f.key];
    if (f.type === 'boolean') v = v === 1 || v === '1' || v === true;
    if (f.type === 'number' || f.type === 'integer') v = v == null ? null : Number(v);
    out[f.key] = v ?? null;
    if (f.type === 'relation') out[`${f.key}_id`] = v ?? null;
  }
  out.created_at = row.created_at;
  out.updated_at = row.updated_at;
  if (expand) out._display = displayLabel(model, out);
  return out;
}

/**
 * 把 JS 值转成 node:sqlite 能绑定的类型。
 * node:sqlite 只接受 null / number / bigint / string / Uint8Array / Buffer，
 * 所以布尔值一律转成 0/1，我们要保持与驱动无关的健壮性。
 */
export function toBindable(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string') return v;
  if (v instanceof Uint8Array) return v;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export function displayLabel(model, rec) {
  const preferred = ['name', 'title', 'code', 'label', 'sn'];
  for (const k of preferred) {
    if (model.businessFieldMap[k] && rec[k]) return String(rec[k]);
  }
  const firstStr = model.businessFields.find((f) => f.type === 'string' && rec[f.key]);
  return firstStr ? String(rec[firstStr.key]) : String(rec.id ?? '');
}

/** 查询列表 */
export function listRecords(modelKey, query, opts = {}) {
  const model = getModel(modelKey);
  if (!model) throw new HttpError(404, `模型 "${modelKey}" 不存在`);

  const q = parseQuery(model, query);
  const { sql: whereSql, params } = buildWhere(model, q);
  const table = dataTableName(modelKey);

  const total = Number(db.get(`SELECT COUNT(*) AS c FROM ${table} ${whereSql}`, ...params)?.c ?? 0);

  const orderSql = q.sort ? `ORDER BY "${q.sort}" ${q.dir}` : 'ORDER BY created_at DESC';
  const limit = q.all === 1 || query.all === '1' ? 1000 : q.pageSize;
  const offset = q.all === 1 || query.all === '1' ? 0 : (q.page - 1) * q.pageSize;

  const rows = db.all(
    `SELECT * FROM ${table} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset
  );

  const items = rows.map((r) => decodeRow(model, r));
  const expandFields = model.businessFields.filter((f) => f.type === 'relation');
  if (expandFields.length && opts.expand !== false) attachRefLabels(model, items, expandFields);

  return {
    items,
    total,
    page: q.page,
    pageSize: q.pageSize,
    pages: Math.max(1, Math.ceil(total / q.pageSize)),
  };
}

/** 批量填充引用显示名，避免 N+1 */
export function attachRefLabels(model, items, relFields) {
  for (const f of relFields) {
    const ids = [...new Set(items.map((i) => i[f.key]).filter(Boolean))];
    if (!ids.length) continue;
    const ref = getModel(f.refModel);
    if (!ref) continue;
    const table = dataTableName(f.refModel);
    const placeholders = ids.map(() => '?').join(',');
    let rows;
    try {
      rows = db.all(`SELECT * FROM ${table} WHERE id IN (${placeholders})`, ...ids);
    } catch {
      continue;
    }
    const map = {};
    for (const r of rows) {
      const dec = decodeRow(ref, r);
      // ref_display 支持 "field1 field2" 多个字段拼接
      const label = f.refDisplay
        ? f.refDisplay
            .split(/\s+/)
            .map((k) => dec[k] ?? '')
            .filter(Boolean)
            .join(' ')
        : displayLabel(ref, dec);
      map[r.id] = { id: r.id, label, raw: dec };
    }
    for (const it of items) {
      const hit = it[f.key] ? map[it[f.key]] : null;
      it[`${f.key}_ref`] = hit || null;
    }
  }
  return items;
}

export function getRecord(modelKey, id) {
  const model = getModel(modelKey);
  if (!model) throw new HttpError(404, `模型 "${modelKey}" 不存在`);
  const row = db.get(`SELECT * FROM ${dataTableName(modelKey)} WHERE id = ?`, id);
  if (!row) throw new HttpError(404, `记录不存在：${id}`);
  const rec = decodeRow(model, row);
  const rels = model.businessFields.filter((f) => f.type === 'relation');
  attachRefLabels(model, [rec], rels);
  return rec;
}

/** 按属性类型 + 约束校验并规范化入参 */
export function normalizeInput(model, input, { partial = false } = {}) {
  const errors = [];
  const out = {};

  for (const f of model.businessFields) {
    const present = Object.prototype.hasOwnProperty.call(input, f.key);
    if (!present && partial) continue;

    let raw = present ? input[f.key] : f.defaultValue;
    const ftype = FIELD_TYPES[f.type];
    if (!ftype) {
      errors.push(`属性 ${f.key} 类型未知`);
      continue;
    }

    if (raw === '' || raw === undefined) raw = null;

    if (raw === null) {
      if (f.required && !partial) errors.push(`「${f.label}」为必填项`);
      out[f.key] = null;
      continue;
    }

    const err = ftype.validate(raw, f);
    if (err) {
      errors.push(`「${f.label}」${err}`);
      continue;
    }
    // 枚举值必须在选项内
    if (f.type === 'enum' && f.options.length) {
      const values = f.options.map((o) => (typeof o === 'string' ? o : o.value));
      const casted = ftype.cast(raw);
      if (casted != null && !values.includes(casted)) {
        errors.push(`「${f.label}」的值 "${casted}" 不在可选项内（${values.join(' / ')}）`);
        continue;
      }
    }
    if (f.type === 'relation') {
      const refModel = getModel(f.refModel);
      if (refModel) {
        const fid = ftype.cast(raw);
        const exists = db.get(`SELECT id FROM ${dataTableName(f.refModel)} WHERE id = ?`, fid);
        if (!exists) {
          errors.push(`「${f.label}」引用的记录不存在`);
          continue;
        }
      }
    }
    out[f.key] = f.type === 'boolean' ? ftype.cast(raw) : ftype.cast(raw);
  }

  return { ok: errors.length === 0, errors, values: out };
}

function checkUnique(model, values, excludeId = null) {
  const errors = [];
  for (const f of model.businessFields) {
    if (!f.unique) continue;
    const v = values[f.key];
    if (v == null) continue;
    const row = excludeId
      ? db.get(
          `SELECT id FROM ${dataTableName(model.key)} WHERE "${f.key}" = ? AND id <> ?`,
          v,
          excludeId
        )
      : db.get(`SELECT id FROM ${dataTableName(model.key)} WHERE "${f.key}" = ?`, v);
    if (row) errors.push(`「${f.label}」的值 "${v}" 已存在，必须唯一`);
  }
  return errors;
}

export function createRecord(modelKey, input) {
  const model = getModel(modelKey);
  if (!model) throw new HttpError(404, `模型 "${modelKey}" 不存在`);

  const { ok, errors, values } = normalizeInput(model, input);
  if (!ok) throw new HttpError(422, '数据校验未通过', errors);

  const uniq = checkUnique(model, values);
  if (uniq.length) throw new HttpError(409, '唯一性校验未通过', uniq);

  const id = randomUUID();
  const cols = ['id', ...Object.keys(values)];
  const ph = cols.map(() => '?').join(',');
  const params = [id, ...Object.values(values).map(toBindable)];

  db.run(
    `INSERT INTO ${dataTableName(modelKey)} (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${ph})`,
    ...params
  );
  return getRecord(modelKey, id);
}

export function updateRecord(modelKey, id, input) {
  const model = getModel(modelKey);
  if (!model) throw new HttpError(404, `模型 "${modelKey}" 不存在`);
  const exists = db.get(`SELECT id FROM ${dataTableName(modelKey)} WHERE id = ?`, id);
  if (!exists) throw new HttpError(404, `记录不存在：${id}`);

  const { ok, errors, values } = normalizeInput(model, input, { partial: true });
  if (!ok) throw new HttpError(422, '数据校验未通过', errors);

  const uniq = checkUnique(model, values, id);
  if (uniq.length) throw new HttpError(409, '唯一性校验未通过', uniq);

  const keys = Object.keys(values);
  if (!keys.length) return getRecord(modelKey, id);

  const setSql = keys.map((k) => `"${k}" = ?`).join(', ');
  db.run(
    `UPDATE ${dataTableName(modelKey)} SET ${setSql}, updated_at = datetime('now') WHERE id = ?`,
    ...Object.values(values).map(toBindable),
    id
  );
  return getRecord(modelKey, id);
}

export function deleteRecord(modelKey, id) {
  const model = getModel(modelKey);
  if (!model) throw new HttpError(404, `模型 "${modelKey}" 不存在`);

  // 删除前检查是否被其他模型引用
  const refs = modelRefs(modelKey);
  const blocked = [];
  for (const { model: refModel, field } of refs) {
    const row = db.get(
      `SELECT id FROM ${dataTableName(refModel.key)} WHERE "${field.key}" = ? LIMIT 1`,
      id
    );
    if (row) blocked.push(`${refModel.label}.${field.label}`);
  }
  if (blocked.length) {
    throw new HttpError(409, '该记录仍被引用，无法删除', blocked);
  }

  const r = db.run(`DELETE FROM ${dataTableName(modelKey)} WHERE id = ?`, id);
  if (r.changes === 0) throw new HttpError(404, `记录不存在：${id}`);
  return { ok: true, id };
}

/** 找出所有引用了指定模型的地方 */
export function modelRefs(modelKey) {
  const out = [];
  const graph = (query) => query;
  const models = db.all(`SELECT key FROM forge_meta_model`);
  for (const m of models) {
    const fields = db.all(
      `SELECT key, label FROM forge_meta_field WHERE model_key = ? AND ref_model = ?`,
      m.key,
      modelKey
    );
    for (const f of fields) {
      const full = getModel(m.key);
      const field = full?.businessFieldMap[f.key];
      if (field) out.push({ model: full, field });
    }
  }
  return out;
}

/** 统计：每个模型的记录数（用于首页仪表盘） */
export function modelCounts() {
  const models = db.all(`SELECT key FROM forge_meta_model ORDER BY nav_order, key`);
  const out = [];
  for (const { key } of models) {
    try {
      const c = db.get(`SELECT COUNT(*) AS c FROM ${dataTableName(key)}`);
      out.push({ modelKey: key, count: Number(c?.c ?? 0) });
    } catch {
      out.push({ modelKey: key, count: 0 });
    }
  }
  return out;
}
