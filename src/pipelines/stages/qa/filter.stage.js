import BaseStage from '../../core/BaseStage.js';
import axios from 'axios';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import puppeteer from 'puppeteer';
import Bottleneck from 'bottleneck';
import StreamAggregator from '../../../services/orchestrator/protocols/streamAggregator.js';
import logger from '../../../config/logger.js';

// ─── Constants ────────────────────────────────────────────────────────────────
const CRAWL_TIMEOUT = 8000;           // ms — Tier-1 axios timeout
const PUPPETEER_TIMEOUT = 15000;      // ms — Tier-2 navigation timeout
const MAX_CONTENT_LENGTH = 15000;     // chars — cap to avoid overloading LLM context
const PUPPETEER_MIN_CONTENT = 200;    // chars — below this, Tier-1 is considered "empty"

// Max 2 concurrent Puppeteer tabs to protect system RAM/VRAM on RTX 4060 setup
const puppeteerLimiter = new Bottleneck({ maxConcurrent: 2, minTime: 500 });

// ─── SSRF Protection ──────────────────────────────────────────────────────────
// Regex covering private/loopback IPv4 and IPv6 ranges
const PRIVATE_IP_RE =
  /^(localhost|127\.|0\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|::1|fc00:|fe80:)/i;

/**
 * Validates a URL against SSRF attack vectors.
 * Throws if the URL is unsafe.
 * @param {string} url
 */
function assertSafeUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }

  // Allow only http and https
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Blocked scheme "${parsed.protocol}" — only http/https allowed (SSRF-ZN-01)`);
  }

  // Block private/loopback hosts
  const host = parsed.hostname;
  if (PRIVATE_IP_RE.test(host)) {
    throw new Error(`Blocked private/loopback host "${host}" (SSRF-ZN-02)`);
  }
}

// ─── Tier-1: Axios + jsdom + Readability (fast, lightweight) ─────────────────
async function crawlTier1(url) {
  assertSafeUrl(url); // throws on SSRF

  try {
    const response = await axios.get(url, {
      timeout: CRAWL_TIMEOUT,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi,en;q=0.9',
      },
      maxContentLength: 5 * 1024 * 1024, // 5MB
    });

    const dom = new JSDOM(response.data, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    if (!article?.textContent?.trim()) return null;

    return {
      url,
      title: article.title || '',
      content: article.textContent.slice(0, MAX_CONTENT_LENGTH),
      tier: 1,
    };
  } catch (err) {
    logger.warn(`[FilterStage:T1] Failed to crawl ${url}: ${err.message}`);
    return null;
  }
}

// ─── Tier-2: Puppeteer headless Chrome (SPA/React/anti-bot) ──────────────────
const crawlTier2 = puppeteerLimiter.wrap(async (url) => {
  assertSafeUrl(url); // throws on SSRF

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',            // required in Docker/CI
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage', // avoid /dev/shm OOM in containers
        '--disable-gpu',           // no GPU needed for crawl
      ],
    });

    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    );

    // Block images, fonts, media — only need text content
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (['image', 'font', 'media', 'stylesheet'].includes(req.resourceType())) {
        req.abort();
      } else {
        req.continue();
      }
    });

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: PUPPETEER_TIMEOUT });

    const html = await page.content();
    const title = await page.title();

    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    if (!article?.textContent?.trim()) return null;

    return {
      url,
      title: title || article.title || '',
      content: article.textContent.slice(0, MAX_CONTENT_LENGTH),
      tier: 2,
    };
  } catch (err) {
    logger.warn(`[FilterStage:T2] Puppeteer failed for ${url}: ${err.message}`);
    return null;
  } finally {
    if (browser) await browser.close();
  }
});

/**
 * Smart two-tier URL crawler.
 * - Tier 1 (Axios + jsdom): Fast, used by default.
 * - Tier 2 (Puppeteer): Triggered only when Tier-1 returns empty/short content.
 * @param {string} url
 * @returns {Promise<{ url, title, content, tier }|null>}
 */
async function crawlUrl(url) {
  // SSRF check first (throws → caught by caller)
  let result;
  try {
    result = await crawlTier1(url);
  } catch (err) {
    // Re-throw SSRF violations — do NOT fall through to Puppeteer
    if (err.message.includes('SSRF-ZN-')) throw err;
    result = null;
  }

  if (result && result.content.length >= PUPPETEER_MIN_CONTENT) {
    return result; // Tier-1 succeeded with enough content
  }

  // Tier-1 returned empty or short — escalate to Puppeteer
  logger.info(`[FilterStage] Escalating to Tier-2 (Puppeteer) for: ${url}`);
  return crawlTier2(url);
}

/**
 * FilterStage — Stage 2 in the Q&A Pipeline
 *
 * Crawls all URLs from SearchStage/GeminiSearchStage in parallel using
 * a two-tier strategy. Includes SSRF protection on both tiers.
 *
 * Input context:  { urls: string[] }
 * Output context: { crawledPages: { url, title, content, tier }[] }
 *                  + context.resourceUnitsUsed += 2 × successfully crawled pages
 */
class FilterStage extends BaseStage {
  async *execute(context, _orchestrator) {
    const stageId = `filter-${Date.now()}`;

    if (!context.urls?.length) {
      yield StreamAggregator.formatSSE(
        stageId,
        'error',
        'No URLs to crawl (SearchStage may have failed).'
      );
      context.crawledPages = [];
      return;
    }

    logger.info(`[FilterStage] Crawling ${context.urls.length} URLs`);
    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: `Crawling ${context.urls.length} web pages...`,
    });

    const results = await Promise.allSettled(context.urls.map((url) => crawlUrl(url)));

    const successful = results
      .map((r) => {
        if (r.status === 'fulfilled') return r.value;
        logger.warn(`[FilterStage] Crawl rejected: ${r.reason?.message}`);
        return null;
      })
      .filter(Boolean);

    context.crawledPages = successful;

    // Dynamic cost: 5 base + 2 per crawled page + 5 bonus per Tier-2 page
    if (!context.resourceUnitsUsed) context.resourceUnitsUsed = 5;
    for (const page of successful) {
      context.resourceUnitsUsed += page.tier === 2 ? 7 : 2;
    }

    const tier2Count = successful.filter((p) => p.tier === 2).length;
    logger.info(
      `[FilterStage] Done — ${successful.length}/${context.urls.length} pages ` +
        `(${tier2Count} via Puppeteer)`
    );

    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: `Extracted content from ${successful.length} pages (${tier2Count} via deep scrape).`,
      crawledCount: successful.length,
      tier2Count,
    });
  }
}

export default FilterStage;
