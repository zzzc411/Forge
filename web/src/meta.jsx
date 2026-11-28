import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { api } from './api.js';

const MetaContext = createContext(null);

export function MetaProvider({ children }) {
  const [blueprint, setBlueprint] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const reloadRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const bp = await api.get('/api/meta/bootstrap');
      setBlueprint(bp);
      setError(null);
    } catch (e) {
      setError(e.message || '无法连接后端服务');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /**
   * 元模型变更广播。
   * Studio 保存元模型后会 dispatch('forge:meta-changed')，
   * 这里监听并重新拉取蓝图 —— 蓝图 version 变化会触发路由表重建（见 main.jsx），
   * 于是新模型的路由**无需刷新页面**即可使用。
   */
  useEffect(() => {
    reloadRef.current = load;
    const handler = () => load();
    window.addEventListener('forge:meta-changed', handler);
    return () => window.removeEventListener('forge:meta-changed', handler);
  }, [load]);

  return (
    <MetaContext.Provider value={{ blueprint, loading, error, reload: load }}>
      {children}
    </MetaContext.Provider>
  );
}

export function useMeta() {
  const ctx = useContext(MetaContext);
  if (!ctx) throw new Error('useMeta 必须在 MetaProvider 内使用');
  return ctx;
}

/**
 * 单个模型的 schema。
 * 前端所有渲染都从这里取字段定义 —— 没有任何硬编码的业务字段。
 */
export function useModel(modelKey) {
  const { blueprint } = useMeta();
  return blueprint?.models?.[modelKey] ?? null;
}

/** 元模型变更后广播，触发全局蓝图重载与路由重建 */
export function notifyMetaChanged() {
  window.dispatchEvent(new CustomEvent('forge:meta-changed'));
}
