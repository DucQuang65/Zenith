/**
 * Example 01: Minimal Express Integration
 *
 * The 30-line pitch: Zenith running inside an existing Express app.
 * No MySQL. No Redis. No Docker. Just npm install and go.
 *
 * Install:
 *   npm install @zenith/core express dotenv
 *
 * Run:
 *   GEMINI_API_KEY=xxx BRAVE_API_KEY=xxx node index.js
 *
 * Test:
 *   curl -X POST http://localhost:3000/ai/research \
 *     -H "Content-Type: application/json" \
 *     -d '{"query": "What are solid-state batteries?"}'
 */
import 'dotenv/config';
import express from 'express';
import {
  AIOrchestrator,
  Pipeline,
  InMemoryAdapter,
  SearchStage,
  FilterStage,
  SynthesizeStage,
} from '@ducquang/zenith-core';

const app = express();
app.use(express.json());

// Zero-config: uses in-memory quota (500 units per user, resets on restart)
const orchestrator = new AIOrchestrator({
  providers: {
    gemini:     process.env.GEMINI_API_KEY,
    anthropic:  process.env.ANTHROPIC_API_KEY,
    openrouter: process.env.OPENROUTER_API_KEY,
  },
  adapter: new InMemoryAdapter(500),
});

app.post('/ai/research', async (req, res) => {
  const { query, byok } = req.body;
  if (!query?.trim()) return res.status(400).json({ error: 'query is required.' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const pipeline = new Pipeline('Research')
    .use(new SearchStage(5))
    .use(new FilterStage())
    .use(new SynthesizeStage());

  try {
    for await (const chunk of orchestrator.executePipeline(pipeline, { query: query.trim(), byok })) {
      if (res.writable) res.write(chunk);
    }
  } catch (err) {
    if (res.writable) res.write(`data: ${JSON.stringify({ type: 'error', error: err.message })}\n\n`);
  } finally {
    if (res.writable) res.end();
  }
});

app.listen(3000, () => console.log('Zenith running on http://localhost:3000'));
