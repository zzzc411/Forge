import { Link } from 'react-router-dom';
import { useMeta } from '../meta.jsx';
import { Icon } from '../components/Icon.jsx';

export default function Blueprint() {
  const { blueprint } = useMeta();

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <div className="eyebrow mono">ROUTE BLUEPRINT · 路由蓝图</div>
          <h1>路由蓝图</h1>
          <div className="desc">
            这份 JSON 是前端启动时拉取的全部信息。它决定了有哪些页面、哪个模型、用哪个视图。
            前端没有硬编码任何业务路由 —— 全部从这份蓝图动态挂载。
          </div>
        </div>
        <Link className="btn" to="/studio">
          <Icon name="wrench" size={14} />
          建模器
        </Link>
      </div>

      <div className="split">
        <section className="split-pane">
          <div className="split-head">
            <span className="t">动态路由表（{blueprint.routes.length}）</span>
          </div>
          <div className="split-body flush">
            <table>
              <thead>
                <tr>
                  <th>路径</th>
                  <th>页面组件</th>
                  <th>视图</th>
                </tr>
              </thead>
              <tbody>
                {blueprint.routes.map((r) => (
                  <tr key={r.path}>
                    <td className="cell-code">{r.path}</td>
                    <td>
                      <span className="badge">{r.page}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 10, color: 'var(--steel)' }}>
                      {r.view}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="split-pane">
          <div className="split-head">
            <span className="t">GET /api/meta/bootstrap</span>
            <div style={{ flex: 1 }} />
            <a className="btn btn-sm" href="/api/meta/bootstrap" target="_blank" rel="noreferrer">
              原始 JSON
            </a>
          </div>
          <pre className="code-block" style={{ maxHeight: 520 }}>
            {JSON.stringify(
              {
                version: blueprint.version,
                app: blueprint.app,
                stats: blueprint.stats,
                nav: blueprint.nav,
                routes: blueprint.routes.slice(0, 4),
                models: Object.fromEntries(
                  Object.entries(blueprint.models)
                    .slice(0, 1)
                    .map(([k, m]) => [
                      k,
                      {
                        key: m.key,
                        label: m.label,
                        fieldCount: m.fields.length,
                        fields: m.fields.slice(0, 3),
                      },
                    ])
                ),
              },
              null,
              2
            )}
          </pre>
        </section>
      </div>
    </>
  );
}
