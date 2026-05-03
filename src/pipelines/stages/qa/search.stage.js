import BaseStage from '../../core/BaseStage.js';
import axios from 'axios';
import Bottleneck from 'bottleneck';
import StreamAggregator from '../../../services/orchestrator/protocols/streamAggregator.js';
import logger from '../../../config/logger.js';

// 1 request every 1.1 seconds to avoid Brave bans (equivalent to throttle in OpenHay)
const limiter = new Bottleneck({ minTime: 1100, maxConcurrent: 1 });

const throttledSearch = limiter.wrap(async (query, count, apiKey) => {
  const response = await axios.get('https://api.search.brave.com/res/v1/web/search', {
    headers: {
      'Accept': 'application/json',
      'Accept-Encoding': 'gzip',
      'x-subscription-token': apiKey,
    },
    params: { q: query, count },
    timeout: 10000,
  });
  return response.data?.web?.results || [];
});

/**
 * SearchStage - Stage 1 in the Q&A Pipeline
 *
 * Calls the Brave Search API to retrieve a list of URLs and summary descriptions.
 *
 * Input context:  { query, searchCount? }
 * Output context: { urls: string[], searchResults: object[] }
 */
class SearchStage extends BaseStage {
  constructor(count = 5) {
    super();
    this.count = count;
  }

  async *execute(context, _orchestrator) {
    const stageId = `search-${Date.now()}`;
    const apiKey = process.env.BRAVE_API_KEY;

    if (!apiKey) {
      yield StreamAggregator.formatSSE(stageId, 'error', 'BRAVE_API_KEY is not configured.');
      return;
    }

    logger.info(`[SearchStage] Searching for: "${context.query}"`);
    yield StreamAggregator.formatSSE(stageId, 'status', { message: `Searching for: "${context.query}"` });

    try {
      const rawResults = await throttledSearch(context.query, this.count, apiKey);

      context.searchResults = rawResults;
      context.urls = rawResults.map(r => r.url);

      logger.info(`[SearchStage] Found ${context.urls.length} results`);

      // Stream each source to the client so the UI can show "reading N sources"
      for (const result of rawResults) {
        yield StreamAggregator.formatSSE(stageId, 'source', {
          url: result.url,
          title: result.title,
          description: result.description,
        });
      }
    } catch (err) {
      logger.error(`[SearchStage] Brave API error: ${err.message}`);
      yield StreamAggregator.formatSSE(stageId, 'error', `Web search failed: ${err.message}`);
    }
  }
}

export default SearchStage;
