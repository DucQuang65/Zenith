import { BaseStage } from '../../pipeline/BaseStage.js';
import { StreamAggregator } from '../../orchestrator/protocols/streamAggregator.js';

/**
 * SynthesizeStage — Generates the final streamed report from citations.
 *
 * Input context:  { query, citations: [{ fact, source_url, source_title }] }
 * Output context: { finalReport: string }
 */
export class SynthesizeStage extends BaseStage {
  /**
   * @param {string} [task] — Override the default pipeline task mapping
   */
  constructor(task = 'QA_PIPELINE.SYNTHESIZE_STAGE') {
    super();
    this.task = task;
  }

  async *execute(context, orchestrator) {
    const stageId = `synthesize-${Date.now()}`;
    yield StreamAggregator.formatSSE(stageId, 'status', { message: 'Generating final answer...' });

    const citations = context.citations || [];
    const citationText = citations
      .map((c, i) => {
        let host = 'source';
        try {
          host = new URL(c.source_url).hostname.replace('www.', '');
        } catch (_) {
          host = 'source';
        }
        return `[${i + 1}] ${c.fact} — [${host}](${c.source_url})`;
      })
      .join('\n');

    const noResults = !citationText.trim();
    const messages = [
      {
        role: 'system',
        content: `You are a helpful, factual AI assistant. Write a comprehensive, well-structured answer using ONLY the provided facts and citations. Use Markdown. Cite sources inline. Use the same language as the user's question.`,
      },
      {
        role: 'user',
        content: noResults
          ? `Question: "${context.query}"\n\nI couldn't find reliable information. Indicate this clearly.`
          : `Question: "${context.query}"\n\nVerified facts:\n${citationText}`,
      },
    ];

    let fullReport = '';
    try {
      for await (const chunk of orchestrator.stream(this.task, messages, {
        max_tokens: 4096,
        byok: context.byok,
      })) {
        yield chunk;
        try {
          const parsed = JSON.parse(chunk.replace(/^data: /, ''));
          if (parsed.type === 'content') fullReport += parsed.content;
        } catch (_) { /* ignore parse errors on non-content chunks */ }
      }
      context.finalReport = fullReport;
    } catch (err) {
      yield StreamAggregator.formatSSE(stageId, 'error', `Failed to generate answer: ${err.message}`);
    }
  }
}
