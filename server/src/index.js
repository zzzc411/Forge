import express from 'express';
import cors from 'cors';
import { pathToFileURL } from 'node:url';
import { initMetaTables } from './db.js';
import { ensureAllDataTables, getMetaGraph, getModel } from './meta/repository.js';
import { buildBootstrap, buildOpenApi } from './engine/blueprint.js';
import { recoverFromCrash, installWatchdog } from './engine/watchdog.js';
import dataRoutes from './routes/data.js';
import metaRoutes from './routes/meta.js';
import serviceRoutes from './routes/service.js';

export function createApp() {
  initMetaTables();
  ensureAllDataTables();
  recoverFromCrash();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    const g = getMetaGraph();
    res.json({
      ok: true,
      platform: 'Forge',
      version: '1.0.0',
      models: g.order.length,
      metaVersion: g.version,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/meta/bootstrap', (req, res) => res.json(buildBootstrap()));
  app.get('/api/meta/_openapi.json', (req, res) => res.json(buildOpenApi()));

  app.use('/api/data', dataRoutes);
  app.use('/api/meta', metaRoutes);
  app.use('/api/services', serviceRoutes);

  // 404
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'not_found', message: `接口不存在：${req.method} ${req.originalUrl}` });
  });

  // 统一错误处理
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[forge]', err);
    res.status(status).json({
      error: status === 422 ? 'validation_error' : status === 409 ? 'conflict' : 'error',
      message: err.message || '服务器内部错误',
      details: err.details || undefined,
    });
  });

  return app;
}

const PORT = Number(process.env.PORT || 4000);

// 只有被直接运行时才监听端口；被 import（测试/冒烟）时不监听，避免端口冲突。
// 用 pathToFileURL 比较更可靠（Windows 路径、中文目录均安全）。
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const app = createApp();
  installWatchdog({ hardLimitMs: Number(process.env.FORGE_HARD_LIMIT_MS || 5000) });
  app.listen(PORT, () => {
    console.log(`\n  🔥 Forge Runtime 已启动`);
    console.log(`     平台 API : http://localhost:${PORT}/api`);
    console.log(`     路由蓝图 : http://localhost:${PORT}/api/meta/bootstrap`);
    console.log(`     元模型文档: http://localhost:${PORT}/api/meta/_openapi.json\n`);
  });
}

export { getModel };
