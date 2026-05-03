# Zenith Stream Protocol Specification v1.0

All SSE events emitted by `@zenith/core` conform to this specification.
Every event is a standard SSE `data:` line containing a JSON payload.

## Wire Format

```
data: {"id":"pipe-1234","type":"content","content":"Hello"}\n\n
```

## Event Types

| `type`       | Additional Field      | Description |
|---|---|---|
| `status`     | `status: object`      | Pipeline or stage progress update |
| `content`    | `content: string`     | Incremental text token from the AI model |
| `thinking`   | `thinking: string`    | Extended reasoning token (Claude extended thinking) |
| `source`     | `source: object`      | A discovered or crawled web source |
| `token_usage`| `usage: object`       | Token consumption telemetry |
| `error`      | `error: string`       | Non-fatal error message |
| `done`       | _(none)_              | Stream has fully completed |

## Event Schemas

### `status`
```json
{
  "id": "pipe-1714000000000",
  "type": "status",
  "status": {
    "pipeline": "ResearchPipeline",
    "message": "Pipeline started",
    "totalStages": 3
  }
}
```

### `content`
```json
{ "id": "gemini-1714000000001", "type": "content", "content": "Solid-state batteries" }
```

### `source`
```json
{
  "id": "search-1714000000002",
  "type": "source",
  "source": {
    "url": "https://example.com/article",
    "title": "Article Title",
    "description": "Short excerpt..."
  }
}
```

### `token_usage`
```json
{
  "id": "gemini-1714000000003",
  "type": "token_usage",
  "usage": { "prompt_tokens": 512, "completion_tokens": 256, "total_tokens": 768 }
}
```

### `error`
```json
{ "id": "orch-1714000000004", "type": "error", "error": "BRAVE_API_KEY is not configured." }
```

### `done`
```json
{ "id": "gemini-1714000000005", "type": "done" }
```

## Frontend Integration Example

```javascript
const response = await fetch('/ai/research', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: 'What is RAG?' }),
});

const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  const text = decoder.decode(value);
  for (const line of text.split('\n\n')) {
    if (!line.startsWith('data:')) continue;
    try {
      const event = JSON.parse(line.slice(5));
      if (event.type === 'content') appendToUI(event.content);
      if (event.type === 'source')  showSource(event.source);
      if (event.type === 'done')    finalizeUI();
      if (event.type === 'error')   showError(event.error);
    } catch (_) {}
  }
}
```
