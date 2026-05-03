/**
 * Example 03: BYoK (Bring Your Own Key) Flow
 *
 * Demonstrates how end-users can bypass system quotas
 * by providing their own API key in the request.
 *
 * Client sends:
 *   Header: x-zenith-key: sk-ant-api03-...
 *   Header: x-zenith-provider: anthropic
 *
 * Or in the request body:
 *   { byok: { provider: 'gemini', apiKey: 'AIza...' } }
 */
import 'dotenv/config';
import express from 'express';
import { AIOrchestrator, Pipeline, InMemoryAdapter, ChatStage } from '@ducquang/zenith-core';

const app = express();
app.use(express.json());

const orchestrator = new AIOrchestrator({
  providers: { gemini: process.env.GEMINI_API_KEY },
  adapter: new InMemoryAdapter(100), // Low system quota — forces BYoK for heavy usage
});

app.post('/ai/chat', async (req, res) => {
  const { query } = req.body;

  // --- BYoK extraction from headers or body ---
  const byok = req.body.byok || (
    req.headers['x-zenith-key'] && req.headers['x-zenith-provider']
      ? { apiKey: req.headers['x-zenith-key'], provider: req.headers['x-zenith-provider'] }
      : null
  );

  res.setHeader('Content-Type', 'text/event-stream');
  res.flushHeaders();

  const pipeline = new Pipeline('Chat').use(new ChatStage());

  for await (const chunk of orchestrator.executePipeline(pipeline, { query, byok })) {
    if (res.writable) res.write(chunk);
  }

  if (res.writable) res.end();
});

app.listen(3000, () => console.log('BYoK demo on http://localhost:3000'));
