import { StreamAggregator } from '../orchestrator/protocols/streamAggregator.js';

/**
 * BaseStage — Interface contract for all Pipeline stages.
 *
 * All stages must extend this class and implement execute().
 * The context object is shared and mutated across all stages in a pipeline.
 *
 * Context Convention:
 *   context.query          {string}   - User input query
 *   context.userId         {string}   - Tenant/user ID for quota enforcement
 *   context.byok           {object}   - { provider, apiKey } for BYoK
 *   context.urls           {string[]} - Set by SearchStage
 *   context.crawledPages   {object[]} - Set by FilterStage
 *   context.citations      {object[]} - Set by CitationStage
 *   context.finalReport    {string}   - Set by SynthesizeStage
 *   context.messages       {Array}    - Set for chat pipelines
 */
export class BaseStage {
  /**
   * Execute this stage. Must be overridden by subclasses.
   * @param {object} context             — Shared pipeline context (mutated in-place)
   * @param {import('../orchestrator/aiOrchestrator.js').AIOrchestrator} orchestrator
   * @yields {string} SSE-formatted chunks (Zenith Stream Protocol)
   */
  // eslint-disable-next-line require-yield
  async *execute(context, orchestrator) {
    throw new Error(`[BaseStage] execute() not implemented in: ${this.constructor.name}`);
  }
}
