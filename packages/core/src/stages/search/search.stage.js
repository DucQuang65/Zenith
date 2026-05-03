import { BaseStage } from '../../pipeline/BaseStage.js';
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { StreamAggregator } from '../../orchestrator/protocols/streamAggregator.js';

// Rate-limit to avoid Brave Search bans: 1 req / 1.1s
const limiter = new Bottleneck({ minTime: 1100, maxConcurrent: 1 });

const throttledSearch = limiter.wrap(async (query, count, apiKey) => {
  const response = await axios.get('https://api.search.brave.com/res/v1/web/search', {
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip',
      'x-subscription-token': apiKey,
    },
    params: { q: query, count },
    timeout: 10000,
  });
  return response.data?.web?.results || [];
});

/**
 * SearchStage — Queries the Brave Search API to retrieve a list of URLs.
 *
 * Requires: `BRAVE_API_KEY` environment variable (or pass via constructor).
 *
 * Input context:  { query, searchCount? }
 * Output context: { urls: string[], searchResults: object[] }
 *
 * @example
 * const pipeline = new Pipeline('Research').use(new SearchStage(7));
 */
export class SearchStage extends BaseStage {
  /**
   * @param {number} count — Max number of results to retrieve (default: 5)
   * @param {string} [apiKey] — Override BRAVE_API_KEY env var
   */
  constructor(count = 5, apiKey = null) {
    super();
    this.count = count;
    this.apiKey = apiKey;
  }

  async *execute(context, _orchestrator) {
    const stageId = `search-${Date.now()}`;
    const key = this.apiKey || process.env.BRAVE_API_KEY;

    if (!key) {
      yield StreamAggregator.formatSSE(stageId, 'error', 'BRAVE_API_KEY is not configured.');
      context.urls = [];
      return;
    }

    yield StreamAggregator.formatSSE(stageId, 'status', { message: `Searching: "${context.query}"` });

    try {
      const results = await throttledSearch(context.query, this.count, key);
      context.searchResults = results;
      context.urls = results.map((r) => r.url);

      for (const r of results) {
        yield StreamAggregator.formatSSE(stageId, 'source', {
          url: r.url,
          title: r.title,
          description: r.description,
        });
      }
    } catch (err) {
      yield StreamAggregator.formatSSE(stageId, 'error', `Web search failed: ${err.message}`);
      context.urls = [];
    }
  }
}
