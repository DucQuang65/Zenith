/**
 * @zenith/core — Public API
 *
 * Install:  npm install @zenith/core
 * Optional: npm install puppeteer  (enables Tier-2 deep crawl in FilterStage)
 *
 * @example
 * import { AIOrchestrator, Pipeline, InMemoryAdapter,
 *          SearchStage, FilterStage, SynthesizeStage } from '@zenith/core';
 *
 * const orchestrator = new AIOrchestrator({
 *   providers: { gemini: process.env.GEMINI_API_KEY },
 *   adapter: new InMemoryAdapter(500),
 * });
 *
 * const pipeline = new Pipeline('Research')
 *   .use(new SearchStage())
 *   .use(new FilterStage())
 *   .use(new SynthesizeStage());
 *
 * for await (const chunk of orchestrator.executePipeline(pipeline, { query })) {
 *   res.write(chunk);
 * }
 */

// ─── Core Engine ─────────────────────────────────────────────────────────────
export { AIOrchestrator } from './orchestrator/aiOrchestrator.js';
export { Pipeline }       from './pipeline/Pipeline.js';
export { BaseStage }      from './pipeline/BaseStage.js';
export { StreamAggregator } from './orchestrator/protocols/streamAggregator.js';

// ─── Providers (Advanced Usage) ───────────────────────────────────────────────
export { AnthropicProvider }  from './orchestrator/providers/anthropic.provider.js';
export { GeminiProvider }     from './orchestrator/providers/gemini.provider.js';
export { OpenRouterProvider } from './orchestrator/providers/openrouter.provider.js';
export { BaseProvider }       from './orchestrator/providers/base.provider.js';

// ─── Quota & Adapters ────────────────────────────────────────────────────────
export { QuotaService }    from './services/quota.service.js';
export { IQuotaAdapter }   from './adapters/IQuotaAdapter.js';
export { InMemoryAdapter } from './adapters/InMemoryAdapter.js';

// ─── Built-in Stages ─────────────────────────────────────────────────────────
export { SearchStage }    from './stages/search/search.stage.js';
export { FilterStage }    from './stages/filter/filter.stage.js';
export { CitationStage }  from './stages/citation/citation.stage.js';
export { SynthesizeStage } from './stages/synthesize/synthesize.stage.js';
export { ChatStage }      from './stages/chat/chat.stage.js';
