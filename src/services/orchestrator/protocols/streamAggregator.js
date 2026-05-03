/**
 * Zenith-Stream-Protocol
 * Defines the standard JSON Streaming format for all AI providers.
 */
class StreamAggregator {
  /**
   * Creates a standardized SSE payload. Typically utilized within data controllers.
   * @param {string} id - Unique message identifier
   * @param {string} type - 'content' | 'thinking' | 'error' | 'done' | 'token_usage'
   * @param {any} data - Actual data payload 
   * @returns {string} - Standardized SSE formatted string
   */
  static formatSSE(id, type, data) {
    const payload = {
      id: id || `msg-${Date.now()}`,
      type,
    };
    
    // Populate payload based on data type
    if (type === 'status') {
      payload.status = data;
    } else if (type === 'thinking') {
      payload.thinking = data;
    } else if (type === 'content') {
      payload.content = data;
    } else if (type === 'token_usage') {
      payload.usage = data;
    } else if (type === 'error') {
      payload.error = data;
    } else if (type === 'source') {
      payload.source = data;
    }

    return `data: ${JSON.stringify(payload)}\n\n`;
  }
}

export default StreamAggregator;
