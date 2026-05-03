class BaseProvider {
  constructor(apiKey, config = {}) {
    this.apiKey = apiKey;
    this.config = config;
  }

  /**
   * Generic Generate method (Non-streaming)
   * Must be overridden by subclasses.
   */
  async generate(messages, options = {}) {
    throw new Error('generate() method not implemented in provider');
  }

  /**
   * Generic Stream method
   * Must be overridden by subclasses. Returns an AsyncGenerator or equivalent EventEmitter
   * and emits events following the StreamAggregator standard.
   */
  async *stream(messages, options = {}) {
    throw new Error('stream() method not implemented in provider');
  }
}

export default BaseProvider;
