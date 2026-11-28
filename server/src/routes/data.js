import { Router } from 'express';
import {
  listRecords,
  getRecord,
  createRecord,
  updateRecord,
  deleteRecord,
  modelCounts,
} from '../engine/dataEngine.js';
import { getModel } from '../meta/repository.js';

const router = Router();

/** 动态资源路由：/:modelKey 由元模型驱动，不是硬编码 */
router.get('/_counts', (req, res) => {
  const counts = modelCounts();
  res.json(
    counts.map((c) => ({ ...c, label: getModel(c.modelKey)?.pluralLabel ?? c.modelKey }))
  );
});

router.get('/:modelKey', (req, res) => {
  res.json(listRecords(req.params.modelKey, req.query));
});

router.post('/:modelKey', (req, res) => {
  const rec = createRecord(req.params.modelKey, req.body ?? {});
  res.status(201).json(rec);
});

router.get('/:modelKey/:id', (req, res) => {
  res.json(getRecord(req.params.modelKey, req.params.id));
});

router.patch('/:modelKey/:id', (req, res) => {
  res.json(updateRecord(req.params.modelKey, req.params.id, req.body ?? {}));
});

router.put('/:modelKey/:id', (req, res) => {
  res.json(updateRecord(req.params.modelKey, req.params.id, req.body ?? {}));
});

router.delete('/:modelKey/:id', (req, res) => {
  res.json(deleteRecord(req.params.modelKey, req.params.id));
});

export default router;
