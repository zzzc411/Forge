/**
 * 元模型仓库（Meta Repository）。
 *
 * 负责把 forge_meta_* 表中的扁平行，组装成引擎需要的完整模型对象：
 *   Model { key, label, pluralLabel, icon, fields[], views{} }
 *
 * 所有装配结果都带缓存版本号，元模型变更时 bump 版本使缓存失效。
 */
import { db, logChange } from '../db.js';
import { normalizeField, parseOptions, SYSTEM_FIELDS, VIEW_KINDS } from './types.js';
import { rearm } from '../engine/watchdog.js';

let cacheVersion = 0;
let cache = null;

export function bumpVersion() {
  cacheVersion += 1;
  cache = null;
  return cacheVersion;
}
export function currentVersion() {
  return cacheVersion;
}

function rowToModel(row) {
  return {
    key: row.key,
    label: row.label,
    pluralLabel: row.plural_label,
    icon: row.icon,
    description: row.description,
    domain: row.domain,
    navOrder: row.nav_order,
    isSystem: !!row.is_system,
    sequencer: !!row.sequencer,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    fields: [],
    views: {},
    services: [],
  };
}

function rowToField(row) {
  return {
    key: row.key,
    label: row.label,
    type: row.type,
    required: !!row.required,
    unique: !!row.unique_flag,
    searchable: !!row.searchable,
    listable: !!row.listable,
    defaultValue: row.default_value,
    options: parseOptions(row.options_json),
    refModel: row.ref_model,
    refDisplay: row.ref_display,
    helpText: row.help_text,
    order: row.field_order,
    system: false,
  };
}

function rowToService(row) {
  return {
    key: row.key,
    modelKey: row.model_key,
    label: row.label,
    kind: row.kind,
    body: row.body,
    params: safeJson(row.params_json, []),
    method: row.method,
    path: row.path,
  };
}

function safeJson(v, fallback) {
  if (v == null) return fallback;
  try {
    return JSON.parse(v);
  } catch {
    return fallback;
  }
}

/**
 * 返回完整元模型图谱 { models: {key: Model}, order: [key] }。
 * 有缓存时直接返回缓存。
 */
export function getMetaGraph({ force = false } = {}) {
  if (cache && !force) return cache;

  const modelRows = db.all(`SELECT * FROM forge_meta_model ORDER BY nav_order, key`);
  const fieldRows = db.all(`SELECT * FROM forge_meta_field ORDER BY field_order, key`);
  const viewRows = db.all(`SELECT * FROM forge_meta_view`);
  const serviceRows = db.all(`SELECT * FROM forge_meta_service ORDER BY key`);

  const models = {};
  for (const r of modelRows) models[r.key] = rowToModel(r);

  for (const fr of fieldRows) {
    models[fr.model_key]?.fields.push(rowToField(fr));
  }

  // 业务字段在前，系统字段始终排在末尾（系统字段不参与 list 表格默认列）
  for (const m of Object.values(models)) {
    m.businessFields = m.fields.slice();
    m.fields = [...m.fields, ...SYSTEM_FIELDS.map((f) => ({ ...f }))];
    m.fieldMap = Object.fromEntries(m.fields.map((f) => [f.key, f]));
    m.businessFieldMap = Object.fromEntries(m.businessFields.map((f) => [f.key, f]));
  }

  for (const vr of viewRows) {
    const m = models[vr.model_key];
    if (!m) continue;
    m.views[vr.kind] = {
      key: vr.key,
      modelKey: vr.model_key,
      kind: vr.kind,
      label: vr.label,
      definition: safeJson(vr.definition_json, {}),
    };
  }

  for (const sr of serviceRows) {
    const svc = rowToService(sr);
    if (sr.model_key && models[sr.model_key]) models[sr.model_key].services.push(svc);
  }

  // 为每个模型补齐缺省视图（即便建模器里没画视图，也能铸出可用页面）
  for (const m of Object.values(models)) {
    for (const kind of VIEW_KINDS) {
      if (!m.views[kind]) {
        m.views[kind] = {
          key: `${m.key}.${kind}`,
          modelKey: m.key,
          kind,
          label: kind === 'list' ? m.pluralLabel : kind === 'form' ? `编辑${m.label}` : `${m.label}详情`,
          definition: {},
          implicit: true,
        };
      }
    }
  }

  cache = {
    models,
    order: modelRows.map((r) => r.key),
    version: cacheVersion,
  };
  return cache;
}

