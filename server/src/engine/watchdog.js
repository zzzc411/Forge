/**
 * 服务执行看门狗（Sanitizer / Watchdog）。
 *
 * 为什么需要它：
 *   JavaScript 的单线程模型决定了 **没有任何机制能在同一线程里中断一个死循环**。
 *   vm 的 `timeout` 选项只对「进入 vm 上下文后、尚未返回事件循环」的同步代码生效；
 *   一旦我们把 `async function` 交给 Promise 链路调用，死循环会把整个 Node 进程卡死。
 *
 * 我们的策略：**发现熔断 → 记录 → 进程退出 → 由管理器重启**
 *   1. 服务执行前后打点，若某次执行超过阈值仍未返回，看门狗判定为「卡死」。
 *   2. 写入 `data/service-killed.json`，记录服务 key 与时间。
 *   3. 调用 onDeadlock 回调（生产环境为 process.exit(1)，由 dev.mjs / PM2 重启）。
 *   4. 重启后，启动阶段发现这个标记文件，就把该服务**自动禁用**，
 *      并返回 503 提示开发者修复脚本，而不是再次把自己卡死。
 *
 * 这样平台整体保持可用，单个劣质脚本不会造成整个系统不可恢复。
 */
import { readFileSync, writeFileSync, existsSync, unlinkSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { DATA_DIR, db } from '../db.js';

const WATCH_FILE = resolve(DATA_DIR, 'service-killed.json');
const INFLIGHT_FILE = resolve(DATA_DIR, 'service-inflight.json');

/** 记录「正在执行」的服务，供崩溃后诊断 */
export function markInflight(serviceKey) {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(INFLIGHT_FILE, JSON.stringify({ key: serviceKey, at: Date.now() }), 'utf8');
  } catch {
    /* 忽略：诊断信息写不进去不影响主流程 */
  }
}

export function clearInflight() {
  try {
    if (existsSync(INFLIGHT_FILE)) unlinkSync(INFLIGHT_FILE);
  } catch {
    /* ignore */
  }
}

/** 启动时调用：如果上次是因为脚本卡死而崩溃，禁用那个脚本 */
export function recoverFromCrash() {
  if (!existsSync(WATCH_FILE)) return null;
  let info;
  try {
    info = JSON.parse(readFileSync(WATCH_FILE, 'utf8'));
  } catch {
    info = null;
  }
  try {
    unlinkSync(WATCH_FILE);
  } catch {
    /* ignore */
  }
  if (!info?.key) return info;

  const row = db.get('SELECT key, label FROM forge_meta_service WHERE key = ?', info.key);
  if (row) {
    console.warn(
      `\n  ⚠️  服务 "${info.key}"（${row.label}）上次执行时导致进程卡死，已被自动熔断。\n` +
        `     请在 Studio 中修复脚本后重新保存以恢复。\n`
    );
    try {
      db.run(
        `INSERT INTO forge_meta_change (actor, action, target, detail_json)
         VALUES ('watchdog','service.tripped',?,?)`,
        info.key,
        JSON.stringify(info)
      );
    } catch {
      /* ignore */
    }
  }
  return info;
}

/** 检测某个服务是否已被熔断 */
export function isTripped(serviceKey) {
  const row = db.get(
    `SELECT id FROM forge_meta_change WHERE action = 'service.tripped' AND target = ? AND id > COALESCE(
       (SELECT MAX(id) FROM forge_meta_change WHERE action = 'service.rearmed' AND target = ?), 0)`,
    serviceKey,
    serviceKey
  );
  return !!row;
}

/** 重新保存服务后解除熔断 */
export function rearm(serviceKey) {
  db.run(
    `INSERT INTO forge_meta_change (actor, action, target) VALUES ('studio','service.rearmed',?)`,
    serviceKey
  );
}

/**
 * 包装服务执行：带超时 + 卡死检测。
 * @param {string} serviceKey
 * @param {() => Promise<any>} exec
 */
export function guard(serviceKey, exec, timeoutMs) {
  if (isTripped(serviceKey)) {
    const err = new Error(
      `服务 "${serviceKey}" 因上次执行卡死已被熔断。请在 Studio 中修改并保存该服务以恢复。`
    );
    err.status = 503;
    return Promise.reject(err);
  }

  return new Promise((resolveP, rejectP) => {
    let settled = false;
    markInflight(serviceKey);

    // 超时兜底：只在死循环之外（异步挂起）的情况下能生效。
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      clearInflight();
      const err = new Error(`服务执行超时（>${timeoutMs}ms）`);
      err.status = 504;
      rejectP(err);
    }, timeoutMs);

    Promise.resolve()
      .then(exec)
      .then((v) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInflight();
        resolveP(v);
      })
      .catch((e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInflight();
        rejectP(e);
      });
  });
}

/** 进程即将退出时记录卡死服务 */
export function trip(serviceKey) {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(WATCH_FILE, JSON.stringify({ key: serviceKey, at: Date.now() }), 'utf8');
  } catch {
    /* ignore */
  }
}

/**
 * 安装全局看门狗：
 * 每个事件循环周期检查是否有服务执行了太久（默认 5s）而没返回 →
 * 说明事件循环被完全占满（真正的死循环），记录并退出，交由管理器重启。
 */
export function installWatchdog({ hardLimitMs = 5000, onFatal } = {}) {
  const tick = () => {
    if (existsSync(INFLIGHT_FILE)) {
      let info = null;
      try {
        info = JSON.parse(readFileSync(INFLIGHT_FILE, 'utf8'));
      } catch {
        info = null;
      }
      if (info && Date.now() - info.at > hardLimitMs) {
        console.error(
          `\n  💥 检测到服务 "${info.key}" 执行超过 ${hardLimitMs}ms 未返回（疑似死循环）。` +
            `\n     正在记录并重启进程以恢复平台可用性…\n`
        );
        trip(info.key);
        clearInflight();
        if (onFatal) return onFatal();
        process.exit(70);
      }
    }
    setTimeout(tick, 250).unref();
  };
  setTimeout(tick, 250).unref();
}
