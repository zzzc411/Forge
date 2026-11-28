/**
 * SQLite 适配层。
 *
 * 使用 Node.js 22+ 内置的 `node:sqlite`（DatabaseSync），
 * 因此本项目 **没有任何需要本地编译的原生依赖**：
 *   npm install → 直接可跑，不需要 Python / Visual Studio Build Tools。
 *
 * 这里包一层 minimal ORM-style API，让上层代码与驱动解耦：
 *   db.exec(sql)            → 无返回执行
 *   db.get(sql, ...params)  → 单行对象
 *   db.all(sql, ...params)  → 多行数组
 *   db.run(sql, ...params)  → { changes }
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(__dirname, '../..');
export const DATA_DIR = process.env.FORGE_DATA_DIR || resolve(ROOT, 'data');

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

export const dbFile = process.env.FORGE_DB || resolve(DATA_DIR, 'forge.db');

const raw = new DatabaseSync(dbFile);
raw.exec('PRAGMA journal_mode = WAL;');
raw.exec('PRAGMA foreign_keys = ON;');

/** 把 node:sqlite 的 null-prototype 对象转成普通对象，便于 JSON 序列化与展开 */
function plain(row) {
  if (row == null) return null;
  const out = {};
  for (const k of Object.keys(row)) out[k] = row[k];
  return out;
}

/** node:sqlite 只接受 null/number/bigint/string/Uint8Array，统一在这里兜底 */
function bind(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string') return v;
  if (v instanceof Uint8Array) return v;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export const db = {
  file: dbFile,
  exec(sql) {
    raw.exec(sql);
  },
  get(sql, ...params) {
    const stmt = raw.prepare(sql);
    return plain(stmt.get(...params.map(bind)) ?? null);
  },
  all(sql, ...params) {
    const stmt = raw.prepare(sql);
    return stmt.all(...params.map(bind)).map(plain);
  },
  run(sql, ...params) {
    const stmt = raw.prepare(sql);
    const r = stmt.run(...params.map(bind));
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  },
  /** 事务封装：回调内抛错则整体回滚 */
  tx(fn) {
    raw.exec('BEGIN');
    try {
      const out = fn();
      raw.exec('COMMIT');
      return out;
    } catch (e) {
      try {
        raw.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
      throw e;
    }
  },
  close() {
    raw.close();
  },
  raw,
};

/**
 * 元数据存储表。
 * 元模型本身也是数据 —— 这是 Forge 自举（bootstrap）的关键：
 * 建模器 /studio 的编辑对象，就存在这几张表里。
 */
export function initMetaTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS forge_meta_model (
      key           TEXT PRIMARY KEY,
      label         TEXT NOT NULL,
      plural_label  TEXT NOT NULL,
      icon          TEXT DEFAULT 'box',
      description   TEXT DEFAULT '',
      domain        TEXT DEFAULT 'default',
      nav_order     INTEGER DEFAULT 100,
      is_system     INTEGER DEFAULT 0,
      sequencer     INTEGER DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forge_meta_field (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      model_key     TEXT NOT NULL,
      key           TEXT NOT NULL,
      label         TEXT NOT NULL,
      type          TEXT NOT NULL,
      required      INTEGER DEFAULT 0,
      unique_flag   INTEGER DEFAULT 0,
      searchable    INTEGER DEFAULT 0,
      listable      INTEGER DEFAULT 1,
      default_value TEXT,
      options_json  TEXT,
      ref_model     TEXT,
      ref_display   TEXT,
      help_text     TEXT DEFAULT '',
      field_order   INTEGER DEFAULT 100,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (model_key, key)
    );

    CREATE TABLE IF NOT EXISTS forge_meta_view (
      key             TEXT PRIMARY KEY,
      model_key       TEXT NOT NULL,
      kind            TEXT NOT NULL,
      label           TEXT NOT NULL,
      definition_json TEXT NOT NULL,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (model_key, kind)
    );

    CREATE TABLE IF NOT EXISTS forge_meta_service (
      key         TEXT PRIMARY KEY,
      model_key   TEXT,
      label       TEXT NOT NULL,
      kind        TEXT NOT NULL DEFAULT 'script',
      body        TEXT NOT NULL DEFAULT '',
      params_json TEXT DEFAULT '[]',
      method      TEXT DEFAULT 'POST',
      path        TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forge_meta_change (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      actor       TEXT DEFAULT 'studio',
      action      TEXT NOT NULL,
      target      TEXT NOT NULL,
      detail_json TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forge_sequence (
      rule_key   TEXT NOT NULL,
      period_key TEXT NOT NULL DEFAULT '',
      last_value INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (rule_key, period_key)
    );

    CREATE INDEX IF NOT EXISTS idx_field_model ON forge_meta_field(model_key);
    CREATE INDEX IF NOT EXISTS idx_view_model  ON forge_meta_view(model_key);
  `);
}

export function logChange(action, target, detail = null, actor = 'studio') {
  db.run(
    `INSERT INTO forge_meta_change (actor, action, target, detail_json) VALUES (?,?,?,?)`,
    actor,
    action,
    target,
    detail ? JSON.stringify(detail) : null
  );
}