export function getModel(key) {
  return getMetaGraph().models[key] ?? null;
}

// ---------------------------------------------------------------------------
// 模型 CRUD
// ---------------------------------------------------------------------------

export function createModel(input, actor = 'studio') {
  const key = String(input?.key ?? '').trim();
  const errors = [];
  if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) {
    errors.push('模型 key 需小写字母开头，仅含小写字母、数字、下划线');
  }
  if (!key.endsWith('s')) {
    errors.push('模型 key 建议使用复数形式（如 materials）');
  }
  if (db.get('SELECT key FROM forge_meta_model WHERE key = ?', key)) {
    errors.push(`模型 "${key}" 已存在`);
  }
  if (errors.length) return { ok: false, errors };

  db.run(
    `INSERT INTO forge_meta_model (key, label, plural_label, icon, description, domain, nav_order, is_system, sequencer)
     VALUES (?,?,?,?,?,?,?,0,?)`,
    key,
    input.label || key,
    input.pluralLabel || input.label || key,
    input.icon || 'box',
    input.description || '',
    input.domain || 'default',
    Number(input.navOrder ?? 100),
    input.sequencer ? 1 : 0
  );
  logChange('model.create', key, input, actor);
  bumpVersion();
  ensureDataTable(key);
  return { ok: true, model: getModel(key) };
}

export function updateModel(key, patch, actor = 'studio') {
  const existing = db.get('SELECT * FROM forge_meta_model WHERE key = ?', key);
  if (!existing) return { ok: false, errors: [`模型 "${key}" 不存在`] };
  db.run(
    `UPDATE forge_meta_model SET label=?, plural_label=?, icon=?, description=?, nav_order=?, sequencer=?, updated_at=datetime('now')
     WHERE key=?`,
    patch.label ?? existing.label,
    patch.pluralLabel ?? patch.plural_label ?? existing.plural_label,
    patch.icon ?? existing.icon,
    patch.description ?? existing.description,
    patch.navOrder ?? patch.nav_order ?? existing.nav_order,
    patch.sequencer === undefined ? existing.sequencer : patch.sequencer ? 1 : 0,
    key
  );
  logChange('model.update', key, patch, actor);
  bumpVersion();
  return { ok: true, model: getModel(key) };
}

