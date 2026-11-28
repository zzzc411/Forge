/**
 * 属性类型系统。
 * 每一种类型声明：SQL 列类型、值校验、展示格式化、以及是否可参与搜索。
 */
export const FIELD_TYPES = {
  string: {
    sql: 'TEXT',
    label: '文本',
    validate: (v) => (typeof v === 'string' ? null : '必须是文本'),
    cast: (v) => (v == null ? null : String(v)),
  },
  text: {
    sql: 'TEXT',
    label: '长文本',
    validate: (v) => (typeof v === 'string' ? null : '必须是文本'),
    cast: (v) => (v == null ? null : String(v)),
  },
  number: {
    sql: 'REAL',
    label: '数字',
    validate: (v) => (typeof v === 'number' && Number.isFinite(v) ? null : '必须是数字'),
    cast: (v) => {
      if (v === '' || v == null) return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    },
  },
  integer: {
    sql: 'INTEGER',
    label: '整数',
    validate: (v) => (Number.isInteger(Number(v)) ? null : '必须是整数'),
    cast: (v) => {
      if (v === '' || v == null) return null;
      const n = Number(v);
      return Number.isFinite(n) ? Math.round(n) : null;
    },
  },
  boolean: {
    sql: 'INTEGER',
    label: '开关',
    validate: () => null,
    cast: (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0),
  },
  date: {
    sql: 'TEXT',
    label: '日期',
    validate: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? null : '日期格式应为 YYYY-MM-DD'),
    cast: (v) => (v ? String(v).slice(0, 10) : null),
  },
  datetime: {
    sql: 'TEXT',
    label: '日期时间',
    validate: () => null,
    cast: (v) => (v ? String(v) : null),
  },
  enum: {
    sql: 'TEXT',
    label: '枚举',
    validate: (v) => (typeof v === 'string' ? null : '必须是字符串'),
    cast: (v) => (v == null ? null : String(v)),
  },
  relation: {
    sql: 'TEXT',
    label: '引用',
    validate: (v) => (typeof v === 'string' || typeof v === 'number' ? null : '必须是引用 ID'),
    cast: (v) => (v == null || v === '' ? null : String(v)),
  },
};

export const FIELD_TYPE_LIST = Object.keys(FIELD_TYPES);

/** 会被自动追加到每个模型的系统列（不可由用户定义覆盖） */
export const SYSTEM_FIELDS = [
  { key: 'id', label: 'ID', type: 'string', listable: false, system: true },
  { key: 'created_at', label: '创建时间', type: 'datetime', listable: false, system: true },
  { key: 'updated_at', label: '更新时间', type: 'datetime', listable: false, system: true },
];

export const VIEW_KINDS = ['list', 'form', 'detail'];

/**
 * 校验一个属性定义。
 * 返回 { ok, errors[], field } —— field 是规范化后的结果。
 */
export function normalizeField(raw, modelKey) {
  const errors = [];
  const key = String(raw?.key ?? '').trim();
  const label = String(raw?.label ?? '').trim() || key;
  const type = String(raw?.type ?? 'string').trim();

  if (!/^[a-z][a-z0-9_]{0,63}$/.test(key)) {
    errors.push(`属性 key "${key}" 不合法：需小写字母开头，仅含小写字母、数字、下划线`);
  }
  if (!FIELD_TYPES[type]) {
    errors.push(`属性类型 "${type}" 不受支持，可选：${FIELD_TYPE_LIST.join(', ')}`);
  }
  if (SYSTEM_FIELDS.some((f) => f.key === key)) {
    errors.push(`属性 key "${key}" 与系统列冲突`);
  }
  if (type === 'relation' && !raw?.ref_model) {
    errors.push(`引用类型属性 "${key}" 必须指定 ref_model（引用的模型）`);
  }
  if (type === 'enum') {
    const opts = parseOptions(raw?.options_json ?? raw?.options);
    if (opts.length === 0) errors.push(`枚举类型属性 "${key}" 必须至少有一个选项`);
    raw = { ...raw, options_json: JSON.stringify(opts) };
  }
  if (raw?.ref_model === modelKey) {
    // 允许自引用（如 BOM 的父件），不报错
  }

  return {
    ok: errors.length === 0,
    errors,
    field: {
      model_key: modelKey,
      key,
      label,
      type,
      required: raw?.required ? 1 : 0,
      unique_flag: raw?.unique_flag ? 1 : 0,
      searchable: raw?.searchable ? 1 : 0,
      listable: raw?.listable === undefined ? 1 : raw.listable ? 1 : 0,
      default_value: raw?.default_value ?? null,
      options_json: raw?.options_json ?? null,
      ref_model: raw?.ref_model ?? null,
      ref_display: raw?.ref_display ?? null,
      help_text: raw?.help_text ?? '',
      field_order: Number(raw?.field_order ?? 100),
    },
  };
}

export function parseOptions(v) {
  if (v == null || v === '') return [];
  if (Array.isArray(v)) return v;
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return String(v)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
}
