import BaseStage from '../../core/BaseStage.js';
import StreamAggregator from '../../../services/orchestrator/protocols/streamAggregator.js';
import logger from '../../../config/logger.js';

function buildSynthesizePrompt(query, citations, searchResults) {
  const citationText = citations
    .map((c, i) => `[${i + 1}] ${c.fact} — [${new URL(c.source_url).hostname.replace('www.', '')}](${c.source_url})`)
    .join('\n');

  const noResults = !citationText.trim();

  return [
    {
      role: 'system',
      content: `You are a helpful, factual AI assistant.
      
Your task is to write a comprehensive, well-structured answer to the user's question.

Rules:
1. Use ONLY the provided facts and citations below. Do NOT add outside knowledge.
2. Use Markdown format with clear headings and bullet points when appropriate.
3. Include inline citations using the format: [website-name](url)
4. Each unique URL must be cited ONLY ONCE — place it after the first use of that information.
5. Always use the same language as the user's question.
6. If facts are insufficient, be honest and say so.`,
    },
    {
      role: 'user',
      content: noResults
        ? `Question: "${query}"\n\nI couldn't find reliable information from web sources. Please indicate this clearly.`
        : `Question: "${query}"\n\nVerified facts with citations:\n${citationText}`,
    },
  ];
}

/**
 * SynthesizeStage - Stage 4 in the Q&A Pipeline
 *
 * Uses Gemini 1.5 Flash to synthesize the final report from citations.
 * Gemini is chosen for its massive Context Window and low cost.
 * The result is STREAMED directly to the client.
 *
 * Input context:  { query, citations: [{ fact, source_url, source_title }] }
 * Output context: { finalReport: string }
 */
class SynthesizeStage extends BaseStage {
  async *execute(context, orchestrator) {
    const stageId = `synthesize-${Date.now()}`;

    logger.info(`[SynthesizeStage] Synthesizing report from ${context.citations?.length || 0} citations`);
    yield StreamAggregator.formatSSE(stageId, 'status', {
      message: 'Generating final answer...',
    });

    const messages = buildSynthesizePrompt(
      context.query,
      context.citations || [],
      context.searchResults || []
    );

    // Stream to client immediately
    // (Configured in ai-mapping.js, defaults to Gemini 1.5 Flash)
    let fullReport = '';
    try {
      for await (const chunk of orchestrator.stream('QA_PIPELINE.SYNTHESIZE_STAGE', messages, {
        max_tokens: 4096,
        byok: context.byok,
      })) {
        yield chunk; // Return to client
        // Collect to store in context
        try {
          const parsed = JSON.parse(chunk.replace(/^data: /, ''));
          if (parsed.type === 'content') fullReport += parsed.content;
        } catch (_) { /* ignore parse errors on non-content chunks */ }
      }

      context.finalReport = fullReport;
      logger.info(`[SynthesizeStage] Report generated (${fullReport.length} chars)`);
    } catch (err) {
      logger.error(`[SynthesizeStage] Synthesis failed: ${err.message}`);
      yield StreamAggregator.formatSSE(stageId, 'error', `Failed to generate answer: ${err.message}`);
    }
  }
}

export default SynthesizeStage;
