import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useMeta } from '../meta.jsx';
import { Icon } from '../components/Icon.jsx';

export default function Dashboard() {
  const { blueprint } = useMeta();
  const [counts, setCounts] = useState([]);

  useEffect(() => {
    api
      .get('/api/data/_counts')
      .then(setCounts)
      .catch(() => setCounts([]));
  }, [blueprint.version]);

  const countOf = (k) => counts.find((c) => c.modelKey === k)?.count ?? '—';

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <div className="eyebrow mono">FASTENER WORKSHOP · 紧固件生产车间</div>
          <h1>生产总览</h1>
          <div className="desc">
            下面每一个数字，都来自一个由元模型铸造出来的数据表。没有一行是手工写死的页面。
          </div>
        </div>
        <Link to="/studio" className="btn">
          <Icon name="wrench" size={14} />
          查看模型定义
        </Link>
      </div>

      <div className="stat-grid">
        {blueprint.nav.map((n) => (
          <Link key={n.modelKey} to={n.path} className="stat-card">
            <div className="k">
              <Icon name={n.icon} size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
              {n.modelKey}
            </div>
            <div className="v">{countOf(n.modelKey)}</div>
            <div className="n">{n.label}</div>
          </Link>
        ))}
      </div>

      <div className="split" style={{ marginTop: 4 }}>
        <section className="split-pane">
          <div className="split-head">
            <Icon name="code" size={13} style={{ color: 'var(--steel)' }} />
            <span className="t">运行时生成的路由</span>
            <span className="badge badge-brass" style={{ marginLeft: 'auto' }}>
              {blueprint.routes.length} 条
            </span>
          </div>
          <div className="split-body flush">
            <table>
              <thead>
                <tr>
                  <th>路径</th>
                  <th>页面</th>
                  <th>模型</th>
                </tr>
              </thead>
              <tbody>
                {blueprint.routes.slice(0, 8).map((r) => (
                  <tr key={r.path}>
                    <td className="cell-code">{r.path}</td>
                    <td>
                      <span className="badge">{r.page}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 11, color: 'var(--steel)' }}>
                      {r.modelKey}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {blueprint.routes.length > 8 && (
              <div className="pager">
                还有 {blueprint.routes.length - 8} 条，在建模器的「路由蓝图」中查看全部
              </div>
            )}
          </div>
        </section>

        <section className="split-pane">
          <div className="split-head">
            <Icon name="layers" size={13} style={{ color: 'var(--steel)' }} />
            <span className="t">元模型清单</span>
          </div>
          <div className="split-body flush">
            <table>
              <thead>
                <tr>
                  <th>模型</th>
                  <th>属性数</th>
                  <th>服务</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(blueprint.models).map((m) => (
                  <tr key={m.key}>
                    <td>
                      <Link
                        to={`/studio/${m.key}`}
                        style={{ color: 'var(--ink)', textDecoration: 'none', fontWeight: 500 }}
                      >
                        {m.label}
                      </Link>
                      <div className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                        {m.key}
                      </div>
                    </td>
                    <td className="mono">{m.fields.length}</td>
                    <td className="mono">{m.services.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
