import { BaseProvider } from './base.provider.js';
import Anthropic from '@anthropic-ai/sdk';
import { StreamAggregator } from '../protocols/streamAggregator.js';

export class AnthropicProvider extends BaseProvider {
  constructor(apiKey, config = {}) {
    super(apiKey, config);
    this.client = new Anthropic({ apiKey: this.apiKey });
    this.defaultModel = 'claude-3-5-sonnet-20241022';
  }

  async generate(messages, options = {}) {
    const { system, messages: msgs } = this._extractSystem(messages);
    const response = await this.client.messages.create({
      model: options.model || this.defaultModel,
      max_tokens: options.max_tokens || 1024,
      system,
      messages: msgs,
      temperature: options.temperature ?? 0.7,
    });
    return { content: response.content[0]?.text || '', usage: response.usage };
  }

  async *stream(messages, options = {}) {
    const { system, messages: msgs } = this._extractSystem(messages);
    const msgId = `claude-${Date.now()}`;

    const streamResponse = await this.client.messages.create({
      model: options.model || this.defaultModel,
      max_tokens: options.max_tokens || 1024,
      system,
      messages: msgs,
      temperature: options.temperature ?? 0.7,
      stream: true,
    });

    let currentBlockType = null;

    for await (const event of streamResponse) {
      if (event.type === 'content_block_start') {
        currentBlockType = event.content_block.type;
      } else if (event.type === 'content_block_delta') {
        if (currentBlockType === 'text' && event.delta.type === 'text_delta') {
          yield StreamAggregator.formatSSE(msgId, 'content', event.delta.text);
        } else if (currentBlockType === 'thinking' && event.delta.type === 'thinking_delta') {
          yield StreamAggregator.formatSSE(msgId, 'thinking', event.delta.thinking);
        }
      } else if (event.type === 'message_delta' && event.usage) {
        yield StreamAggregator.formatSSE(msgId, 'token_usage', event.usage);
      } else if (event.type === 'message_stop') {
        yield StreamAggregator.formatSSE(msgId, 'done', '[DONE]');
      } else if (event.type === 'error') {
        yield StreamAggregator.formatSSE(msgId, 'error', event.error);
      }
    }
  }

  _extractSystem(messages) {
    let system = '';
    const filtered = [];
    for (const msg of messages) {
      if (msg.role === 'system') system = msg.content;
      else filtered.push(msg);
    }
    return { system, messages: filtered };
  }
}
