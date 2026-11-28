import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useMeta } from '../meta.jsx';
import { Icon } from '../components/Icon.jsx';

export default function Services() {
  const { blueprint, reload } = useMeta();
  const [graph, setGraph] = useState(null);
  const [rules, setRules] = useState([]);
  const [err, setErr] = useState(null);
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);

  const refresh = async () => {
    try {
      const g = await api.get('/api/meta/graph');
      setGraph(g);
      setRules(g.rules ?? []);
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    refresh();
  }, [blueprint.version]);

  const allServices = graph
    ? graph.order.flatMap((k) =>
        (graph.models[k]?.services ?? []).map((s) => ({ ...s, modelLabel: graph.models[k].label }))
      )
    : [];

  const saveRule = async () => {
    try {
      await api.put(`/api/meta/rules/${editing.key}`, editing);
      setEditing(null);
      await refresh();
      await reload();
    } catch (e) {
      setErr(e.message + (e.details ? '\n' + e.details.join('\n') : ''));
    }
  };

  const tryRule = async (key) => {
    try {
      setPreview(await api.get(`/api/services/_code/${key}/preview`));
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <div className="eyebrow mono">SERVICES &amp; CODE RULES</div>
          <h1>服务与编码规则</h1>
          <div className="desc">
            服务是可在沙箱中执行的逻辑；编码规则是它的一个特例，用来保证业务编码的唯一与有序。
          </div>
        </div>
        <Link className="btn" to="/studio">
          <Icon name="wrench" size={14} />
          回到建模器
        </Link>
      </div>

      {err && (
        <div className="alert alert-error">
          <Icon name="x" size={16} />
          <div style={{ whiteSpace: 'pre-wrap' }}>{err}</div>
        </div>
      )}

      <div className="split">
        <section className="split-pane">
          <div className="split-head">
            <Icon name="hash" size={13} style={{ color: 'var(--steel)' }} />
            <span className="t">编码规则</span>
            <div style={{ flex: 1 }} />
            <button
              className="btn btn-sm btn-primary"
              onClick={() =>
                setEditing({
                  key: '',
                  label: '',
                  prefix: '',
                  separator: '-',
                  dateFormat: 'YYYYMM',
                  seqWidth: 4,
                  isNew: true,
                })
              }
            >
              <Icon name="plus" size={12} />
              新建规则
            </button>
          </div>
          <div className="split-body flush">
            <table>
              <thead>
                <tr>
                  <th>规则</th>
                  <th>格式</th>
                  <th style={{ width: 60 }} />
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.label}</div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                        {r.key}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {r.prefix}
                      {r.separator}
                      {r.dateFormat === 'none' ? '' : r.dateFormat === 'YYYYMM' ? '202611' : r.dateFormat}
                      {r.separator}
                      {'0'.repeat(Math.max(0, (r.seqWidth ?? 4) - 1))}1
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button className="btn btn-sm btn-ghost" title="预演" onClick={() => tryRule(r.key)}>
                        <Icon name="flask" size={12} />
                      </button>
                      <button className="btn btn-sm btn-ghost" title="编辑" onClick={() => setEditing({ ...r })}>
                        <Icon name="edit" size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
                {rules.length === 0 && (
                  <tr>
                    <td colSpan={3}>
                      <div className="empty" style={{ padding: 32 }}>
                        <h3>还没有编码规则</h3>
                        <p>规则由「前缀 + 日期 + 流水号」组成，可保证并发下不重复。</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {preview && (
              <div className="pager" style={{ display: 'block' }}>
                <div className="eyebrow mono">预演（不消耗流水号）</div>
                <div className="mono" style={{ fontSize: 16, color: 'var(--ink)', fontWeight: 700 }}>
                  {preview.code}
                </div>
              </div>
            )}
          </div>

          {editing && (
            <div className="split-body" style={{ borderTop: '1px solid var(--line)', display: 'grid', gap: 10 }}>
              <div className="eyebrow mono">{editing.isNew ? '新建规则' : `编辑 ${editing.key}`}</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>规则 key</label>
                  <input
                    className="input mono"
                    value={editing.key}
                    disabled={!editing.isNew}
                    onChange={(e) => setEditing({ ...editing, key: e.target.value })}
                    placeholder="rule_material"
                  />
                </div>
                <div className="field">
                  <label>名称</label>
                  <input
                    className="input"
                    value={editing.label}
                    onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                    placeholder="物料编码规则"
                  />
                </div>
                <div className="field">
                  <label>前缀</label>
                  <input
                    className="input mono"
                    value={editing.prefix ?? ''}
                    onChange={(e) => setEditing({ ...editing, prefix: e.target.value })}
                    placeholder="MAT"
                  />
                </div>
                <div className="field">
                  <label>分隔符</label>
                  <input
                    className="input mono"
                    value={editing.separator ?? '-'}
                    onChange={(e) => setEditing({ ...editing, separator: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>日期格式</label>
                  <select
                    className="select"
                    value={editing.dateFormat ?? 'none'}
                    onChange={(e) => setEditing({ ...editing, dateFormat: e.target.value })}
                  >
                    <option value="none">不含日期</option>
                    <option value="YYYY">年（YYYY）</option>
                    <option value="YYYYMM">年月（YYYYMM）</option>
                    <option value="YYYYMMDD">年月日（YYYYMMDD）</option>
                  </select>
                </div>
                <div className="field">
                  <label>流水号位数</label>
                  <input
                    className="input mono"
                    type="number"
                    min={1}
                    max={12}
                    value={editing.seqWidth ?? 4}
                    onChange={(e) => setEditing({ ...editing, seqWidth: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary btn-sm" onClick={saveRule}>
                  <Icon name="check" size={12} />
                  保存
                </button>
                <button className="btn btn-sm" onClick={() => setEditing(null)}>
                  取消
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="split-pane">
          <div className="split-head">
            <Icon name="bolt" size={13} style={{ color: 'var(--steel)' }} />
            <span className="t">已定义的服务</span>
            <span className="badge">{allServices.length}</span>
          </div>
          <div className="split-body flush">
            <table>
              <thead>
                <tr>
                  <th>服务</th>
                  <th>所属模型</th>
                </tr>
              </thead>
              <tbody>
                {allServices.map((s) => (
                  <tr key={s.key}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{s.label}</div>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                        {s.method} /api/services/{s.key}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--steel)' }}>{s.modelLabel}</td>
                  </tr>
                ))}
                {allServices.length === 0 && (
                  <tr>
                    <td colSpan={2}>
                      <div className="empty" style={{ padding: 32 }}>
                        <h3>还没有服务</h3>
                        <p>在建模器的「服务」页签中为一个模型新建服务。</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
