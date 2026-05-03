import StreamAggregator from '../../services/orchestrator/protocols/streamAggregator.js';
import logger from '../../config/logger.js';

/**
 * Pipeline - Composable Stage Executor
 *
 * Usage:
 *   const result = pipeline
 *     .use(new SearchStage())
 *     .use(new FilterStage())
 *     .use(new SynthesizeStage());
 *
 *   for await (const chunk of orchestrator.executePipeline(pipeline, { query })) {
 *     res.write(chunk);
 *   }
 */
class Pipeline {
  constructor(name = 'UnnamedPipeline') {
    this.name = name;
    this.stages = [];
  }

  /**
   * Registers a modular stage into the pipeline.
   * @param {BaseStage} stage - Instance of a class extending BaseStage
   * @returns {Pipeline} this (for method chaining: .use().use())
   */
  use(stage) {
    this.stages.push(stage);
    return this;
  }

  /**
   * Executes the entire pipeline sequence.
   * Context is passed sequentially through all stages.
   * Stages can yield SSE chunks for standardized client streaming.
   *
   * @param {object} initialContext - Input data (e.g., { query, userId, byok })
   * @param {AIOrchestrator} orchestrator - Instance of AIOrchestrator
   */
  async *execute(initialContext, orchestrator) {
    const pipelineId = `pipe-${Date.now()}`;
    const context = {
      ...initialContext,
      _pipelineId: pipelineId,
      _pipelineName: this.name,
    };

    logger.info(`[Pipeline:${this.name}] Starting with ${this.stages.length} stages`);
    yield StreamAggregator.formatSSE(pipelineId, 'status', {
      pipeline: this.name,
      message: 'Pipeline started',
      totalStages: this.stages.length,
    });

    for (let i = 0; i < this.stages.length; i++) {
      const stage = this.stages[i];
      const stageName = stage.constructor.name;

      logger.info(`[Pipeline:${this.name}] Running stage ${i + 1}/${this.stages.length}: ${stageName}`);
      yield StreamAggregator.formatSSE(pipelineId, 'status', {
        stage: stageName,
        step: i + 1,
        total: this.stages.length,
      });

      try {
        yield* stage.execute(context, orchestrator);
      } catch (err) {
        logger.error(`[Pipeline:${this.name}] Stage "${stageName}" failed: ${err.message}`);
        yield StreamAggregator.formatSSE(pipelineId, 'error', {
          stage: stageName,
          message: err.message,
        });
        // Terminate pipeline execution on stage failure
        return;
      }
    }

    logger.info(`[Pipeline:${this.name}] Completed successfully`);
    yield StreamAggregator.formatSSE(pipelineId, 'status', {
      pipeline: this.name,
      message: 'Pipeline completed',
    });
  }
}

export default Pipeline;
