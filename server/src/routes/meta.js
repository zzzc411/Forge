import { Router } from 'express';
import { db, logChange } from '../db.js';
import {
  getMetaGraph,
  getModel,
  createModel,
  updateModel,
  deleteModel,
  upsertField,
  deleteField,
  upsertView,
  deleteView,
  upsertService,
  deleteService,
  bumpVersion,
  syncDataTable,
} from '../meta/repository.js';
import { FIELD_TYPE_LIST, VIEW_KINDS, FIELD_TYPES } from '../meta/types.js';
import { listRules } from '../engine/serviceEngine.js';

const router = Router();

/** 元模型总览（Studio 用，与 bootstrap 类似但含原始行） */
router.get('/graph', (req, res) => {
  const g = getMetaGraph({ force: true });
  res.json({
    version: g.version,
    order: g.order,
    models: g.models,
    fieldTypes: FIELD_TYPE_LIST.map((t) => ({ key: t, label: FIELD_TYPES[t].label })),
    viewKinds: VIEW_KINDS,
    rules: listRules(),
  });
});

router.get('/changes', (req, res) => {
  const limit = Math.min(200, Number(req.query.limit) || 50);
  res.json(db.all('SELECT * FROM forge_meta_change ORDER BY id DESC LIMIT ?', limit));
});

// --------------------------- 模型 ---------------------------
router.post('/models', (req, res) => {
  const r = createModel(req.body);
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.status(201).json(r.model);
});

router.patch('/models/:key', (req, res) => {
  const r = updateModel(req.params.key, req.body);
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.json(r.model);
});

router.delete('/models/:key', (req, res) => {
  const r = deleteModel(req.params.key);
  if (!r.ok) return res.status(409).json({ error: 'conflict', details: r.errors, message: r.errors[0] });
  res.json({ ok: true });
});

// --------------------------- 属性 ---------------------------
router.post('/models/:key/fields', (req, res) => {
  const r = upsertField(req.params.key, req.body);
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.status(201).json(r.model);
});

router.patch('/models/:key/fields/:fieldKey', (req, res) => {
  const r = upsertField(req.params.key, { ...req.body, key: req.params.fieldKey });
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.json(r.model);
});

router.delete('/models/:key/fields/:fieldKey', (req, res) => {
  const r = deleteField(req.params.key, req.params.fieldKey);
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors });
  res.json({ ok: true });
});

router.post('/models/:key/fields/reorder', (req, res) => {
  const { order } = req.body ?? {};
  if (!Array.isArray(order)) return res.status(422).json({ message: 'order 必须是数组' });
  order.forEach((fieldKey, i) => {
    db.run(
      `UPDATE forge_meta_field SET field_order = ? WHERE model_key = ? AND key = ?`,
      (i + 1) * 10,
      req.params.key,
      fieldKey
    );
  });
  bumpVersion();
  res.json(getModel(req.params.key));
});

// --------------------------- 视图 ---------------------------
router.put('/models/:key/views/:kind', (req, res) => {
  const r = upsertView(req.params.key, req.params.kind, req.body?.definition ?? req.body, 'studio', req.body?.label);
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.json(getModel(req.params.key));
});

router.delete('/models/:key/views/:kind', (req, res) => {
  deleteView(req.params.key, req.params.kind);
  res.json({ ok: true });
});

// --------------------------- 服务 ---------------------------
router.post('/services', (req, res) => {
  const r = upsertService(req.body);
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.status(201).json({ ok: true, key: req.body.key });
});

router.patch('/services/:key', (req, res) => {
  const r = upsertService({ ...req.body, key: req.params.key });
  if (!r.ok) return res.status(422).json({ error: 'validation_error', details: r.errors, message: r.errors[0] });
  res.json({ ok: true, key: req.params.key });
});

router.delete('/services/:key', (req, res) => {
  if (req.query.kind === 'codemod') {
    db.run(`DELETE FROM forge_meta_service WHERE key = ? AND kind = 'codemod'`, req.params.key);
    logChange('rule.delete', req.params.key);
    bumpVersion();
    return res.json({ ok: true });
  }
  deleteService(req.params.key);
  res.json({ ok: true });
});

// --------------------------- 编码规则 ---------------------------
router.get('/rules', (req, res) => res.json(listRules()));

