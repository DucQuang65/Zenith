import { BaseStage } from '../../pipeline/BaseStage.js';

/**
 * ChatStage — Simple single-turn or multi-turn chat completion.
 *
 * The most minimal stage: takes messages from context and streams the AI reply.
 * Suitable for chatbots, conversational agents, or any direct Q&A flow.
 *
 * Input context:  { messages?: Array, query?: string, byok? }
 * Output context: { chatReply: string }
 *
 * @example
 * const pipeline = new Pipeline('Chat').use(new ChatStage());
 * // context: { query: 'Hello!' }
 */
export class ChatStage extends BaseStage {
  /**
   * @param {string} [task]    — Pipeline task key (default: 'CHAT_PIPELINE.DEFAULT')
   * @param {object} [options] — Additional AI options: { max_tokens?, temperature?, model? }
   */
  constructor(task = 'CHAT_PIPELINE.DEFAULT', options = {}) {
    super();
    this.task = task;
    this.options = options;
  }

  async *execute(context, orchestrator) {
    // Support both message-array format and simple query string
    const messages = context.messages || [
      { role: 'user', content: context.query || '' },
    ];

    let reply = '';
    for await (const chunk of orchestrator.stream(this.task, messages, {
      ...this.options,
      byok: context.byok,
    })) {
      yield chunk;
      try {
        const parsed = JSON.parse(chunk.replace(/^data: /, ''));
        if (parsed.type === 'content') reply += parsed.content;
      } catch (_) { /* ignore */ }
    }

    context.chatReply = reply;
  }
}
