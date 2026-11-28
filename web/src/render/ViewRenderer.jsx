/**
 * 视图渲染器（ViewRenderer）。
 *
 * 这是「动态渲染视图」的实现核心：
 * 页面上的每一个字段、列、排序、搜索框，全部来自元模型，
 * 没有一行代码写死某个业务模型。
 *
 * 三类视图：
 *   list   —— 表格 + 工具栏 + 分页
 *   form   —— 按字段类型自动选择控件（文本/数字/日期/枚举/引用选择器）
 *   detail —— 只读键值对，引用字段显示链接
 *
 * 视图定义（forge_meta_view.definition_json）可以覆盖默认行为：
 *   { columns: [...], formLayout: 'single'|'double', sections: [...], orderBy, pageSize }
 */
import { useEffect, useMemo, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { Icon } from '../components/Icon.jsx';

/* ========================================================================== */
/* 列表视图                                                                    */
/* ========================================================================== */

export function ListView({ schema, view }) {
  const navigate = useNavigate();
  const def = view?.definition ?? {};

  const columns = useMemo(() => resolveColumns(schema, def), [schema, def]);
  const pageSize = Number(def.pageSize) || 20;

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(def.orderBy || null);
  const [dir, setDir] = useState(def.orderDir || 'asc');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get(
        `/api/data/${schema.key}` +
          qs({ page, pageSize, sort, dir, q, ...filters, ...(def.filterParams ?? {}) })
      );
      setRows(data.items);
      setTotal(data.total);
      setPages(data.pages);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [schema.key, page, pageSize, sort, dir, q, filters, def.filterParams]);

  useEffect(() => {
    load();
  }, [load]);

  // 搜索输入防抖
  const [qInput, setQInput] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(qInput);
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [qInput]);

  const toggleSort = (col) => {
    if (sort === col) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(col);
      setDir('asc');
    }
    setPage(1);
  };

  const enumFilters = columns
    .filter((c) => c.field.type === 'enum' && c.field.options?.length)
    .slice(0, 2);

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <div className="eyebrow mono">
            {schema.key} · {total} 条记录
          </div>
          <h1>{schema.pluralLabel}</h1>
          {schema.description && <div className="desc">{schema.description}</div>}
        </div>
        <Link className="btn btn-primary" to={`/app/${schema.key}/new`}>
          <Icon name="plus" size={14} />
          新建{schema.label}
        </Link>
      </div>

      {error && (
        <div className="alert alert-error">
          <Icon name="x" size={16} />
          <div>{error}</div>
        </div>
      )}

      <div className="panel">
        <div className="toolbar">
          <div className="search-box">
            <Icon name="search" size={14} />
            <input
              type="search"
              placeholder={`搜索${schema.pluralLabel}…`}
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              aria-label={`搜索${schema.pluralLabel}`}
            />
          </div>

          {enumFilters.map((c) => (
            <select
              key={c.key}
              className="select"
              style={{ width: 130, minHeight: 30, height: 30 }}
              value={filters[c.key] ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                setFilters((f) => {
                  const next = { ...f };
                  if (v) next[c.key] = v;
                  else delete next[c.key];
                  return next;
                });
                setPage(1);
              }}
              aria-label={`按${c.field.label}筛选`}
            >
              <option value="">全部{c.field.label}</option>
              {c.field.options.map((o) => {
                const val = typeof o === 'string' ? o : o.value;
                const lbl = typeof o === 'string' ? o : o.label || o.value;
                return (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                );
              })}
            </select>
          ))}

          <div className="pager-spacer" />
          <button className="btn btn-sm btn-ghost" onClick={load} title="刷新">
            <Icon name="refresh" size={13} />
            刷新
          </button>
        </div>

        {loading && rows.length === 0 ? (
          <div className="empty">
            <div className="eyebrow mono">加载中…</div>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty">
            <Icon name={schema.icon} size={28} style={{ color: 'var(--steel-light)' }} />
            <h3 style={{ marginTop: 12 }}>还没有{schema.pluralLabel}</h3>
            <p>这个模型已经铸造完成，但目前一条数据都没有。</p>
            <Link className="btn btn-primary" to={`/app/${schema.key}/new`}>
              <Icon name="plus" size={14} />
              新建第一条{schema.label}
            </Link>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={c.sortable ? 'sortable' : ''}
                      onClick={c.sortable ? () => toggleSort(c.key) : undefined}
                      title={c.key}
                    >
                      {c.label}
                      {sort === c.key && (
                        <span style={{ marginLeft: 4, color: 'var(--brass)' }}>{dir === 'asc' ? '↑' : '↓'}</span>
                      )}
                    </th>
                  ))}
                  <th style={{ width: 90, textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((c) => (
                      <td key={c.key}>{renderCell(c.field, row)}</td>
                    ))}
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <Link
                        className="btn btn-sm btn-ghost"
                        to={`/app/${schema.key}/${row.id}/edit`}
                        title="编辑"
                      >
                        <Icon name="edit" size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {total > 0 && (
          <div className="pager">
            <span className="mono">
              第 {page} / {pages} 页 · 共 {total} 条
            </span>
            <div className="pager-spacer" />
            <button
              className="btn btn-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <Icon name="chevronLeft" size={13} />
              上一页
            </button>
            <button
              className="btn btn-sm"
              disabled={page >= pages}
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
            >
              下一页
              <Icon name="chevronRight" size={13} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function resolveColumns(schema, def) {
  if (Array.isArray(def.columns) && def.columns.length) {
    return def.columns
      .map((key) => {
        const field = schema.fields.find((f) => f.key === key);
        return field ? { key, label: field.label, field, sortable: true } : null;
      })
      .filter(Boolean);
  }
  return schema.fields
    .filter((f) => f.listable)
    .map((f) => ({ key: f.key, label: f.label, field: f, sortable: true }));
}

function renderCell(field, row) {
  const v = row[field.key];

  if (v === null || v === undefined || v === '') {
    return <span className="cell-empty">—</span>;
  }

  switch (field.type) {
    case 'relation': {
      const ref = row[`${field.key}_ref`];
      return ref ? (
        <Link
          to={`/app/${field.refModel}/${ref.id}`}
          style={{ color: 'var(--ink)', textDecoration: 'none', borderBottom: '1px dotted var(--steel-light)' }}
        >
          {ref.label}
        </Link>
      ) : (
        <span className="cell-empty">已删除</span>
      );
    }
    case 'enum': {
      const opt = field.options.find((o) => (typeof o === 'string' ? o : o.value) === v);
      const lbl = opt ? (typeof opt === 'string' ? opt : opt.label || opt.value) : v;
      return <span className="badge badge-brass">{lbl}</span>;
    }
    case 'boolean':
      return <span className={`badge ${v ? 'badge-brass' : ''}`}>{v ? '是' : '否'}</span>;
    case 'number':
    case 'integer':
      return <span className="mono">{formatNumber(v)}</span>;
    case 'date':
    case 'datetime':
      return <span className="mono">{String(v).replace('T', ' ').slice(0, 16)}</span>;
    case 'string':
    case 'text':
      return isCodeLike(field, v) ? <span className="cell-code">{v}</span> : String(v);
    default:
      return String(v);
  }
}

function isCodeLike(field, v) {
  return field.unique || /code|sn|no$/i.test(field.key) || /^[A-Z0-9][A-Z0-9\-_.]+$/.test(String(v));
}

function formatNumber(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

/* ========================================================================== */
/* 表单视图                                                                    */
/* ========================================================================== */

export function FormView({ schema, view, mode }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = mode === 'edit';
  const def = view?.definition ?? {};

  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [globalErr, setGlobalErr] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEdit);

  const visibleFields = useMemo(() => {
    const base = schema.fields;
    if (Array.isArray(def.formFields) && def.formFields.length) {
      return def.formFields.map((k) => base.find((f) => f.key === k)).filter(Boolean);
    }
    return base;
  }, [schema.fields, def.formFields]);

  useEffect(() => {
    if (!isEdit) {
      const init = {};
      for (const f of schema.fields) {
        init[f.key] = f.defaultValue ?? (f.type === 'boolean' ? false : '');
      }
      setValues(init);
      return;
    }
    (async () => {
      try {
        const rec = await api.get(`/api/data/${schema.key}/${id}`);
        setValues(rec);
      } catch (e) {
        setGlobalErr(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [isEdit, id, schema]);

  const setValue = (key, v) => {
    setValues((s) => ({ ...s, [key]: v }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setGlobalErr(null);
    setErrors({});

    const payload = {};
    for (const f of visibleFields) {
      const raw = values[f.key];
      if (raw === '' || raw === undefined) continue;
      payload[f.key] = raw;
    }

    try {
      if (isEdit) {
        await api.patch(`/api/data/${schema.key}/${id}`, payload);
      } else {
        await api.post(`/api/data/${schema.key}`, payload);
      }
      navigate(`/app/${schema.key}`);
    } catch (err) {
      if (err.details && Array.isArray(err.details)) {
        const map = {};
        for (const msg of err.details) {
          const hit = schema.fields.find((f) => msg.includes(`「${f.label}」`) || msg.includes(f.key));
          if (hit) map[hit.key] = msg;
        }
        setErrors(map);
        setGlobalErr(err.message);
      } else {
        setGlobalErr(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="empty">
        <div className="eyebrow mono">加载中…</div>
      </div>
    );
  }

  const layout = def.formLayout === 'single' ? 'single' : 'double';

  return (
    <>
      <div className="page-head">
        <Link className="btn btn-ghost" to={`/app/${schema.key}`} title="返回列表">
          <Icon name="arrowLeft" size={15} />
        </Link>
        <div className="page-head-main">
          <div className="eyebrow mono">{schema.key}</div>
          <h1>
            {isEdit ? `编辑${schema.label}` : `新建${schema.label}`}
          </h1>
        </div>
      </div>

      {globalErr && (
        <div className="alert alert-error">
          <Icon name="x" size={16} />
          <div>
            {globalErr}
            {Object.keys(errors).length > 0 && (
              <ul>
                {Object.values(errors).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <form onSubmit={submit} className="panel">
        <div
          className="form-grid"
          style={layout === 'single' ? { gridTemplateColumns: '1fr' } : undefined}
        >
          {visibleFields.map((f) => (
            <div className={`field ${isFullWidth(f) ? 'full' : ''}`} key={f.key}>
              <label htmlFor={`f-${f.key}`}>
                {f.label}
                {f.required && <span className="req">*</span>}
                <span className="key">{f.key}</span>
                {f.unique && <span className="badge badge-type">唯一</span>}
              </label>
              <FieldControl
                field={f}
                value={values[f.key]}
                onChange={(v) => setValue(f.key, v)}
                hasError={!!errors[f.key]}
              />
              {f.helpText && <div className="field-help">{f.helpText}</div>}
              {errors[f.key] && <div className="field-error">{errors[f.key]}</div>}
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '16px 24px',
            borderTop: '1px solid var(--line)',
            background: 'var(--blueprint-raised)',
          }}
        >
          <button className="btn btn-primary" type="submit" disabled={saving}>
            <Icon name="check" size={14} />
            {saving ? '保存中…' : isEdit ? '保存修改' : `创建${schema.label}`}
          </button>
          <button className="btn" type="button" onClick={() => navigate(`/app/${schema.key}`)}>
            取消
          </button>
        </div>
      </form>
    </>
  );
}

function isFullWidth(f) {
  return f.type === 'text' || (f.type === 'enum' && f.options.length > 4);
}

/** 按属性类型渲染控件 —— 这是「元数据驱动表单」的实现 */
export function FieldControl({ field, value, onChange, hasError, compact }) {
  const cls = `input ${hasError ? 'has-error' : ''}`;

  switch (field.type) {
    case 'text':
      return (
        <textarea
          id={`f-${field.key}`}
          className={`textarea ${hasError ? 'has-error' : ''}`}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.helpText || ''}
        />
      );

    case 'number':
    case 'integer':
      return (
        <input
          id={`f-${field.key}`}
          className={`${cls} mono`}
          type="number"
          step={field.type === 'integer' ? 1 : 'any'}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          placeholder={field.helpText || ''}
        />
      );

    case 'boolean':
      return (
        <label className="check-row">
          <input
            id={`f-${field.key}`}
            type="checkbox"
            checked={!!value}
            onChange={(e) => onChange(e.target.checked)}
          />
          <span>{value ? '是' : '否'}</span>
        </label>
      );

    case 'date':
      return (
        <input
          id={`f-${field.key}`}
          className={`${cls} mono`}
          type="date"
          value={value ? String(value).slice(0, 10) : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );

    case 'datetime':
      return (
        <input
          id={`f-${field.key}`}
          className={`${cls} mono`}
          type="datetime-local"
          value={value ? String(value).replace(' ', 'T').slice(0, 16) : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );

    case 'enum':
      return (
        <select
          id={`f-${field.key}`}
          className={`select ${hasError ? 'has-error' : ''}`}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">请选择…</option>
          {field.options.map((o) => {
            const val = typeof o === 'string' ? o : o.value;
            const lbl = typeof o === 'string' ? o : o.label || o.value;
            return (
              <option key={val} value={val}>
                {lbl}
              </option>
            );
          })}
        </select>
      );

    case 'relation':
      return (
        <RelationPicker
          field={field}
          value={value}
          onChange={onChange}
          hasError={hasError}
          compact={compact}
        />
      );

    default:
      return (
        <input
          id={`f-${field.key}`}
          className={cls}
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.helpText || ''}
        />
      );
  }
}

/**
 * 引用选择器：按 refModel 动态加载候选记录。
 * 候选列表本身也是元模型驱动的 —— 换一个 refModel 就换一批候选。
 */
function RelationPicker({ field, value, onChange, hasError, compact }) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api.get(`/api/data/${field.refModel}?pageSize=200`);
        if (!alive) return;
        setOptions(
          data.items.map((it) => ({
            id: it.id,
            label:
              (field.refDisplay &&
                field.refDisplay
                  .split(/\s+/)
                  .map((k) => it[k] ?? '')
                  .filter(Boolean)
                  .join(' ')) ||
              it.name ||
              it.code ||
              it.id.slice(0, 8),
          }))
        );
      } catch {
        if (alive) setOptions([]);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [field.refModel, field.refDisplay]);

  const shown = filter
    ? options.filter((o) => o.label.toLowerCase().includes(filter.toLowerCase()))
    : options;

  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input
        className={`input ${hasError ? 'has-error' : ''}`}
        style={{ flex: 1 }}
        type="text"
        placeholder={compact ? '筛选…' : `筛选${field.label}…`}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        aria-label={`筛选${field.label}`}
      />
      <select
        id={`f-${field.key}`}
        className={`select ${hasError ? 'has-error' : ''}`}
        style={{ flex: 2 }}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{loading ? '加载中…' : '请选择…'}</option>
        {shown.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ========================================================================== */
/* 详情视图                                                                    */
/* ========================================================================== */

export function DetailView({ schema, view }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const def = view?.definition ?? {};
  const [rec, setRec] = useState(null);
  const [error, setError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setRec(await api.get(`/api/data/${schema.key}/${id}`));
      } catch (e) {
        setError(e.message);
      }
    })();
  }, [schema.key, id]);

  const fields = useMemo(() => {
    if (Array.isArray(def.detailFields) && def.detailFields.length) {
      return def.detailFields.map((k) => schema.fields.find((f) => f.key === k)).filter(Boolean);
    }
    return schema.fields;
  }, [schema.fields, def.detailFields]);

  const remove = async () => {
    if (!confirm(`确定删除这条${schema.label}吗？此操作不可撤销。`)) return;
    setDeleting(true);
    try {
      await api.del(`/api/data/${schema.key}/${id}`);
      navigate(`/app/${schema.key}`);
    } catch (e) {
      setError(e.message + (e.details ? `：${e.details.join('、')}` : ''));
      setDeleting(false);
    }
  };

  if (error) {
    return (
      <div className="alert alert-error">
        <Icon name="x" size={16} />
        <div>{error}</div>
      </div>
    );
  }

  if (!rec) {
    return (
      <div className="empty">
        <div className="eyebrow mono">加载中…</div>
      </div>
    );
  }

  const title = rec.name || rec.code || rec.title || `${schema.label}详情`;

  return (
    <>
      <div className="page-head">
        <Link className="btn btn-ghost" to={`/app/${schema.key}`} title="返回列表">
          <Icon name="arrowLeft" size={15} />
        </Link>
        <div className="page-head-main">
          <div className="eyebrow mono">
            {schema.key} · <span title={rec.id}>{rec.id.slice(0, 8)}</span>
          </div>
          <h1>{title}</h1>
        </div>
        <Link className="btn" to={`/app/${schema.key}/${rec.id}/edit`}>
          <Icon name="edit" size={14} />
          编辑
        </Link>
        <button className="btn btn-danger" onClick={remove} disabled={deleting}>
          <Icon name="trash" size={14} />
          删除
        </button>
      </div>

      <div className="panel">
        <div className="detail-grid">
          {fields.map((f) => (
            <div className="detail-row" key={f.key}>
              <div className="detail-key">
                {f.label}
                <span className="key">{f.key}</span>
              </div>
              <div className="detail-val">{renderDetailValue(f, rec)}</div>
            </div>
          ))}
          <div className="detail-row">
            <div className="detail-key">
              创建时间<span className="key">created_at</span>
            </div>
            <div className="detail-val mono">{String(rec.created_at ?? '—')}</div>
          </div>
          <div className="detail-row">
            <div className="detail-key">
              更新时间<span className="key">updated_at</span>
            </div>
            <div className="detail-val mono">{String(rec.updated_at ?? '—')}</div>
          </div>
        </div>
      </div>
    </>
  );
}

function renderDetailValue(field, rec) {
  const v = rec[field.key];
  if (v === null || v === undefined || v === '') return <span className="cell-empty">—</span>;

  if (field.type === 'relation') {
    const ref = rec[`${field.key}_ref`];
    return ref ? (
      <Link to={`/app/${field.refModel}/${ref.id}`} style={{ color: 'var(--ink)' }}>
        {ref.label}
      </Link>
    ) : (
      <span className="cell-empty">已删除</span>
    );
  }
  if (field.type === 'enum') {
    const opt = field.options.find((o) => (typeof o === 'string' ? o : o.value) === v);
    return <span className="badge badge-brass">{opt ? (typeof opt === 'string' ? opt : opt.label || opt.value) : v}</span>;
  }
  if (field.type === 'boolean') return v ? '是' : '否';
  if (field.type === 'text') return <div style={{ whiteSpace: 'pre-wrap' }}>{String(v)}</div>;
  if (['number', 'integer', 'date', 'datetime'].includes(field.type)) {
    return <span className="mono">{String(v)}</span>;
  }
  return <span className={isCodeLike(field, v) ? 'cell-code' : ''}>{String(v)}</span>;
}
