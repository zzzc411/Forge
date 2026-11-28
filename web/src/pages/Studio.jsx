/**
 * Forge Studio —— 元模型编辑器。
 *
 * 这是「定义模型、属性、服务、视图」的开发者界面。
 * 页面本身是手写的（平台内建），它编辑的对象是元数据；
 * 而右侧的预览面板，是**即时由这些元数据铸出来的界面** ——
 * 这正是本平台最想让人看见的一件事。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useMeta } from '../meta.jsx';
import { Icon, ICON_NAMES } from '../components/Icon.jsx';
import { ListView } from '../render/ViewRenderer.jsx';

export default function Studio() {
  const { modelKey } = useParams();
  const { blueprint, reload } = useMeta();
  const navigate = useNavigate();
  const [graph, setGraph] = useState(null);
  const [error, setError] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadGraph = useCallback(async () => {
    try {
      setGraph(await api.get('/api/meta/graph'));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadGraph();
  }, [loadGraph, blueprint.version]);

  const models = useMemo(() => (graph ? graph.order.map((k) => graph.models[k]) : []), [graph]);

  const refreshAll = useCallback(async () => {
    await loadGraph();
    reload();
  }, [loadGraph, reload]);

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <div className="eyebrow mono">FORGE STUDIO · 元模型编辑器</div>
          <h1>建模器</h1>
          <div className="desc">
            在左侧定义模型与属性，右侧立即看到它被铸成的界面。保存后，路由、API 与页面同步更新。
          </div>
        </div>
        <Link className="btn" to="/studio/services">
          <Icon name="bolt" size={14} />
          服务与规则
        </Link>
        <Link className="btn" to="/studio/blueprint">
          <Icon name="code" size={14} />
          路由蓝图
        </Link>
      </div>

      {error && (
        <div className="alert alert-error">
          <Icon name="x" size={16} />
          <div>{error}</div>
        </div>
      )}

      <div className="studio-layout">
        <aside className="studio-list">
          <div className="studio-list-head">
            <span className="eyebrow mono">模型 {models.length}</span>
            <NewModelButton onOpen={() => setDialogOpen(true)} />
          </div>
          {models.map((m) => (
            <NavLink
              key={m.key}
              to={`/studio/${m.key}`}
              className={({ isActive }) => `studio-model-item ${isActive ? 'active' : ''}`}
            >
              <Icon name={m.icon} size={14} style={{ color: 'var(--steel)' }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 500 }}>{m.label}</div>
                <div className="mk">{m.key}</div>
              </div>
              <span className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                {m.businessFields.length}
              </span>
            </NavLink>
          ))}
          {models.length === 0 && (
            <div style={{ padding: 16, color: 'var(--steel)', fontSize: 12 }}>
              还没有任何模型。点右上角「新建模型」开始。
            </div>
          )}
        </aside>

        <div>
          {modelKey ? (
            <ModelEditor
              modelKey={modelKey}
              graph={graph}
              onMetaChange={refreshAll}
              onDeleted={() => {
                refreshAll();
                navigate('/studio');
              }}
            />
          ) : (
            <StudioWelcome models={models} />
          )}
        </div>
      </div>

      <NewModelDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onDone={refreshAll}
      />
    </>
  );
}

function StudioWelcome({ models }) {
  return (
    <div className="panel" style={{ padding: 32 }}>
      <h2 style={{ marginBottom: 8 }}>从这里开始</h2>
      <p style={{ color: 'var(--steel)', maxWidth: 620 }}>
        Forge 的核心只有四样东西：<strong>模型</strong>（数据长什么样）、<strong>属性</strong>
        （每一列怎么定义）、<strong>服务</strong>（可以做哪些动作）、<strong>视图</strong>
        （页面怎么呈现）。定义完，平台会即时铸造出对应的 API、路由和界面。
      </p>
      <ol style={{ color: 'var(--steel)', fontSize: 13, lineHeight: 2, paddingLeft: 20 }}>
        <li>在左侧选择一个模型，或新建一个</li>
        <li>在「属性」页签添加字段，选择类型（文本 / 数字 / 日期 / 枚举 / 引用）</li>
        <li>切到「视图」页签调整列表与表单的呈现</li>
        <li>打开右侧预览，或切到「预览」页签直接操作铸出的界面</li>
      </ol>
      <div className="stat-grid" style={{ marginTop: 16 }}>
        {models.slice(0, 6).map((m) => (
          <Link key={m.key} to={`/studio/${m.key}`} className="stat-card">
            <div className="k">{m.key}</div>
            <div className="v" style={{ fontSize: 18 }}>
              {m.label}
            </div>
            <div className="n">{m.businessFields.length} 个属性</div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function NewModelButton({ onOpen }) {
  return (
    <button className="btn btn-sm btn-primary" onClick={onOpen}>
      <Icon name="plus" size={12} />
      新建模型
    </button>
  );
}

/** 新建模型对话框（模态） */
function NewModelDialog({ open, onClose, onDone }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ key: '', label: '', icon: 'box', description: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setErr(null);
  }, [open]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const key = form.key.trim();
    try {
      await api.post('/api/meta/models', {
        key,
        label: form.label.trim() || key,
        pluralLabel: form.label.trim() || key,
        icon: form.icon,
        description: form.description,
      });
      setForm({ key: '', label: '', icon: 'box', description: '' });
      onDone();
      onClose();
      navigate(`/studio/${key}`);
    } catch (ex) {
      setErr(ex.message + (ex.details ? '：' + ex.details.join('；') : ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(22,25,31,0.45)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 50,
        padding: 20,
      }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <form
        className="panel"
        style={{ width: 'min(520px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="split-head">
          <Icon name="plus" size={13} />
          <span className="t">新建模型</span>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} aria-label="关闭">
            <Icon name="x" size={13} />
          </button>
        </div>

        <div className="split-body" style={{ display: 'grid', gap: 12 }}>
          {err && (
            <div className="alert alert-error" style={{ marginBottom: 0 }}>
              {err}
            </div>
          )}

          <div className="field">
            <label>
              模型 key<span className="key">小写复数，如 inspections</span>
            </label>
            <input
              className="input mono"
              autoFocus
              required
              value={form.key}
              onChange={(e) => setForm({ ...form, key: e.target.value })}
              placeholder="inspections"
            />
            <div className="field-help">
              平台会据此生成物理表 <code className="mono">forge_data_{form.key || 'xxx'}</code> 与路由{' '}
              <code className="mono">/app/{form.key || 'xxx'}</code>
            </div>
          </div>

          <div className="field">
            <label>显示名称</label>
            <input
              className="input"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="质检记录"
            />
          </div>

          <div className="field">
            <label>图标</label>
            <select className="select" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })}>
              {ICON_NAMES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>描述（选填）</label>
            <input
              className="input"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="一句话说明这个模型存什么"
            />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              <Icon name="check" size={13} />
              {busy ? '创建中…' : '创建模型'}
            </button>
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* ========================================================================== */

const TABS = [
  { key: 'fields', label: '属性' },
  { key: 'views', label: '视图' },
  { key: 'services', label: '服务' },
  { key: 'preview', label: '预览' },
  { key: 'json', label: 'JSON' },
];

function ModelEditor({ modelKey, graph, onMetaChange, onDeleted }) {
  const model = graph?.models?.[modelKey];
  const [tab, setTab] = useState('fields');
  const [pulse, setPulse] = useState(0);

  if (!graph) {
    return (
      <div className="empty">
        <div className="eyebrow mono">读取元模型…</div>
      </div>
    );
  }
  if (!model) {
    return (
      <div className="alert alert-info">模型 "{modelKey}" 不存在。</div>
    );
  }

  const bump = () => {
    setPulse((p) => p + 1);
    onMetaChange();
  };

  return (
    <>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="split-head" style={{ borderBottom: 'none' }}>
          <Icon name={model.icon} size={15} />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16 }}>
              {model.label}
            </div>
            <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
              {model.key} · {model.businessFields.length} 属性 · {model.services.length} 服务
            </div>
          </div>
          <Link className="btn btn-sm" to={`/app/${model.key}`} target="_blank">
            <Icon name="target" size={12} />
            打开应用
          </Link>
          {!model.isSystem && (
            <button
              className="btn btn-sm btn-danger"
              onClick={async () => {
                if (!confirm(`删除模型「${model.label}」将同时删除它的属性和全部数据，确定吗？`)) return;
                try {
                  await api.del(`/api/meta/models/${model.key}`);
                  onDeleted();
                } catch (e) {
                  alert(e.message + (e.details ? '\n' + e.details.join('\n') : ''));
                }
              }}
            >
              <Icon name="trash" size={12} />
              删除模型
            </button>
          )}
        </div>
        <div className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'fields' && <FieldsEditor model={model} graph={graph} onChange={bump} />}
      {tab === 'views' && <ViewsEditor model={model} onChange={bump} />}
      {tab === 'services' && <ServicesEditor model={model} graph={graph} onChange={bump} />}
      {tab === 'preview' && <LivePreview model={model} pulse={pulse} />}
      {tab === 'json' && <JsonView model={model} />}
    </>
  );
}

