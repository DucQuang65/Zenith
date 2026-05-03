/**
 * Dynamic Provider Mapping for the Zenith Framework.
 * 
 * Users (Deployers) have full control over provider mapping per Pipeline stage.
 * This ensures the framework is highly pluggable and provider-agnostic,
 * avoiding direct lock-in to specific providers like Anthropic or Google.
 */

export const PIPELINE_MAPPING = {
  QA_PIPELINE: {
    CITATION_STAGE: { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022' },
    // Example: If the deployer only uses Gemini:
    // CITATION_STAGE: { provider: 'gemini', model: 'gemini-1.5-pro' }
    SYNTHESIZE_STAGE: { provider: 'gemini', model: 'gemini-1.5-flash' }
  },
  CHAT_PIPELINE: {
    DEFAULT: { provider: 'openrouter', model: 'google/gemini-2.0-flash-exp:free' }
  },
  // Fallback mapping for undefined stages
  DEFAULT_FALLBACK: { provider: 'openrouter', model: 'google/gemini-2.0-flash-exp:free' }
};

/**
 * Global fallback chain order for provider connection failures.
 */
export const FALLBACK_CHAIN = ['gemini', 'anthropic', 'openrouter'];
