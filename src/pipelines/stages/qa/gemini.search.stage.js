import BaseStage from '../../core/BaseStage.js';
import { GoogleGenAI } from '@google/genai';
import axios from 'axios';
import { load } from 'cheerio';
import Bottleneck from 'bottleneck';
import StreamAggregator from '../../../services/orchestrator/protocols/streamAggregator.js';
import logger from '../../../config/logger.js';

// Throttle metadata scraping — avoid hammering target sites
const metaLimiter = new Bottleneck({ maxConcurrent: 5, minTime: 100 });

/**
 * Fetches real page title and og:image thumbnail via Cheerio.
 * Falls back gracefully on any network/parse error.
 * @param {string} url
 * @returns {Promise<{ title: string, image: string|null }>}
 */
const fetchPageMeta = metaLimiter.wrap(async (url) => {
  try {
    const response = await axios.get(url, {
      timeout: 5000,
      maxRedirects: 5,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });

    if (response.status !== 200 || !response.data) return { title: null, image: null };

    const $ = load(response.data);
    const title = $('title').text().trim() || null;

    // Try OG image first, then twitter, then first img
    const imageSelectors = [
      'meta[property="og:image"]',
      'meta[name="twitter:image"]',
    ];
    let image = null;
    for (const sel of imageSelectors) {
      const content = $(sel).attr('content');
      if (content) { image = content; break; }
    }

    return { title, image };
  } catch {
    return { title: null, image: null };
  }
});

/**
 * GeminiSearchStage — Stage 1 (Alternative) in the Q&A Pipeline
 *
 * Replaces Brave Search with Google Search Grounding via the Gemini API.
 * Zero additional API cost — uses the same GEMINI_API_KEY as the LLM stages.
 *
 * Pipeline context changes:
 *   Input:  { query }
 *   Output: { urls, searchResults, citations, groundingSummary }
 *
 * Activate by setting SEARCH_ENGINE=gemini in your .env, or directly
 * instantiating this stage in place of SearchStage.
 */
class GeminiSearchStage extends BaseStage {
  /**
   * @param {number} count - Max number of result URLs to forward to FilterStage (default 8)
   */
  constructor(count = 8) {
    super();
    this.count = count;
  }

  async *execute(context, _orchestrator) {
    const stageId = `gemini-search-${Date.now()}`;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      yield StreamAggregator.formatSSE(stageId, 'error', 'GEMINI_API_KEY is not configured.');
      return;
    }

    logger.info(`[GeminiSearchStage] Searching for: "${context.query}"`);
    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: `Searching for: "${context.query}"`,
    });

    try {
      const ai = new GoogleGenAI({ apiKey });

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: context.query,
        config: {
          tools: [{ googleSearch: {} }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1024,
          },
        },
      });

      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      const webSearchQueries = groundingMetadata?.webSearchQueries || [];
      const chunks = (groundingMetadata?.groundingChunks || [])
        .filter((c) => c.web?.uri && c.web?.title)
        .slice(0, this.count);

      if (chunks.length === 0) {
        yield StreamAggregator.formatSSE(stageId, 'error', 'Gemini Search returned no grounding sources.');
        context.urls = [];
        context.searchResults = [];
        context.citations = [];
        return;
      }

      logger.info(`[GeminiSearchStage] Found ${chunks.length} grounded sources`);

      // Fetch real page metadata (title + og:image) in parallel
      const metaResults = await Promise.all(
        chunks.map((c) => fetchPageMeta(c.web.uri))
      );

      const citations = chunks.map((chunk, i) => {
        const domain = (() => {
          try { return new URL(chunk.web.uri).hostname; } catch { return chunk.web.title; }
        })();
        const meta = metaResults[i];
        return {
          id: i + 1,
          source: domain,
          title: meta.title || chunk.web.title,
          url: chunk.web.uri,
          favicon: `https://www.google.com/s2/favicons?domain=${domain}&sz=64`,
          image: meta.image || null,
        };
      });

      context.urls = citations.map((c) => c.url);
      context.searchResults = citations.map((c) => ({
        url: c.url,
        title: c.title,
        description: '',
      }));
      context.citations = citations;
      context.groundingSummary = response.text || '';
      context.webSearchQueries = webSearchQueries;

      // Stream each source to the client
      for (const citation of citations) {
        yield StreamAggregator.formatSSE(stageId, 'source', {
          url: citation.url,
          title: citation.title,
          favicon: citation.favicon,
          image: citation.image,
        });
      }

      logger.info(
        `[GeminiSearchStage] Done — ${citations.length} sources, queries: ${webSearchQueries.join(', ')}`
      );
    } catch (err) {
      logger.error(`[GeminiSearchStage] Error: ${err.message}`);
      yield StreamAggregator.formatSSE(stageId, 'error', `Gemini search failed: ${err.message}`);
    }
  }
}

export default GeminiSearchStage;
