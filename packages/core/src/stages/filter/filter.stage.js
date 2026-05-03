import { BaseStage } from '../../pipeline/BaseStage.js';
import axios from 'axios';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import Bottleneck from 'bottleneck';
import { StreamAggregator } from '../../orchestrator/protocols/streamAggregator.js';

// ─── Constants ────────────────────────────────────────────────────────────────
const CRAWL_TIMEOUT = 8000;
const PUPPETEER_TIMEOUT = 15000;
const MAX_CONTENT_LENGTH = 15000;
const PUPPETEER_MIN_CONTENT = 200;

// Max 2 concurrent Puppeteer tabs to protect system resources
const puppeteerLimiter = new Bottleneck({ maxConcurrent: 2, minTime: 500 });

// ─── SSRF Protection ──────────────────────────────────────────────────────────
const PRIVATE_IP_RE =
  /^(localhost|127\.|0\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|::1|fc00:|fe80:)/i;

function assertSafeUrl(url) {
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error(`Invalid URL: ${url}`); }
  if (!['http:', 'https:'].includes(parsed.protocol))
    throw new Error(`Blocked scheme "${parsed.protocol}" — only http/https allowed (SSRF-ZN-01)`);
  if (PRIVATE_IP_RE.test(parsed.hostname))
    throw new Error(`Blocked private/loopback host "${parsed.hostname}" (SSRF-ZN-02)`);
}

// ─── Tier-1: Axios + jsdom + Readability (fast, lightweight) ─────────────────
async function crawlTier1(url) {
  assertSafeUrl(url);
  try {
    const response = await axios.get(url, {
      timeout: CRAWL_TIMEOUT,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      maxContentLength: 5 * 1024 * 1024,
    });
    const dom = new JSDOM(response.data, { url });
    const article = new Readability(dom.window.document).parse();
    if (!article?.textContent?.trim()) return null;
    return { url, title: article.title || '', content: article.textContent.slice(0, MAX_CONTENT_LENGTH), tier: 1 };
  } catch (err) {
    return null;
  }
}

// ─── Tier-2: Puppeteer headless Chrome (SPA / JS-rendered pages) ─────────────
// Puppeteer is OPTIONAL — if not installed, Tier-2 is silently skipped.
async function loadPuppeteer() {
  if (globalThis.__ZENITH_PUPPETEER__) return globalThis.__ZENITH_PUPPETEER__;
  return (await import('puppeteer')).default;
}

const crawlTier2 = puppeteerLimiter.wrap(async (url) => {
  assertSafeUrl(url);

  let puppeteer;
  try {
    // Dynamic import — does NOT require puppeteer to be installed
    puppeteer = await loadPuppeteer();
  } catch {
    // puppeteer not installed — graceful degradation
    return null;
  }

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36');
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      ['image', 'font', 'media', 'stylesheet'].includes(req.resourceType()) ? req.abort() : req.continue();
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: PUPPETEER_TIMEOUT });
    const html = await page.content();
    const title = await page.title();
    const dom = new JSDOM(html, { url });
    const article = new Readability(dom.window.document).parse();
    if (!article?.textContent?.trim()) return null;
    return { url, title: title || article.title || '', content: article.textContent.slice(0, MAX_CONTENT_LENGTH), tier: 2 };
  } catch {
    return null;
  } finally {
    if (browser) await browser.close();
  }
});

async function crawlUrl(url) {
  let result;
  try {
    result = await crawlTier1(url);
  } catch (err) {
    if (err.message.includes('SSRF-ZN-')) throw err;
    result = null;
  }
  if (result && result.content.length >= PUPPETEER_MIN_CONTENT) return result;
  return crawlTier2(url);
}

/**
 * FilterStage — Crawls URLs from SearchStage using a two-tier strategy.
 *
 * Tier-1: axios + jsdom (fast, no extra install)
 * Tier-2: Puppeteer (optional — only if `npm install puppeteer` is run)
 * SSRF protection is enforced on both tiers.
 *
 * Input context:  { urls: string[] }
 * Output context: { crawledPages: { url, title, content, tier }[] }
 */
export class FilterStage extends BaseStage {
  async *execute(context, _orchestrator) {
    const stageId = `filter-${Date.now()}`;

    if (!context.urls?.length) {
      yield StreamAggregator.formatSSE(stageId, 'error', 'No URLs to crawl (SearchStage may have failed).');
      context.crawledPages = [];
      return;
    }

    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: `Crawling ${context.urls.length} web pages...`,
    });

    const results = await Promise.allSettled(context.urls.map((url) => crawlUrl(url)));

    const successful = results
      .map((r) => (r.status === 'fulfilled' ? r.value : null))
      .filter(Boolean);

    context.crawledPages = successful;
    if (!context.resourceUnitsUsed) context.resourceUnitsUsed = 5;
    for (const page of successful) context.resourceUnitsUsed += page.tier === 2 ? 7 : 2;

    const tier2Count = successful.filter((p) => p.tier === 2).length;
    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: `Extracted content from ${successful.length} pages (${tier2Count} via deep scrape).`,
      crawledCount: successful.length,
      tier2Count,
    });
  }
}
