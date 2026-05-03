import BaseProvider from './base.provider.js';
import { GoogleGenAI } from '@google/genai';
import StreamAggregator from '../protocols/streamAggregator.js';

class GeminiProvider extends BaseProvider {
  constructor(apiKey, config = {}) {
    super(apiKey, config);
    // Note: @google/genai requires apiKey directly or defaults to process.env.GEMINI_API_KEY
    this.client = new GoogleGenAI({ apiKey: this.apiKey || process.env.GEMINI_API_KEY });
    this.defaultModel = 'gemini-1.5-flash';
  }

  async generate(messages, options = {}) {
    // Convert messages format OpenAI/Anthropic -> Gemini format
    const contents = this._formatMessages(messages);
    const systemInstruction = this._extractSystem(messages);
    
    const response = await this.client.models.generateContent({
      model: options.model || this.defaultModel,
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: options.temperature || 0.7,
        maxOutputTokens: options.max_tokens || 8192,
      }
    });

    return {
      content: response.text || '',
      usage: {
        prompt_tokens: response.usageMetadata?.promptTokenCount,
        completion_tokens: response.usageMetadata?.candidatesTokenCount,
        total_tokens: response.usageMetadata?.totalTokenCount
      }
    };
  }

  async *stream(messages, options = {}) {
    const contents = this._formatMessages(messages);
    const systemInstruction = this._extractSystem(messages);
    const msgId = `gemini-${Date.now()}`;

    const responseStream = await this.client.models.generateContentStream({
      model: options.model || this.defaultModel,
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: options.temperature || 0.7,
        maxOutputTokens: options.max_tokens || 8192,
      }
    });

    try {
      for await (const chunk of responseStream) {
        if (chunk.text) {
          yield StreamAggregator.formatSSE(msgId, 'content', chunk.text);
        }
        
        // Return token usage if available (usually in the last chunk)
        if (chunk.usageMetadata) {
          const usage = {
            prompt_tokens: chunk.usageMetadata.promptTokenCount,
            completion_tokens: chunk.usageMetadata.candidatesTokenCount,
            total_tokens: chunk.usageMetadata.totalTokenCount
          };
          yield StreamAggregator.formatSSE(msgId, 'token_usage', usage);
        }
      }
      yield StreamAggregator.formatSSE(msgId, 'done', '[DONE]');
    } catch (err) {
      yield StreamAggregator.formatSSE(msgId, 'error', err.message);
    }
  }

  _formatMessages(messages) {
    return messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
  }

  _extractSystem(messages) {
    const sysMsg = messages.find(m => m.role === 'system');
    return sysMsg ? sysMsg.content : undefined;
  }
}

export default GeminiProvider;
