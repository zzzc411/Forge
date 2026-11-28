import { Link } from 'react-router-dom';
import { useMeta } from '../meta.jsx';
import { Icon } from '../components/Icon.jsx';

export default function About() {
  const { blueprint } = useMeta();
  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <div className="eyebrow mono">ABOUT FORGE</div>
          <h1>这个平台在做什么</h1>
        </div>
      </div>

      <div className="split">
        <section className="split-pane">
          <div className="split-head">
            <span className="t">四类元数据</span>
          </div>
          <div className="split-body">
            <table>
              <tbody>
                {[
                  ['模型 Model', '一张业务表的元描述：叫什么、图标、归哪个业务域', 'forge_meta_model'],
                  ['属性 Field', '一列的定义：类型、必填、唯一、可搜索、引用哪张表', 'forge_meta_field'],
                  ['服务 Service', '挂在模型上的逻辑：生成编码、校验、批量更新', 'forge_meta_service'],
                  ['视图 View', '页面怎么长：列表显示哪些列、表单怎么排', 'forge_meta_view'],
                ].map(([a, b, c]) => (
                  <tr key={a}>
                    <td style={{ width: 130, fontWeight: 500 }}>{a}</td>
                    <td style={{ color: 'var(--steel)' }}>{b}</td>
                    <td className="mono" style={{ fontSize: 10, color: 'var(--steel-light)' }}>
                      {c}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="split-pane">
          <div className="split-head">
            <span className="t">铸造过程</span>
          </div>
          <div className="split-body">
            <ol style={{ color: 'var(--steel)', fontSize: 13, lineHeight: 2.1, paddingLeft: 18 }}>
              <li>
                开发者在 <Link to="/studio">Studio</Link> 中定义模型与属性 → 写入元数据表
              </li>
              <li>
                平台自动建物理表 <code className="mono">forge_data_{'{modelKey}'}</code>
              </li>
              <li>
                请求 <code className="mono">/api/data/:model</code> 时，引擎即时读元模型 → 拼 SQL → 返回
              </li>
              <li>
                <code className="mono">/api/meta/_openapi.json</code> 即时生成 API 文档
              </li>
              <li>
                前端启动拉取 <Link to="/studio/blueprint">路由蓝图</Link> → 动态挂载 React 路由
              </li>
              <li>
                列表/表单/详情由 <code className="mono">ViewRenderer</code> 按字段类型自动渲染
              </li>
            </ol>
            <div className="alert alert-info" style={{ marginTop: 12 }}>
              平台运行时有 <strong>{Object.keys(blueprint.models).length}</strong> 个模型、
              <strong>{blueprint.routes.length}</strong> 条动态路由。新增一个模型，这些数字会变，而代码不用改。
            </div>
          </div>
        </section>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="split-head">
          <Icon name="code" size={13} style={{ color: 'var(--steel)' }} />
          <span className="t">技术栈</span>
        </div>
        <div className="split-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 16 }}>
            {[
              ['运行时', 'Node.js 24 + Express 4'],
              ['存储', 'SQLite（node:sqlite 内置，零原生编译）'],
              ['前端', 'React 18 + Vite + React Router 6'],
              ['依赖', '仅 express / cors / react，无 UI 组件库'],
            ].map(([k, v]) => (
              <div key={k}>
                <div className="eyebrow mono">{k}</div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
