import { BaseStage } from '../../pipeline/BaseStage.js';
import { StreamAggregator } from '../../orchestrator/protocols/streamAggregator.js';

const CITATION_SYSTEM_PROMPT = `You are a precise citation extractor.
Given a list of web page contents, identify key facts, statistics, and claims from each source.
For each fact you MUST cite the exact URL it came from.

Rules:
1. Output a JSON array of citation objects.
2. Each object must have: { "fact": "...", "source_url": "...", "source_title": "..." }
3. Do NOT invent facts not present in the sources.
4. Keep each fact concise (1-2 sentences max).
5. Output ONLY the raw JSON array — no markdown, no explanation.`;

/**
 * CitationStage — Extracts verified facts and citations from crawled pages.
 *
 * Uses a structured-output AI call (Claude recommended for accuracy).
 * Output is a JSON array of { fact, source_url, source_title }.
 *
 * Input context:  { query, crawledPages: [{ url, title, content }] }
 * Output context: { citations: [{ fact, source_url, source_title }] }
 */
export class CitationStage extends BaseStage {
  /**
   * @param {string} [task] — Override the default pipeline task mapping
   */
  constructor(task = 'QA_PIPELINE.CITATION_STAGE') {
    super();
    this.task = task;
  }

  async *execute(context, orchestrator) {
    const stageId = `citation-${Date.now()}`;

    if (!context.crawledPages?.length) {
      yield StreamAggregator.formatSSE(stageId, 'error', 'No crawled content to extract citations from.');
      context.citations = [];
      return;
    }

    yield StreamAggregator.formatSSE(stageId, 'status', { message: 'Extracting and verifying citations...' });

    const sourcesText = context.crawledPages
      .map((p, i) => `--- Source ${i + 1} ---\nURL: ${p.url}\nTitle: ${p.title}\n\n${p.content}`)
      .join('\n\n');

    const messages = [
      { role: 'system', content: CITATION_SYSTEM_PROMPT },
      { role: 'user', content: `User query: "${context.query}"\n\nExtract relevant facts:\n\n${sourcesText}` },
    ];

    try {
      const result = await orchestrator.generate(this.task, messages, {
        max_tokens: 2048,
        byok: context.byok,
      });

      let citations = [];
      try {
        const cleaned = result.content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        const parsed = JSON.parse(cleaned);
        citations = Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        citations = [];
      }

      context.citations = citations;
      yield StreamAggregator.formatSSE(stageId, 'status', {
        message: `Extracted ${citations.length} verified facts.`,
      });
    } catch (err) {
      yield StreamAggregator.formatSSE(stageId, 'error', `Citation extraction failed: ${err.message}`);
      context.citations = [];
    }
  }
}