/* ---------------------------- 属性 ---------------------------- */

const fieldTypeLabels = {
  string: '文本',
  text: '长文本',
  number: '数字',
  integer: '整数',
  boolean: '开关',
  date: '日期',
  datetime: '日期时间',
  enum: '枚举',
  relation: '引用',
};

function FieldsEditor({ model, graph, onChange }) {
  const [editing, setEditing] = useState(null);
  const otherModels = graph.order.filter((k) => k !== model.key).map((k) => graph.models[k]);

  return (
    <div className="split">
      <section className="split-pane">
        <div className="split-head">
          <span className="t">属性定义</span>
          <span className="badge">{model.businessFields.length}</span>
          <div style={{ flex: 1 }} />
          <button
            className="btn btn-sm btn-primary"
            onClick={() =>
              setEditing({
                key: '',
                label: '',
                type: 'string',
                required: false,
                unique_flag: false,
                searchable: true,
                listable: true,
                options: '',
                ref_model: '',
                ref_display: '',
                help_text: '',
              })
            }
          >
            <Icon name="plus" size={12} />
            添加属性
          </button>
        </div>
        <div className="split-body flush">
          <table>
            <thead>
              <tr>
                <th>属性</th>
                <th>类型</th>
                <th>约束</th>
                <th style={{ width: 70 }} />
              </tr>
            </thead>
            <tbody>
              {model.businessFields.map((f) => (
                <tr key={f.key}>
                  <td>
                    <div style={{ fontWeight: 500 }}>{f.label}</div>
                    <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                      {f.key}
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-type">{f.type}</span>
                    {f.type === 'relation' && (
                      <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                        → {f.refModel}
                      </div>
                    )}
                  </td>
                  <td style={{ fontSize: 11, color: 'var(--steel)' }}>
                    {[
                      f.required && '必填',
                      f.unique && '唯一',
                      f.searchable && '可搜',
                      f.listable ? null : '不列于表',
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() =>
                        setEditing({
                          ...f,
                          options: f.options.map((o) => (typeof o === 'string' ? o : o.value)).join('\n'),
                          ref_model: f.refModel || '',
                          ref_display: f.refDisplay || '',
                        })
                      }
                      title="编辑"
                    >
                      <Icon name="edit" size={12} />
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={async () => {
                        if (!confirm(`删除属性「${f.label}」？该列数据将不可再用。`)) return;
                        await api.del(`/api/meta/models/${model.key}/fields/${f.key}`);
                        onChange();
                      }}
                      title="删除"
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </td>
                </tr>
              ))}
              {model.businessFields.length === 0 && (
                <tr>
                  <td colSpan={4}>
                    <div className="empty" style={{ padding: 32 }}>
                      <h3>还没有属性</h3>
                      <p>先加一个 name 或 code 字段，界面才会有内容可显示。</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="split-pane">
        {editing ? (
          <FieldForm
            key={editing.key || 'new'}
            model={model}
            graph={graph}
            otherModels={otherModels}
            initial={editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              onChange();
            }}
          />
        ) : (
          <PreviewPane model={model} />
        )}
      </section>
    </div>
  );
}

function FieldForm({ model, graph, otherModels, initial, onCancel, onSaved }) {
  const isNew = !initial.key;
  const [f, setF] = useState(initial);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const payload = {
        key: f.key,
        label: f.label || f.key,
        type: f.type,
        required: !!f.required,
        unique_flag: !!f.unique_flag,
        searchable: !!f.searchable,
        listable: !!f.listable,
        help_text: f.help_text || '',
        default_value: f.default_value || null,
        ref_model: f.type === 'relation' ? f.ref_model || null : null,
        ref_display: f.type === 'relation' ? f.ref_display || null : null,
        options_json:
          f.type === 'enum'
            ? JSON.stringify(
                String(f.options || '')
                  .split(/[\n,]/)
                  .map((s) => s.trim())
                  .filter(Boolean)
              )
            : null,
      };
      if (isNew) {
        await api.post(`/api/meta/models/${model.key}/fields`, payload);
      } else {
        await api.patch(`/api/meta/models/${model.key}/fields/${f.key}`, payload);
      }
      onSaved();
    } catch (ex) {
      setErr(ex.message + (ex.details ? '\n' + ex.details.join('\n') : ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="split-head">
        <span className="t">{isNew ? '新增属性' : `编辑 ${f.key}`}</span>
        <div style={{ flex: 1 }} />
        <button className="btn btn-sm btn-ghost" type="button" onClick={onCancel}>
          取消
        </button>
      </div>
      <div className="split-body" style={{ display: 'grid', gap: 12 }}>
        {err && (
          <div className="alert alert-error" style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
            {err}
          </div>
        )}

        <div className="field">
          <label>
            属性 key <span className="key">小写字母开头</span>
          </label>
          <input
            className="input mono"
            value={f.key}
            onChange={(e) => set('key', e.target.value)}
            placeholder="material_code"
            disabled={!isNew}
            required
          />
        </div>

        <div className="field">
          <label>显示名</label>
          <input
            className="input"
            value={f.label ?? f.label ?? ''}
            onChange={(e) => set('label', e.target.value)}
            placeholder="物料编码"
          />
        </div>

        <div className="field">
          <label>类型</label>
          <select className="select" value={f.type} onChange={(e) => set('type', e.target.value)}>
            {Object.entries(fieldTypeLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}（{k}）
              </option>
            ))}
          </select>
        </div>

        {f.type === 'enum' && (
          <div className="field">
            <label>
              枚举选项 <span className="key">每行一个</span>
            </label>
            <textarea
              className="textarea"
              value={f.options ?? ''}
              onChange={(e) => set('options', e.target.value)}
              placeholder={'待处理\n进行中\n已完成'}
            />
          </div>
        )}

        {f.type === 'relation' && (
          <>
            <div className="field">
              <label>引用的模型</label>
              <select
                className="select"
                value={f.ref_model ?? ''}
                onChange={(e) => set('ref_model', e.target.value)}
                required
              >
                <option value="">请选择…</option>
                {otherModels.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}（{m.key}）
                  </option>
                ))}
                <option value={model.key}>{model.label}（自引用）</option>
              </select>
            </div>
            <div className="field">
              <label>
                显示字段 <span className="key">空格分隔可拼接</span>
              </label>
              <input
                className="input mono"
                value={f.ref_display ?? ''}
                onChange={(e) => set('ref_display', e.target.value)}
                placeholder="material_code"
              />
            </div>
          </>
        )}

        <div className="field">
          <label>提示文字</label>
          <input
            className="input"
            value={f.help_text ?? ''}
            onChange={(e) => set('help_text', e.target.value)}
            placeholder="选填，显示在输入框下方"
          />
        </div>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {[
            ['required', '必填'],
            ['unique_flag', '唯一'],
            ['searchable', '可搜索'],
            ['listable', '列表显示'],
          ].map(([k, lbl]) => (
            <label className="check-row" key={k}>
              <input type="checkbox" checked={!!f[k]} onChange={(e) => set(k, e.target.checked)} />
              {lbl}
            </label>
          ))}
        </div>

        <button className="btn btn-primary" type="submit" disabled={busy}>
          <Icon name="check" size={13} />
          {busy ? '保存中…' : isNew ? '添加属性' : '保存修改'}
        </button>
      </div>
    </form>
  );
}

