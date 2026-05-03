import BaseProvider from './base.provider.js';
import Anthropic from '@anthropic-ai/sdk';
import StreamAggregator from '../protocols/streamAggregator.js';

class AnthropicProvider extends BaseProvider {
  constructor(apiKey, config = {}) {
    super(apiKey, config);
    this.client = new Anthropic({ apiKey: this.apiKey });
    this.defaultModel = 'claude-3-5-sonnet-20241022';
  }

  async generate(messages, options = {}) {
    const transformedSys = this._extractSystem(messages);
    
    const response = await this.client.messages.create({
      model: options.model || this.defaultModel,
      max_tokens: options.max_tokens || 1024,
      system: transformedSys.system,
      messages: transformedSys.messages,
      temperature: options.temperature || 0.7,
    });
    
    return {
      content: response.content[0]?.text || '',
      usage: response.usage
    };
  }

  async *stream(messages, options = {}) {
    const transformedSys = this._extractSystem(messages);
    const msgId = `claude-${Date.now()}`;

    const stream = await this.client.messages.create({
      model: options.model || this.defaultModel,
      max_tokens: options.max_tokens || 1024,
      system: transformedSys.system,
      messages: transformedSys.messages,
      temperature: options.temperature || 0.7,
      stream: true,
    });

    let currentBlockType = null;
    let blockStarted = false;

    for await (const event of stream) {
      if (event.type === 'content_block_start') {
        currentBlockType = event.content_block.type;
        blockStarted = false;
      } else if (event.type === 'content_block_delta') {
        if (currentBlockType === 'text' && event.delta.type === 'text_delta') {
          yield StreamAggregator.formatSSE(msgId, 'content', event.delta.text);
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
    const newMessages = [];
    for (const msg of messages) {
      if (msg.role === 'system') system = msg.content;
      else newMessages.push(msg);
    }
    return { system, messages: newMessages };
  }
}

export default AnthropicProvider;
