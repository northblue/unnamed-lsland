import { jsonLines } from '../lib/jsonLines.js';

export async function readChatResponse(response, onPartial) {
  if (response.status === 401) throw new Error('authenticationRequired');
  if (response.ok && onPartial && response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
    let text = '';
    for await (const row of jsonLines(response.body, 65536)) {
      if (row.error) throw new Error(row.error);
      if (typeof row.delta === 'string') {
        text += row.delta;
        onPartial(text);
      }
      if (row.reply && row.reply === text.trim()) return row;
    }
    throw new Error('aiUnavailable');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'aiUnavailable');
  return data;
}
