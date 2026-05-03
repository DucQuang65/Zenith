import { Router } from 'express';
import { handleQARequest } from '../controllers/qa.controller.js';
import { auth } from '../middlewares/auth.js';
import { quotaGuard } from '../middlewares/quotaGuard.js';

const router = Router();

/**
 * Route: Q&A with citations (Module from OpenHay)
 * - Requires Auth to identify user
 * - Check Quota for QA_PIPELINE task
 * - Automatic BYoK detection via x-zenith-key
 */
router.post('/qa/citations', [auth, quotaGuard('QA_PIPELINE')], handleQARequest);

export default router;
