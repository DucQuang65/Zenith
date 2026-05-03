/**
 * BaseStage - Standard interface for all Pipeline stages.
 *
 * All stages must extend this class and implement the execute() method.
 * Context object is shared across the entire pipeline lifecycle:
 *
 * Context Convention:
 *   context.query          {string}   - User input query
 *   context.userId         {number}   - User ID for quota enforcement
 *   context.byok           {object}   - { provider, apiKey } for BYoK configuration
 *   context.urls           {string[]} - SearchStage results
 *   context.crawledPages   {object[]} - FilterStage results
 *   context.citations      {object[]} - CitationStage results
 *   context.finalReport    {string}   - Final SynthesizeStage output
 */
class BaseStage {
  /**
   * Executes the stage logic. Must be overridden by subclasses.
   *
   * @param {object} context     - Pipeline context object (modified in-place)
   * @param {AIOrchestrator} orchestrator - Orchestrator instance for AI model access
   * @yields {string} SSE chunks (Zenith Stream Protocol standard)
   */
  // eslint-disable-next-line require-yield
  async *execute(context, orchestrator) {
    throw new Error(`execute() not implemented in stage: ${this.constructor.name}`);
  }
}

export default BaseStage;
