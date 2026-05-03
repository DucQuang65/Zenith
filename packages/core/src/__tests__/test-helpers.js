export function parseSse(chunk) {
  return JSON.parse(chunk.replace(/^data: /, ''));
}

export async function collectAsync(iterable) {
  const items = [];
  for await (const item of iterable) items.push(item);
  return items;
}
