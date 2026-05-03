import orchestrator from '../services/orchestrator/aiOrchestrator.service.js';
import Pipeline from '../pipelines/core/Pipeline.js';
import SearchStage from '../pipelines/stages/qa/search.stage.js';
import FilterStage from '../pipelines/stages/qa/filter.stage.js';
import CitationStage from '../pipelines/stages/qa/citation.stage.js';
import SynthesizeStage from '../pipelines/stages/qa/synthesize.stage.js';
import logger from '../config/logger.js';

/**
 * POST /api/qa
 * Body: { query: string, byok?: { provider, apiKey }, searchCount?: number }
 *
 * Full demonstration of mounting a Pipeline into an Express controller.
 * Auth and Quota middlewares should be hooked into routes before calling this function.
 */
export const handleQARequest = async (req, res) => {
  const { query, byok, searchCount = 5 } = req.body;

  if (!query?.trim()) {
    return res.status(400).json({ error: 'Query is required.' });
  }

  // --- SSE Headers ---
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const initialContext = {
    query: query.trim(),
    userId: req.user?.id,   // Injected by Auth middleware
    byok: byok || null,
    searchCount,
    resourceUnitsUsed: 0,   // FilterStage will accumulate units here
  };

  // --- Build and Run Pipeline ---
  const qaPipeline = new Pipeline('QnA-with-Citations')
    .use(new SearchStage(searchCount))
    .use(new FilterStage())
    .use(new CitationStage())
    .use(new SynthesizeStage());

  try {
    for await (const chunk of orchestrator.executePipeline(qaPipeline, initialContext)) {
      if (res.writable) res.write(chunk);
    }
  } catch (err) {
    logger.error(`[QA Controller] Unexpected error: ${err.message}`);
    if (res.writable) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: 'Internal server error.' })}\n\n`);
    }
  } finally {
    // --- Post-Pipeline Quota Deduction ---
    // Deduct actual quota AFTER knowing exactly how many resources were used
    if (req.user && !byok) {
      logger.info(`[QA Controller] Deducting ${initialContext.resourceUnitsUsed} units for user ${req.user.id}`);
      // quotaService.deductPost(req.user.id, initialContext.resourceUnitsUsed);
      // (Will implement once Auth middleware is finalized)
    }

    if (res.writable) res.end();
  }
};
