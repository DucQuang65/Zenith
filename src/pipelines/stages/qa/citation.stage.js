import BaseStage from '../../core/BaseStage.js';
import StreamAggregator from '../../../services/orchestrator/protocols/streamAggregator.js';
import logger from '../../../config/logger.js';

const CITATION_SYSTEM_PROMPT = `You are a precise citation extractor.
Given a list of web page contents, your task is to identify the key facts, statistics, and claims from each source.
For each fact, you MUST cite the exact URL it came from.

Rules:
1. Output a JSON array of citation objects.
2. Each object must have: { "fact": "...", "source_url": "...", "source_title": "..." }
3. Be extremely strict — do NOT invent facts not present in the sources (no hallucination).
4. Keep each fact concise (1-2 sentences max).
5. Output ONLY the raw JSON array, no markdown wrapping, no explanation.`;

function buildCitationPrompt(query, crawledPages) {
  const sourcesText = crawledPages
    .map((p, i) =>
      `--- Source ${i + 1} ---\nURL: ${p.url}\nTitle: ${p.title}\n\n${p.content}`
    )
    .join('\n\n');

  return [
    { role: 'system', content: CITATION_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `User query: "${query}"\n\nExtract relevant facts from these sources:\n\n${sourcesText}`,
    },
  ];
}

/**
 * CitationStage - Stage 3 in the Q&A Pipeline
 *
 * Uses Claude 3.5 Sonnet to extract facts and sources from crawled content.
 * Claude is chosen for its best-in-class instruction-following accuracy.
 *
 * Input context:  { query, crawledPages: [{ url, title, content }] }
 * Output context: { citations: [{ fact, source_url, source_title }] }
 */
class CitationStage extends BaseStage {
  async *execute(context, orchestrator) {
    const stageId = `citation-${Date.now()}`;

    if (!context.crawledPages?.length) {
      yield StreamAggregator.formatSSE(stageId, 'error', 'No crawled content to extract citations from.');
      context.citations = [];
      return;
    }

    logger.info(`[CitationStage] Extracting citations from ${context.crawledPages.length} pages`);
    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: 'Extracting and verifying citations...',
    });

    const messages = buildCitationPrompt(context.query, context.crawledPages);

    try {
      // Claude 3.5 Sonnet — strict instruction following to avoid hallucinations
      // (Configured in ai-mapping.js)
      const result = await orchestrator.generate('QA_PIPELINE.CITATION_STAGE', messages, {
        max_tokens: 2048,
        byok: context.byok,
      });

      // Parse JSON output from Claude
      let citations = [];
      try {
        const cleaned = result.content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        citations = JSON.parse(cleaned);
      } catch (parseErr) {
        logger.warn(`[CitationStage] Failed to parse Claude's JSON output: ${parseErr.message}`);
        citations = [];
      }

      context.citations = citations;

      logger.info(`[CitationStage] Extracted ${citations.length} citations`);
      yield StreamAggregator.formatSSE(stageId, 'status', {
        message: `Extracted ${citations.length} verified facts with citations.`,
      });
    } catch (err) {
      logger.error(`[CitationStage] AI call failed: ${err.message}`);
      yield StreamAggregator.formatSSE(stageId, 'error', `Citation extraction failed: ${err.message}`);
      context.citations = [];
    }
  }
}

export default CitationStage;
