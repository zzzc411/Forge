import { Router } from 'express';
import { runService, nextCode, listRules } from '../engine/serviceEngine.js';
import { db } from '../db.js';

const router = Router();

/** 执行开发者定义的服务 */
router.post('/:key', async (req, res, next) => {
  try {
    const r = await runService(req.params.key, req.body ?? {});
    res.json(r);
  } catch (e) {
    next(e);
  }
});

/** 按编码规则取下一个编码 */
router.post('/_code/:ruleKey', (req, res, next) => {
  try {
    res.json(nextCode(req.params.ruleKey, req.body ?? {}));
  } catch (e) {
    next(e);
  }
});

/** 规则的“预演”：不消耗流水号，用于建模器预览 */
router.get('/_code/:ruleKey/preview', (req, res, next) => {
  try {
    const r = nextCode(req.params.ruleKey, {}, 'preview');
    // 预演：回滚一次，保证不消耗
    db.run(
      `UPDATE forge_sequence SET last_value = last_value - 1, updated_at = datetime('now')
       WHERE rule_key = ? AND period_key = ?`,
      req.params.ruleKey,
      r.periodKey
    );
    res.json({ ...r, preview: true });
  } catch (e) {
    next(e);
  }
});

router.get('/_rules', (req, res) => res.json(listRules()));

export default router;
