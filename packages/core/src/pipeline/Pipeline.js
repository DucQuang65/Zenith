import { StreamAggregator } from '../orchestrator/protocols/streamAggregator.js';

/**
 * Pipeline — Composable Stage Executor.
 *
 * Stages are registered with .use() (chainable) and executed sequentially
 * with .execute(). Each stage receives and mutates a shared context object.
 *
 * @example
 * import { Pipeline, SearchStage, FilterStage, SynthesizeStage } from '@zenith/core';
 *
 * const pipeline = new Pipeline('ResearchPipeline')
 *   .use(new SearchStage())
 *   .use(new FilterStage())
 *   .use(new SynthesizeStage());
 *
 * for await (const chunk of orchestrator.executePipeline(pipeline, { query })) {
 *   res.write(chunk);
 * }
 */
export class Pipeline {
  /**
   * @param {string} name — Human-readable pipeline identifier (used in logs and SSE status events)
   */
  constructor(name = 'UnnamedPipeline') {
    this.name = name;
    this.stages = [];
  }

  /**
   * Register a stage into this pipeline.
   * @param {import('./BaseStage.js').BaseStage} stage
   * @returns {Pipeline} this — enables method chaining
   */
  use(stage) {
    this.stages.push(stage);
    return this;
  }

  /**
   * Execute all registered stages in sequence.
   * Context flows through each stage. Any stage may yield SSE chunks.
   * If a stage throws, the pipeline emits an error event and halts.
   *
   * @param {object} initialContext
   * @param {import('../orchestrator/aiOrchestrator.js').AIOrchestrator} orchestrator
   */
  async *execute(initialContext, orchestrator) {
    const pipelineId = `pipe-${Date.now()}`;
    const context = { ...initialContext, _pipelineId: pipelineId, _pipelineName: this.name };

    yield StreamAggregator.formatSSE(pipelineId, 'status', {
      pipeline: this.name,
      message: 'Pipeline started',
      totalStages: this.stages.length,
    });

    for (let i = 0; i < this.stages.length; i++) {
      const stage = this.stages[i];
      const stageName = stage.constructor.name;

      yield StreamAggregator.formatSSE(pipelineId, 'status', {
        stage: stageName,
        step: i + 1,
        total: this.stages.length,
      });

      try {
        yield* stage.execute(context, orchestrator);
      } catch (err) {
        yield StreamAggregator.formatSSE(pipelineId, 'error', {
          stage: stageName,
          message: err.message,
        });
        return; // Halt pipeline on unrecovered stage failure
      }
    }

    yield StreamAggregator.formatSSE(pipelineId, 'status', {
      pipeline: this.name,
      message: 'Pipeline completed',
    });
  }
}
