import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { MetaProvider, useMeta } from './meta.jsx';
import { AppShell, DynamicRoute } from './components/AppShell.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Studio from './pages/Studio.jsx';
import Services from './pages/Services.jsx';
import Blueprint from './pages/Blueprint.jsx';
import About from './pages/About.jsx';
import './styles.css';

function NotFound() {
  return (
    <div className="empty">
      <h2>这个页面不存在</h2>
      <p>可能是元模型已经改动，原来的路由被重新铸造成了别的形状。</p>
      <a className="btn btn-primary" href="/">
        回到总览
      </a>
    </div>
  );
}

/**
 * 业务路由由蓝图生成。前端代码里没有任何 /app/materials 这样的硬编码路径。
 */
function buildAppRoutes(blueprint) {
  return blueprint.routes.map((r) => ({
    path: `app/${r.path.replace(/^\/app\//, '')}`,
    element: <DynamicRoute {...r} />,
  }));
}

function RouterHost() {
  const { blueprint } = useMeta();

  // 关键：路由表随蓝图版本重建。
  // Studio 保存元模型后会调用 reload() → 蓝图 version 变化 → 这里生成新的 router，
  // 于是新模型的路由立刻出现在应用里，不需要手动刷新页面。
  const router = useMemo(() => {
    const routes = [
      {
        path: '/',
        element: <AppShell />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: 'studio', element: <Studio /> },
          { path: 'studio/blueprint', element: <Blueprint /> },
          { path: 'studio/services', element: <Services /> },
          { path: 'studio/:modelKey', element: <Studio /> },
          { path: 'about', element: <About /> },
          ...(blueprint ? buildAppRoutes(blueprint) : []),
          { path: '*', element: <NotFound /> },
        ],
      },
    ];
    return createBrowserRouter(routes);
  }, [blueprint?.version]);

  return <RouterProvider router={router} />;
}

function App() {
  return (
    <MetaProvider>
      <RouterHost />
    </MetaProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
