/**
 * BaseProvider — Interface contract for all AI Provider implementations.
 * All providers must implement generate() and stream().
 */
export class BaseProvider {
  /**
   * @param {string} apiKey
   * @param {object} config — Optional provider-specific config
   */
  constructor(apiKey, config = {}) {
    this.apiKey = apiKey;
    this.config = config;
  }

  /**
   * Generate a non-streaming response.
   * @param {Array<{role: string, content: string}>} messages
   * @param {object} options
   * @returns {Promise<{ content: string, usage: object }>}
   */
  async generate(messages, options = {}) {
    throw new Error(`[${this.constructor.name}] generate() not implemented.`);
  }

  /**
   * Generate a streaming response. Must yield Zenith-Protocol SSE strings.
   * @param {Array<{role: string, content: string}>} messages
   * @param {object} options
   * @yields {string} SSE-formatted chunks
   */
  async *stream(messages, options = {}) {
    throw new Error(`[${this.constructor.name}] stream() not implemented.`);
  }
}
