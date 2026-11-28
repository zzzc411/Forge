import { Suspense, lazy, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router-dom';
import { useMeta } from '../meta.jsx';
import { Icon } from './Icon.jsx';

/**
 * 动态路由加载器。
 *
 * 路由表来自后端 /api/meta/bootstrap（RouteBlueprint），
 * 前端在启动时把它映射成 React Router 的 Route 对象，用 React.lazy 按页面类型分块加载。
 * —— 模型增删改名后，刷新页面即可看到新路由，无需重新构建前端。
 */
const pageRegistry = {
  list: lazy(() => import('../pages/ModelList.jsx')),
  form: lazy(() => import('../pages/ModelForm.jsx')),
  detail: lazy(() => import('../pages/ModelDetail.jsx')),
};

export function DynamicRoute({ page, modelKey }) {
  const Comp = pageRegistry[page];
  const { blueprint } = useMeta();
  const schema = blueprint?.models?.[modelKey];
  if (!Comp || !schema) return null;
  return (
    <Suspense
      fallback={
        <div className="empty">
          <div className="eyebrow mono">铸件加载中…</div>
        </div>
      }
    >
      <Comp schema={schema} />
    </Suspense>
  );
}

/** 根据蓝图生成路由元素列表 */
export function useDynamicRoutes() {
  const { blueprint } = useMeta();
  return useMemo(() => {
    if (!blueprint) return [];
    return blueprint.routes.map((r) => (
      <Route key={r.path} path={r.path.replace(/^\/app/, '')} element={<DynamicRoute {...r} />} />
    ));
  }, [blueprint]);
}

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" stroke="#B98A2E" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M12 7 7.5 9.5v5L12 17l4.5-2.5v-5L12 7Z" stroke="#E8EBEF" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M12 2v5M3 7l4.5 2.5M21 7l-4.5 2.5M7.5 14.5 3 17M16.5 14.5 21 17M12 17v5" stroke="#7F8794" strokeWidth="1" />
    </svg>
  );
}

export function AppShell() {
  const { blueprint, loading, error, reload } = useMeta();
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();

  if (loading) {
    return (
      <div className="boot">
        <div className="boot-inner">
          <div className="boot-mark">FORGE · 读取元模型</div>
          <div className="boot-bar" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="boot">
        <div className="boot-inner" style={{ maxWidth: 420 }}>
          <h2 style={{ marginBottom: 8 }}>无法连接 Forge Runtime</h2>
          <p style={{ color: 'var(--steel)', fontSize: 13 }}>
            {error}
            <br />
            请确认后端已启动：<code className="mono">npm run dev</code>
          </p>
          <button className="btn btn-primary" onClick={reload} style={{ marginTop: 16 }}>
            <Icon name="refresh" size={14} />
            重试
          </button>
        </div>
      </div>
    );
  }

  const bizNav = blueprint.nav;

  return (
    <div className="app-shell">
      <Link to="/" className="brand">
        <BrandMark />
        <div>
          <div className="brand-name">FORGE</div>
          <div className="brand-sub">模型驱动低代码平台</div>
        </div>
      </Link>

      <div className="topbar">
        <button
          className="btn btn-dark btn-sm menu-toggle"
          onClick={() => setNavOpen((o) => !o)}
          aria-label="切换导航"
        >
          <Icon name="menu" size={15} />
        </button>

        <div className="mono" style={{ fontSize: 11, color: '#7F8794', letterSpacing: '0.08em' }}>
          {blueprint.models && Object.keys(blueprint.models).length} 个模型 ·{' '}
          {blueprint.routes.length} 条动态路由 · v{blueprint.version}
        </div>

        <div className="topbar-spacer" />

        <NavLink to="/studio" className="btn btn-dark btn-sm">
          <Icon name="wrench" size={13} />
          建模器
        </NavLink>
        <a
          href="/api/meta/_openapi.json"
          target="_blank"
          rel="noreferrer"
          className="btn btn-dark btn-sm"
          title="由元模型即时生成的 API 文档"
        >
          <Icon name="code" size={13} />
          API
        </a>
      </div>

      <nav className={`nav ${navOpen ? 'open' : ''}`} onClick={() => setNavOpen(false)}>
        <div>
          <div className="nav-group-label">业务应用</div>
          <NavLink to="/" end className="nav-item">
            <Icon name="grid" size={15} />
            总览
          </NavLink>
          {bizNav.map((n) => (
            <NavLink key={n.modelKey} to={n.path} className="nav-item">
              <Icon name={n.icon} size={15} />
              {n.label}
            </NavLink>
          ))}
        </div>

        <div>
          <div className="nav-group-label">平台</div>
          <NavLink to="/studio" className="nav-item">
            <Icon name="wrench" size={15} />
            建模器 Studio
          </NavLink>
          <NavLink to="/studio/services" className="nav-item">
            <Icon name="bolt" size={15} />
            服务与规则
          </NavLink>
          <NavLink to="/about" className="nav-item">
            <Icon name="flask" size={15} />
            平台说明
          </NavLink>
        </div>

        <div style={{ marginTop: 'auto', padding: '0 12px' }}>
          <div className="mono" style={{ fontSize: 10, color: '#5b6472', lineHeight: 1.7 }}>
            {location.pathname}
          </div>
        </div>
      </nav>

      <main className="main">
        <div className="main-inner">
          <div className="fade-in" key={location.pathname}>
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}

// react-router 的 Route 需要在模块作用域引入
import { Route } from 'react-router-dom';