/* ---------------------------- 预览 ---------------------------- */

function PreviewPane({ model }) {
  // 用元模型直接构造一个「假 schema」喂给真正的渲染器 → 所见即所铸
  const schema = {
    key: model.key,
    label: model.label,
    pluralLabel: model.pluralLabel,
    icon: model.icon,
    description: model.description,
    fields: model.businessFields.map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      required: f.required,
      unique: f.unique,
      searchable: f.searchable,
      listable: f.listable,
      defaultValue: f.defaultValue,
      options: f.options,
      refModel: f.refModel,
      refDisplay: f.refDisplay,
      helpText: f.helpText,
    })),
    views: {},
  };
  return <SchemaTablePreview schema={schema} title="铸出的表格列" />;
}

function SchemaTablePreview({ schema, title }) {
  // 只取前 5 列，避免窄面板里列被挤成竖排字
  const allCols = schema.fields.filter((f) => f.listable);
  const cols = allCols.slice(0, 5);
  const hidden = allCols.length - cols.length;
  return (
    <div>
      <div className="split-head">
        <span className="t">{title}</span>
        <span className="badge">{allCols.length} 列</span>
      </div>
      <div className="split-body" style={{ padding: 0 }}>
        <table style={{ tableLayout: 'fixed', width: '100%' }}>
          <colgroup>
            {cols.map((c, i) => (
              <col key={c.key} style={{ width: i === 0 ? '26%' : `${Math.floor(70 / Math.max(cols.length - 1, 1))}%` }} />
            ))}
            <col style={{ width: 34 }} />
          </colgroup>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.key} title={`${c.key} · ${c.type}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {c.label}
                </th>
              ))}
              <th style={{ textAlign: 'right' }} />
            </tr>
          </thead>
          <tbody>
            <tr>
              {cols.map((c) => (
                <td key={c.key} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <SampleValue field={c} />
                </td>
              ))}
              <td style={{ textAlign: 'right' }}>
                <Icon name="edit" size={12} style={{ color: 'var(--steel-light)' }} />
              </td>
            </tr>
          </tbody>
        </table>
        <div className="pager" style={{ fontSize: 11 }}>
          <span className="mono">
            {hidden > 0 ? `另有 ${hidden} 列未展示 · 示例数据由属性定义推导` : '示例数据 · 由属性定义推导'}
          </span>
        </div>
      </div>
    </div>
  );
}

function SampleValue({ field }) {
  switch (field.type) {
    case 'enum':
      return <span className="badge badge-brass">{field.options[0] ? (typeof field.options[0] === 'string' ? field.options[0] : field.options[0].value) : '选项'}</span>;
    case 'number':
    case 'integer':
      return <span className="mono">128</span>;
    case 'boolean':
      return <span className="badge">是</span>;
    case 'date':
      return <span className="mono">2026-11-28</span>;
    case 'datetime':
      return <span className="mono">2026-11-28 10:00</span>;
    case 'relation':
      return (
        <span style={{ color: 'var(--steel)', borderBottom: '1px dotted var(--steel-light)' }}>
          引用 → {field.refModel}
        </span>
      );
    default:
      return <span className="cell-code">{field.unique ? 'SAMPLE-0001' : '示例内容'}</span>;
  }
}

function LivePreview({ model, pulse }) {
  const [schema, setSchema] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    api
      .get('/api/meta/bootstrap')
      .then((bp) => setSchema(bp.models[model.key]))
      .catch((e) => setErr(e.message));
  }, [model.key, pulse]);

  if (err) return <div className="alert alert-error">{err}</div>;
  if (!schema) return <div className="empty"><div className="eyebrow mono">铸造中…</div></div>;

  return (
    <div className={`panel pulse ${pulse ? 'pulse-' + pulse : ''}`} key={pulse}>
      <div className="split-head">
        <span className="t">实时铸件 · /app/{schema.key}</span>
        <span className="badge badge-brass">真实数据</span>
      </div>
      <div style={{ padding: 16 }}>
        <ListView schema={schema} view={schema.views.list} embedded />
      </div>
    </div>
  );
}

/* ---------------------------- 视图 ---------------------------- */

function ViewsEditor({ model, onChange }) {
  const [kind, setKind] = useState('list');
  const view = model.views?.[kind];
  const [text, setText] = useState('');
  const [err, setErr] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setText(JSON.stringify(view?.definition ?? {}, null, 2));
    setErr(null);
    setSaved(false);
  }, [kind, view]);

  const save = async () => {
    try {
      JSON.parse(text);
    } catch (e) {
      setErr('JSON 格式错误：' + e.message);
      return;
    }
    try {
      await api.put(`/api/meta/models/${model.key}/views/${kind}`, {
        definition: text,
        label: view?.label,
      });
      setErr(null);
      setSaved(true);
      onChange();
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setErr(e.message);
    }
  };

  const sample = `{
  "columns": ${JSON.stringify(model.businessFields.filter((f) => f.listable).slice(0, 4).map((f) => f.key))},
  "pageSize": 20,
  "orderBy": "${model.businessFields[0]?.key ?? 'created_at'}",
  "orderDir": "asc"
}`;

  return (
    <div className="split">
      <section className="split-pane">
        <div className="split-head">
          <span className="t">视图定义 · {kind}</span>
          <div style={{ flex: 1 }} />
          <select className="select" style={{ width: 110, height: 28, minHeight: 28 }} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="list">list</option>
            <option value="form">form</option>
            <option value="detail">detail</option>
          </select>
        </div>
        <div className="split-body" style={{ display: 'grid', gap: 10 }}>
          {err && <div className="alert alert-error" style={{ marginBottom: 0 }}>{err}</div>}
          {saved && <div className="alert alert-info" style={{ marginBottom: 0 }}>已保存，铸件已更新。</div>}
          <textarea
            className="textarea"
            style={{ minHeight: 260 }}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" onClick={save}>
              <Icon name="check" size={13} />
              保存视图
            </button>
            <button className="btn" onClick={() => setText(sample)}>
              填入示例
            </button>
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await api.del(`/api/meta/models/${model.key}/views/${kind}`);
                onChange();
              }}
            >
              恢复默认
            </button>
          </div>
          <p className="field-help" style={{ lineHeight: 1.8 }}>
            可用键：<code className="mono">columns</code>（列顺序）、
            <code className="mono">pageSize</code>、<code className="mono">orderBy</code>、
            <code className="mono">orderDir</code>、<code className="mono">formFields</code>、
            <code className="mono">formLayout</code>（single/double）、
            <code className="mono">detailFields</code>、<code className="mono">filterParams</code>
          </p>
        </div>
      </section>

      <section className="split-pane">
        <SchemaTablePreview
          schema={{
            key: model.key,
            fields: model.businessFields.map((f) => ({ ...f, listable: true })),
          }}
          title="视图影响的表格"
        />
      </section>
    </div>
  );
}

/* ---------------------------- 服务 ---------------------------- */

function ServicesEditor({ model, graph, onChange }) {
  const [sel, setSel] = useState(null);
  const services = model.services;

  return (
    <div className="split">
      <section className="split-pane">
        <div className="split-head">
          <span className="t">服务</span>
          <span className="badge">{services.length}</span>
          <div style={{ flex: 1 }} />
          <button
            className="btn btn-sm btn-primary"
            onClick={() =>
              setSel({
                key: '',
                label: '',
                kind: 'script',
                body: '// ctx.input 是调用参数\n// ctx.query / ctx.create / ctx.code 等可用\nreturn { ok: true };',
                isNew: true,
              })
            }
          >
            <Icon name="plus" size={12} />
            新建服务
          </button>
        </div>
        <div className="split-body flush">
          {services.map((s) => (
            <div
              key={s.key}
              onClick={() => setSel({ ...s, isNew: false })}
              style={{
                padding: '10px 16px',
                borderBottom: '1px solid #f0f2f5',
                cursor: 'pointer',
                background: sel?.key === s.key ? 'var(--brass-soft)' : undefined,
              }}
            >
              <div style={{ fontWeight: 500 }}>{s.label}</div>
              <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                {s.kind} · {s.method} /api/services/{s.key}
              </div>
            </div>
          ))}
          {services.length === 0 && (
            <div className="empty" style={{ padding: 32 }}>
              <h3>还没有服务</h3>
              <p>服务可以生成编码、批量更新、做校验等。点右上角新建。</p>
            </div>
          )}
        </div>
        <div className="split-body" style={{ borderTop: '1px solid var(--line)' }}>
          <h4 style={{ fontSize: 12, marginBottom: 6, color: 'var(--steel)' }}>全局编码规则</h4>
          <div className="mono" style={{ fontSize: 11, color: 'var(--steel)' }}>
            {graph?.rules?.length
              ? graph.rules.map((r) => r.key).join('、')
              : '暂无（在「服务与规则」页创建）'}
          </div>
        </div>
      </section>

      <section className="split-pane">
        {sel ? (
          <ServiceEditor
            key={sel.key || 'new-service'}
            model={model}
            service={sel}
            onSaved={() => {
              setSel(null);
              onChange();
            }}
            onCancel={() => setSel(null)}
          />
        ) : (
          <div className="empty" style={{ padding: 60 }}>
            <Icon name="bolt" size={26} style={{ color: 'var(--steel-light)' }} />
            <h3 style={{ marginTop: 12 }}>选择一个服务</h3>
            <p>或新建一个，在沙箱里跑你的逻辑。</p>
          </div>
        )}
      </section>
    </div>
  );
}

function ServiceEditor({ model, service, onSaved, onCancel }) {
  const [f, setF] = useState({ key: service.key, label: service.label, kind: 'script', body: service.body || '' });
  const [err, setErr] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const payload = { ...f, model_key: model.key, method: 'POST' };
      if (service.isNew) await api.post('/api/meta/services', payload);
      else await api.patch(`/api/meta/services/${f.key}`, payload);
      onSaved();
    } catch (e) {
      setErr(e.message + (e.details ? '\n' + e.details.join('\n') : ''));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setResult(null);
    setErr(null);
    try {
      await api.patch(`/api/meta/services/${f.key}`, { ...f, model_key: model.key });
      const r = await api.post(`/api/services/${f.key}`, {});
      setResult(r);
    } catch (e) {
      setErr(e.message);
    }
  };

  if (service.isNew) {
    return (
      <div>
        <div className="split-head">
          <input className="input mono" style={{ width: 140 }} placeholder="service_key" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} />
          <input className="input" style={{ flex: 1 }} placeholder="服务名称" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
          <button className="btn btn-sm" onClick={onCancel}>取消</button>
          <button className="btn btn-sm btn-primary" onClick={save} disabled={busy}>创建</button>
        </div>
        <div className="split-body">
          <textarea className="textarea" style={{ minHeight: 220 }} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} spellCheck={false} />
          {err && <div className="alert alert-error" style={{ marginTop: 10 }}>{err}</div>}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="split-head">
        <span className="t">{f.key}</span>
        <div style={{ flex: 1 }} />
        <button className="btn btn-sm" onClick={run}>
          <Icon name="bolt" size={12} />
          试运行
        </button>
        <button className="btn btn-sm btn-primary" onClick={save} disabled={busy}>
          保存
        </button>
      </div>
      <div className="split-body" style={{ display: 'grid', gap: 10 }}>
        {err && <div className="alert alert-error" style={{ marginBottom: 0 }}>{err}</div>}
        <textarea
          className="textarea"
          style={{ minHeight: 200 }}
          value={f.body}
          onChange={(e) => setF({ ...f, body: e.target.value })}
          spellCheck={false}
        />
        {result && (
          <>
            <div className="eyebrow mono" style={{ color: 'var(--steel)' }}>
              返回结果 · {result.elapsedMs}ms
            </div>
            <pre className="code-block" style={{ maxHeight: 200 }}>
              {JSON.stringify(result.data, null, 2)}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------- JSON ---------------------------- */

function JsonView({ model }) {
  const payload = {
    key: model.key,
    label: model.label,
    pluralLabel: model.pluralLabel,
    icon: model.icon,
    description: model.description,
    fields: model.businessFields.map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      ...(f.required ? { required: true } : {}),
      ...(f.unique ? { unique: true } : {}),
      ...(f.options?.length ? { options: f.options } : {}),
      ...(f.refModel ? { refModel: f.refModel, refDisplay: f.refDisplay } : {}),
    })),
    views: Object.fromEntries(Object.entries(model.views ?? {}).map(([k, v]) => [k, v?.definition ?? {}])),
    services: model.services.map((s) => s.key),
  };
  return (
    <div className="split">
      <section className="split-pane">
        <div className="split-head">
          <span className="t">元模型源定义</span>
          <div style={{ flex: 1 }} />
          <a className="btn btn-sm" href="/api/meta/export" download>
            <Icon name="download" size={12} />
            导出全部
          </a>
        </div>
        <pre className="code-block" style={{ maxHeight: 520 }}>
          {JSON.stringify(payload, null, 2)}
        </pre>
      </section>
      <section className="split-pane">
        <div className="split-head">
          <span className="t">运行时生成的 OpenAPI 片段</span>
        </div>
        <div className="split-body">
          <p style={{ color: 'var(--steel)', fontSize: 13 }}>
            下面这些路径不是手写的，是平台读到上面的元模型之后现算出来的。
            完整文档：<a href="/api/meta/_openapi.json" target="_blank" rel="noreferrer" className="mono">
              /api/meta/_openapi.json
            </a>
          </p>
          <pre className="code-block" style={{ maxHeight: 380 }}>
            {`GET    /api/data/${model.key}
POST   /api/data/${model.key}
GET    /api/data/${model.key}/{id}
PATCH  /api/data/${model.key}/{id}
DELETE /api/data/${model.key}/{id}`}
          </pre>
        </div>
      </section>
    </div>
  );
}
