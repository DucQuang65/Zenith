/**
 * Zenith-Stream-Protocol v1.0
 *
 * Defines the canonical SSE format emitted by all Zenith pipelines and providers.
 * Every chunk is a JSON-encoded `data:` line following the SSE standard.
 *
 * Format: `data: <JSON>\n\n`
 */
export class StreamAggregator {
  /**
   * Format a standardized Zenith SSE event.
   *
   * @param {string} id    — Unique message/stage identifier
   * @param {string} type  — Event type (see table below)
   * @param {*}      data  — Event payload
   * @returns {string}     — SSE-formatted string ready to write to response
   *
   * Event Types:
   *   'status'      → { id, type, status: object }   Pipeline/stage progress updates
   *   'content'     → { id, type, content: string }  Streamed text token from AI model
   *   'thinking'    → { id, type, thinking: string } Extended thinking (Claude)
   *   'source'      → { id, type, source: object }   A discovered/crawled web source
   *   'token_usage' → { id, type, usage: object }    Token consumption telemetry
   *   'error'       → { id, type, error: string }    Non-fatal error
   *   'done'        → { id, type }                   Stream completed
   */
  static formatSSE(id, type, data) {
    const payload = { id: id || `msg-${Date.now()}`, type };

    switch (type) {
      case 'status':      payload.status    = data; break;
      case 'thinking':    payload.thinking  = data; break;
      case 'content':     payload.content   = data; break;
      case 'token_usage': payload.usage     = data; break;
      case 'error':       payload.error     = data; break;
      case 'source':      payload.source    = data; break;
      // 'done' carries no additional payload
    }

    return `data: ${JSON.stringify(payload)}\n\n`;
  }
}
