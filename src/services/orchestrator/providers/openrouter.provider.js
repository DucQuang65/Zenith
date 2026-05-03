import BaseProvider from './base.provider.js';
import axios from 'axios';
import StreamAggregator from '../protocols/streamAggregator.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

class OpenRouterProvider extends BaseProvider {
  constructor(apiKey, config = {}) {
    super(apiKey, config);
    this.defaultModel = 'google/gemini-2.0-flash-exp:free';
  }

  async generate(messages, options = {}) {
    const response = await axios.post(
      OPENROUTER_URL,
      {
        model: options.model || this.defaultModel,
        messages,
        max_tokens: options.max_tokens || 1024,
        stream: false,
      },
      {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 60000,
      }
    );
    const choice = response.data.choices?.[0];
    return {
      content: choice?.message?.content || '',
      usage: response.data.usage,
    };
  }

  async *stream(messages, options = {}) {
    const msgId = `or-${Date.now()}`;
    let streamResponse;

    try {
      streamResponse = await axios.post(
        OPENROUTER_URL,
        {
          model: options.model || this.defaultModel,
          messages,
          max_tokens: options.max_tokens || 1024,
          stream: true,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
          timeout: 120000,
        }
      );
    } catch (err) {
      yield StreamAggregator.formatSSE(msgId, 'error', err.message);
      return;
    }

    let buffer = '';
    for await (const chunk of streamResponse.data) {
      buffer += chunk.toString('utf-8');
      const lines = buffer.split('\n\n');
      buffer = lines.pop(); // Keep partial chunk

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.substring(5).trim();
        if (jsonStr === '[DONE]') {
          yield StreamAggregator.formatSSE(msgId, 'done', '[DONE]');
          continue;
        }
        try {
          const parsed = JSON.parse(jsonStr);
          const delta = parsed.choices?.[0]?.delta;
          if (delta?.content) {
            yield StreamAggregator.formatSSE(msgId, 'content', delta.content);
          }
          if (parsed.usage) {
            yield StreamAggregator.formatSSE(msgId, 'token_usage', parsed.usage);
          }
        } catch (_) {
          // Skip non-parseable chunks
        }
      }
    }
  }
}

export default OpenRouterProvider;
