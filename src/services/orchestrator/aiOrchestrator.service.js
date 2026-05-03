import AnthropicProvider from './providers/anthropic.provider.js';
import GeminiProvider from './providers/gemini.provider.js';
import OpenRouterProvider from './providers/openrouter.provider.js';
import StreamAggregator from './protocols/streamAggregator.js';
import logger from '../../config/logger.js';
import { validateAIRequest } from '../../utils/validator.js';

import { PIPELINE_MAPPING, FALLBACK_CHAIN } from '../../config/ai-mapping.js';

class AIOrchestrator {
  constructor() {
    this.providers = null;
  }

  _initProviders() {
    if (this.providers) {
      return this.providers;
    }

    this.providers = {
      anthropic: new AnthropicProvider(process.env.ANTHROPIC_API_KEY),
      gemini: new GeminiProvider(process.env.GEMINI_API_KEY),
      openrouter: new OpenRouterProvider(process.env.OPENROUTER_API_KEY),
    };

    return this.providers;
  }

  /**
   * Helper function to get routing configuration based on task string.
   * Format: "PIPELINE_NAME.STAGE_NAME" (e.g. "QA_PIPELINE.CITATION_STAGE")
   */
  _getRouteForTask(task) {
    const [pipeline, stage] = task.split('.');
    if (pipeline && stage && PIPELINE_MAPPING[pipeline] && PIPELINE_MAPPING[pipeline][stage]) {
      return PIPELINE_MAPPING[pipeline][stage];
    }
    return PIPELINE_MAPPING.DEFAULT_FALLBACK || { provider: 'openrouter', model: 'google/gemini-2.0-flash-exp:free' };
  }

  /**
   * Resolves the appropriate provider instance for the given task.
   * Prioritizes BYoK (Bring Your Own Key) configuration if provided.
   * @param {string} task - Task identifier (e.g., 'QA_PIPELINE.CITATION_STAGE')
   * @param {object} byokConfig - Optional { provider, apiKey } configuration provided by the user.
   */
  _resolveProvider(task, byokConfig = null) {
    const route = this._getRouteForTask(task);
    const providers = this._initProviders();

    if (byokConfig?.provider && byokConfig?.apiKey) {
      const ProviderClass = {
        anthropic: AnthropicProvider,
        gemini: GeminiProvider,
        openrouter: OpenRouterProvider,
      }[byokConfig.provider];
      if (ProviderClass) {
        logger.info(`[Orchestrator] BYoK mode: using user-provided ${byokConfig.provider} key`);
        return { provider: new ProviderClass(byokConfig.apiKey), route: { provider: byokConfig.provider, model: route.model } };
      }
    }

    return { provider: providers[route.provider], route };
  }

  /**
   * Generates non-streaming text completions.
   * Implements automated fallback mechanisms upon provider failure.
   */
  async generate(task, messages, options = {}) {
    // 1. Validate Input
    validateAIRequest({ task, messages, options });

    const { provider: primaryProvider, route } = this._resolveProvider(task, options.byok);
    const model = options.model || route.model;
    const providers = this._initProviders();

    const chain = [
      { name: route.provider, instance: primaryProvider },
      ...FALLBACK_CHAIN
        .filter(name => name !== route.provider)
        .map(name => ({ name, instance: providers[name] })),
    ];

    let lastError;
    for (const { name, instance } of chain) {
      try {
        logger.info(`[Orchestrator] generate() | task="${task}" | provider="${name}" | model="${model}"`);
        const result = await instance.generate(messages, { ...options, model });
        return result;
      } catch (err) {
        logger.warn(`[Orchestrator] Provider "${name}" failed: ${err.message}. Trying next...`);
        lastError = err;
      }
    }

    throw new Error(`[Orchestrator] All providers failed. Last error: ${lastError?.message}`);
  }

  /**
   * Generates streaming text completions. Returns an AsyncGenerator yielding standardized SSE events.
   * Implements automated fallback mechanisms upon provider initialization failure.
   */
  async *stream(task, messages, options = {}) {
    // 1. Validate Input
    validateAIRequest({ task, messages, options });

    const { provider: primaryProvider, route } = this._resolveProvider(task, options.byok);
    const model = options.model || route.model;
    const msgId = `orch-${Date.now()}`;
    const providers = this._initProviders();

    const chain = [
      { name: route.provider, instance: primaryProvider },
      ...FALLBACK_CHAIN
        .filter(name => name !== route.provider)
        .map(name => ({ name, instance: providers[name] })),
    ];

    for (const { name, instance } of chain) {
      try {
        logger.info(`[Orchestrator] stream() | task="${task}" | provider="${name}" | model="${model}"`);
        // Emit status event to inform the client of the active model
        yield StreamAggregator.formatSSE(msgId, 'status', { provider: name, model });
        yield* instance.stream(messages, { ...options, model });
        return; // Successful stream initialization. Exit fallback loop.
      } catch (err) {
        logger.warn(`[Orchestrator] Stream from "${name}" failed at init: ${err.message}. Trying next...`);
        yield StreamAggregator.formatSSE(msgId, 'status', { message: `Falling back from ${name}...` });
      }
    }

    yield StreamAggregator.formatSSE(msgId, 'error', 'All AI providers failed. Please try again later.');
  }

  /**
   * Executes a sequence of modular Pipeline stages.
   * Each stage processes and updates the shared execution context.
   * @param {Pipeline} pipeline - Pipeline instance
   * @param {object} initialContext - Initial input data (e.g., { query, userId }).
   */
  async *executePipeline(pipeline, initialContext = {}) {
    yield* pipeline.execute(initialContext, this);
  }
}

// Singleton
export default new AIOrchestrator();