router.put('/rules/:key', (req, res) => {
  const body = req.body ?? {};
  const errors = [];
  if (body.seqWidth != null && (Number(body.seqWidth) < 1 || Number(body.seqWidth) > 12)) {
    errors.push('流水号位数应在 1~12 之间');
  }
  if (errors.length) return res.status(422).json({ error: 'validation_error', details: errors, message: errors[0] });
  const payload = {
    prefix: body.prefix ?? '',
    separator: body.separator ?? '-',
    dateFormat: body.dateFormat ?? 'none',
    seqWidth: Number(body.seqWidth ?? 4),
    scope: body.scope ?? 'global',
    pattern: body.pattern ?? null,
  };
  const exists = db.get(`SELECT key FROM forge_meta_service WHERE key = ?`, req.params.key);
  if (exists) {
    db.run(
      `UPDATE forge_meta_service SET label=?, body=?, kind='codemod', updated_at=datetime('now') WHERE key=?`,
      body.label || req.params.key,
      JSON.stringify(payload),
      req.params.key
    );
  } else {
    db.run(
      `INSERT INTO forge_meta_service (key, model_key, label, kind, body, params_json, method, path)
       VALUES (?,?,?,'codemod',?,'[]','POST',?)`,
      req.params.key,
      body.modelKey ?? null,
      body.label || req.params.key,
      JSON.stringify(payload),
      `/api/rules/${req.params.key}/next`
    );
  }
  logChange('rule.upsert', req.params.key, payload);
  bumpVersion();
  res.json({ ok: true, key: req.params.key });
});

// --------------------------- 导入 / 导出 ---------------------------
router.get('/export', (req, res) => {
  const models = db.all('SELECT * FROM forge_meta_model ORDER BY nav_order, key');
  const fields = db.all('SELECT * FROM forge_meta_field ORDER BY model_key, field_order, key');
  const views = db.all('SELECT * FROM forge_meta_view ORDER BY model_key, kind');
  const services = db.all('SELECT * FROM forge_meta_service ORDER BY key');
  res.setHeader('Content-Disposition', 'attachment; filename="forge-metamodel.json"');
  res.json({
    _format: 'forge.metamodel/v1',
    exportedAt: new Date().toISOString(),
    models,
    fields,
    views,
    services,
  });
});

router.post('/import', (req, res) => {
  const payload = req.body;
  if (!payload || payload._format !== 'forge.metamodel/v1') {
    return res.status(422).json({ message: '文件格式不正确，需为 forge.metamodel/v1' });
  }
  let created = 0;
  let updated = 0;
  db.tx(() => {
    for (const m of payload.models ?? []) {
      const exists = db.get('SELECT key FROM forge_meta_model WHERE key=?', m.key);
      if (exists) {
        updateModel(m.key, { label: m.label, pluralLabel: m.plural_label, icon: m.icon, navOrder: m.nav_order });
        updated++;
      } else {
        createModel({
          key: m.key,
          label: m.label,
          pluralLabel: m.plural_label,
          icon: m.icon,
          description: m.description,
          domain: m.domain,
          navOrder: m.nav_order,
        });
        created++;
      }
    }
    for (const f of payload.fields ?? []) {
      upsertField(f.model_key, {
        key: f.key,
        label: f.label,
        type: f.type,
        required: !!f.required,
        unique_flag: !!f.unique_flag,
        searchable: !!f.searchable,
        listable: !!f.listable,
        default_value: f.default_value,
        options_json: f.options_json,
        ref_model: f.ref_model,
        ref_display: f.ref_display,
        help_text: f.help_text,
        field_order: f.field_order,
      });
    }
    for (const v of payload.views ?? []) {
      upsertView(v.model_key, v.kind, v.definition_json, 'import', v.label);
    }
    for (const s of payload.services ?? []) {
      upsertService(
        {
          key: s.key,
          model_key: s.model_key,
          label: s.label,
          kind: s.kind,
          body: s.body,
          params: JSON.parse(s.params_json || '[]'),
          method: s.method,
          path: s.path,
        },
        'import'
      );
    }
  });
  ensureTablesAfterImport();
  res.json({ ok: true, created, updated });
});

function ensureTablesAfterImport() {
  const g = getMetaGraph({ force: true });
  for (const k of g.order) syncDataTable(k);
}

export default router;