export function deleteModel(key, actor = 'studio') {
  const existing = db.get('SELECT * FROM forge_meta_model WHERE key = ?', key);
  if (!existing) return { ok: false, errors: [`模型 "${key}" 不存在`] };
  if (existing.is_system) return { ok: false, errors: [`系统模型 "${key}" 不可删除`] };

  // 检查是否有其他模型引用它
  const refs = db.all(
    `SELECT model_key, key FROM forge_meta_field WHERE ref_model = ? AND model_key <> ?`,
    key,
    key
  );
  if (refs.length) {
    return {
      ok: false,
      errors: [
        `模型 "${key}" 正被引用，无法删除：` +
          refs.map((r) => `${r.model_key}.${r.key}`).join('、'),
      ],
    };
  }

  db.tx(() => {
    db.run('DELETE FROM forge_meta_field WHERE model_key = ?', key);
    db.run('DELETE FROM forge_meta_view WHERE model_key = ?', key);
    db.run('DELETE FROM forge_meta_service WHERE model_key = ?', key);
    db.run('DELETE FROM forge_meta_model WHERE key = ?', key);
    db.run(`DROP TABLE IF EXISTS ${dataTableName(key)}`);
  });
  logChange('model.delete', key, null, actor);
  bumpVersion();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 属性 CRUD
// ---------------------------------------------------------------------------

export function upsertField(modelKey, raw, actor = 'studio') {
  const model = getModel(modelKey);
  if (!model) return { ok: false, errors: [`模型 "${modelKey}" 不存在`] };

  const { ok, errors, field } = normalizeField(raw, modelKey);
  if (!ok) return { ok: false, errors };

  if (field.ref_model && !db.get('SELECT key FROM forge_meta_model WHERE key = ?', field.ref_model)) {
    return { ok: false, errors: [`ref_model "${field.ref_model}" 不存在`] };
  }

  const exists = db.get(
    'SELECT id FROM forge_meta_field WHERE model_key = ? AND key = ?',
    modelKey,
    field.key
  );

  // 未显式指定 field_order 时，按「添加顺序」追加到末尾，
  // 这样属性列表的顺序就是开发者定义的顺序，而不是字母顺序。
  if (!exists && (raw?.field_order === undefined || raw?.field_order === null)) {
    const maxOrder = db.get(
      'SELECT MAX(field_order) AS m FROM forge_meta_field WHERE model_key = ?',
      modelKey
    );
    field.field_order = (Number(maxOrder?.m) || 0) + 10;
  }

  db.tx(() => {
    if (exists) {
      db.run(
        `UPDATE forge_meta_field SET label=?, type=?, required=?, unique_flag=?, searchable=?, listable=?,
           default_value=?, options_json=?, ref_model=?, ref_display=?, help_text=?, field_order=?,
           updated_at=datetime('now')
         WHERE model_key=? AND key=?`,
        field.label,
        field.type,
        field.required,
        field.unique_flag,
        field.searchable,
        field.listable,
        field.default_value,
        field.options_json,
        field.ref_model,
        field.ref_display,
        field.help_text,
        field.field_order,
        modelKey,
        field.key
      );
    } else {
      db.run(
        `INSERT INTO forge_meta_field (model_key, key, label, type, required, unique_flag, searchable, listable,
           default_value, options_json, ref_model, ref_display, help_text, field_order)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        modelKey,
        field.key,
        field.label,
        field.type,
        field.required,
        field.unique_flag,
        field.searchable,
        field.listable,
        field.default_value,
        field.options_json,
        field.ref_model,
        field.ref_display,
        field.help_text,
        field.field_order
      );
      // 同步物理表结构（新列）
      syncDataTable(modelKey);
    }
  });

  logChange(exists ? 'field.update' : 'field.create', `${modelKey}.${field.key}`, field, actor);
  bumpVersion();
  return { ok: true, model: getModel(modelKey) };
}

export function deleteField(modelKey, fieldKey, actor = 'studio') {
  const f = db.get('SELECT * FROM forge_meta_field WHERE model_key=? AND key=?', modelKey, fieldKey);
  if (!f) return { ok: false, errors: [`属性 "${fieldKey}" 不存在`] };
  db.run('DELETE FROM forge_meta_field WHERE model_key=? AND key=?', modelKey, fieldKey);
  logChange('field.delete', `${modelKey}.${fieldKey}`, null, actor);
  bumpVersion();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 视图 CRUD
// ---------------------------------------------------------------------------

export function upsertView(modelKey, kind, definition, actor = 'studio', label) {
  if (!db.get('SELECT key FROM forge_meta_model WHERE key = ?', modelKey)) {
    return { ok: false, errors: [`模型 "${modelKey}" 不存在`] };
  }
  if (!VIEW_KINDS.includes(kind)) {
    return { ok: false, errors: [`视图类型 "${kind}" 不受支持，可选：${VIEW_KINDS.join(', ')}`] };
  }
  const key = `${modelKey}.${kind}`;
  const lbl = label || kind;
  const json = typeof definition === 'string' ? definition : JSON.stringify(definition ?? {});
  try {
    JSON.parse(json);
  } catch {
    return { ok: false, errors: ['视图定义必须是合法 JSON'] };
  }
  const exists = db.get('SELECT key FROM forge_meta_view WHERE key = ?', key);
  if (exists) {
    db.run(
      `UPDATE forge_meta_view SET definition_json=?, label=?, updated_at=datetime('now') WHERE key=?`,
      json,
      lbl,
      key
    );
  } else {
    db.run(
      `INSERT INTO forge_meta_view (key, model_key, kind, label, definition_json) VALUES (?,?,?,?,?)`,
      key,
      modelKey,
      kind,
      lbl,
      json
    );
  }
  logChange('view.upsert', key, definition, actor);
  bumpVersion();
  return { ok: true };
}

export function deleteView(modelKey, kind, actor = 'studio') {
  db.run('DELETE FROM forge_meta_view WHERE model_key=? AND kind=?', modelKey, kind);
  logChange('view.delete', `${modelKey}.${kind}`, null, actor);
  bumpVersion();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 服务 CRUD
// ---------------------------------------------------------------------------

export function upsertService(input, actor = 'studio') {
  const key = String(input?.key ?? '').trim();
  const errors = [];
  if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) errors.push('服务 key 需小写字母开头，仅含小写字母、数字、下划线');
  if (input?.model_key && !db.get('SELECT key FROM forge_meta_model WHERE key=?', input.model_key)) {
    errors.push(`模型 "${input.model_key}" 不存在`);
  }
  if (input?.kind === 'script') {
    // 语法检查：把函数体包进 async 函数编译一次
    try {
      // eslint-disable-next-line no-new-func
      new Function('return (async function(ctx){' + (input.body || '') + '\n})');
    } catch (e) {
      errors.push(`服务脚本语法错误：${e.message}`);
    }
  }
  if (errors.length) return { ok: false, errors };

  const exists = db.get('SELECT key FROM forge_meta_service WHERE key = ?', key);
  if (exists) {
    db.run(
      `UPDATE forge_meta_service SET model_key=?, label=?, kind=?, body=?, params_json=?, method=?, path=?,
         updated_at=datetime('now') WHERE key=?`,
      input.model_key ?? null,
      input.label || key,
      input.kind || 'script',
      input.body || '',
      JSON.stringify(input.params ?? []),
      input.method || 'POST',
      input.path || null,
      key
    );
  } else {
    db.run(
      `INSERT INTO forge_meta_service (key, model_key, label, kind, body, params_json, method, path)
       VALUES (?,?,?,?,?,?,?,?)`,
      key,
      input.model_key ?? null,
      input.label || key,
      input.kind || 'script',
      input.body || '',
      JSON.stringify(input.params ?? []),
      input.method || 'POST',
      input.path || null
    );
  }
  logChange(exists ? 'service.update' : 'service.create', key, input, actor);
  // 重新保存即解除熔断（开发者已修复脚本）
  if (exists && input?.kind !== 'codemod') rearm(key);
  bumpVersion();
  return { ok: true };
}

export function deleteService(key, actor = 'studio') {
  db.run('DELETE FROM forge_meta_service WHERE key=?', key);
  logChange('service.delete', key, null, actor);
  bumpVersion();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// 物理表管理
// ---------------------------------------------------------------------------

export function dataTableName(modelKey) {
  return `forge_data_${modelKey}`;
}

/** 建表（已存在则跳过） */
export function ensureDataTable(modelKey) {
  const model = getModel(modelKey);
  if (!model) return;
  const cols = model.businessFields
    .map((f) => `"${f.key}" ${sqlTypeOf(f.type)}`)
    .join(',\n      ');
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${dataTableName(modelKey)} (
      id TEXT PRIMARY KEY,
      ${cols}${cols ? ',' : ''}
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // 索引：唯一致的唯一索引、可搜索列
  for (const f of model.businessFields) {
    const idx = `idx_${modelKey}_${f.key}`;
    try {
      if (f.unique) {
        db.exec(
          `CREATE UNIQUE INDEX IF NOT EXISTS ${idx} ON ${dataTableName(modelKey)}("${f.key}") WHERE "${f.key}" IS NOT NULL`
        );
      } else if (f.type === 'relation') {
        db.exec(`CREATE INDEX IF NOT EXISTS ${idx} ON ${dataTableName(modelKey)}("${f.key}")`);
      }
    } catch {
      /* 索引可能因脏数据创建失败，不阻断 */
    }
  }
}

/** 增量同步：补齐缺失列（SQLite 支持 ADD COLUMN） */
export function syncDataTable(modelKey) {
  // 必须先让缓存失效，否则 getModel 拿到的还是加字段前的旧模型
  bumpVersion();
  const model = getModel(modelKey);
  if (!model) return;
  ensureDataTable(modelKey);
  const table = dataTableName(modelKey);
  const existing = new Set(db.all(`PRAGMA table_info(${table})`).map((c) => c.name));
  for (const f of model.businessFields) {
    if (!existing.has(f.key)) {
      try {
        db.exec(`ALTER TABLE ${table} ADD COLUMN "${f.key}" ${sqlTypeOf(f.type)}`);
      } catch (e) {
        console.warn(`[meta] 无法补列 ${modelKey}.${f.key}: ${e.message}`);
      }
    }
  }
  ensureDataTable(modelKey);
}

function sqlTypeOf(type) {
  switch (type) {
    case 'number':
      return 'REAL';
    case 'integer':
    case 'boolean':
      return 'INTEGER';
    case 'date':
    case 'datetime':
      return 'TEXT';
    default:
      return 'TEXT';
  }
}

/** 确保所有模型的物理表都存在（启动时调用） */
export function ensureAllDataTables() {
  const g = getMetaGraph({ force: true });
  for (const key of g.order) {
    try {
      syncDataTable(key);
    } catch (e) {
      console.warn(`[meta] 建表失败 ${key}: ${e.message}`);
    }
  }
}
