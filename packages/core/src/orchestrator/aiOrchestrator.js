import { AnthropicProvider } from './providers/anthropic.provider.js';
import { GeminiProvider } from './providers/gemini.provider.js';
import { OpenRouterProvider } from './providers/openrouter.provider.js';
import { StreamAggregator } from './protocols/streamAggregator.js';

const PROVIDER_CLASSES = { anthropic: AnthropicProvider, gemini: GeminiProvider, openrouter: OpenRouterProvider };

const DEFAULT_PIPELINE_MAPPING = {
  QA_PIPELINE: {
    CITATION_STAGE:   { provider: 'anthropic',  model: 'claude-3-5-sonnet-20241022' },
    SYNTHESIZE_STAGE: { provider: 'gemini',     model: 'gemini-1.5-flash' },
  },
  CHAT_PIPELINE: {
    DEFAULT: { provider: 'openrouter', model: 'google/gemini-2.0-flash-exp:free' },
  },
  DEFAULT_FALLBACK: { provider: 'openrouter', model: 'google/gemini-2.0-flash-exp:free' },
};

const DEFAULT_FALLBACK_CHAIN = ['gemini', 'anthropic', 'openrouter'];

/**
 * AIOrchestrator — Core AI routing engine.
 *
 * Manages provider selection, BYoK resolution, fallback chains,
 * and pipeline execution. Infrastructure-agnostic.
 *
 * @example
 * import { AIOrchestrator } from '@zenith/core';
 * const orchestrator = new AIOrchestrator({
 *   providers: {
 *     anthropic: process.env.ANTHROPIC_API_KEY,
 *     gemini:    process.env.GEMINI_API_KEY,
 *     openrouter: process.env.OPENROUTER_API_KEY,
 *   },
 * });
 */
export class AIOrchestrator {
  /**
   * @param {object} options
   * @param {object} options.providers          — { anthropic?, gemini?, openrouter? } API keys
   * @param {object} [options.pipelineMapping]  — Custom PIPELINE_MAPPING (overrides default)
   * @param {string[]} [options.fallbackChain]  — Ordered provider names for fallback
   * @param {import('../adapters/IQuotaAdapter.js').IQuotaAdapter} [options.adapter] — Optional quota adapter
   */
  constructor(options = {}) {
    const { providers = {}, pipelineMapping, fallbackChain, adapter } = options;

    this._apiKeys = providers;
    this._pipelineMapping = pipelineMapping || DEFAULT_PIPELINE_MAPPING;
    this._fallbackChain = fallbackChain || DEFAULT_FALLBACK_CHAIN;
    this._adapter = adapter || null;
    this._providers = null; // Lazy-init
  }

  _initProviders() {
    if (this._providers) return this._providers;
    this._providers = {};
    for (const [name, Cls] of Object.entries(PROVIDER_CLASSES)) {
      const key = this._apiKeys[name] || process.env[`${name.toUpperCase()}_API_KEY`];
      this._providers[name] = new Cls(key);
    }
    return this._providers;
  }

  _getRoute(task) {
    const [pipeline, stage] = (task || '').split('.');
    return (
      (pipeline && stage && this._pipelineMapping[pipeline]?.[stage]) ||
      this._pipelineMapping.DEFAULT_FALLBACK
    );
  }

  _resolveProvider(task, byokConfig = null) {
    const route = this._getRoute(task);
    const providers = this._initProviders();

    if (byokConfig?.provider && byokConfig?.apiKey) {
      const Cls = PROVIDER_CLASSES[byokConfig.provider];
      if (Cls) return { provider: new Cls(byokConfig.apiKey), route: { ...route, provider: byokConfig.provider } };
    }

    return { provider: providers[route.provider], route };
  }

  _buildChain(route) {
    const providers = this._initProviders();
    return [
      { name: route.provider, instance: providers[route.provider] },
      ...this._fallbackChain
        .filter((n) => n !== route.provider)
        .map((n) => ({ name: n, instance: providers[n] })),
    ];
  }

  /**
   * Generate a non-streaming response with automatic fallback.
   * @param {string} task    — e.g. 'QA_PIPELINE.CITATION_STAGE'
   * @param {Array}  messages
   * @param {object} options — { model?, max_tokens?, temperature?, byok? }
   */
  async generate(task, messages, options = {}) {
    const { provider: primary, route } = this._resolveProvider(task, options.byok);
    const model = options.model || route.model;
    const chain = this._buildChain(route);
    // Replace primary with BYoK instance if provided
    if (options.byok) chain[0].instance = primary;

    let lastError;
    for (const { name, instance } of chain) {
      try {
        return await instance.generate(messages, { ...options, model });
      } catch (err) {
        lastError = err;
      }
    }
    throw new Error(`[AIOrchestrator] All providers failed. Last error: ${lastError?.message}`);
  }

  /**
   * Stream a response with automatic fallback. Returns an AsyncGenerator.
   * @param {string} task
   * @param {Array}  messages
   * @param {object} options
   */
  async *stream(task, messages, options = {}) {
    const { provider: primary, route } = this._resolveProvider(task, options.byok);
    const model = options.model || route.model;
    const msgId = `orch-${Date.now()}`;
    const chain = this._buildChain(route);
    if (options.byok) chain[0].instance = primary;

    for (const { name, instance } of chain) {
      try {
        yield StreamAggregator.formatSSE(msgId, 'status', { provider: name, model });
        yield* instance.stream(messages, { ...options, model });
        return;
      } catch (err) {
        yield StreamAggregator.formatSSE(msgId, 'status', { message: `Falling back from ${name}...` });
      }
    }
    yield StreamAggregator.formatSSE(msgId, 'error', 'All AI providers failed. Please try again later.');
  }

  /**
   * Execute a Pipeline and stream all resulting SSE chunks.
   * @param {import('../pipeline/Pipeline.js').Pipeline} pipeline
   * @param {object} initialContext
   */
  async *executePipeline(pipeline, initialContext = {}) {
    yield* pipeline.execute(initialContext, this);
  }
}
