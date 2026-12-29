// Network chunks may split either a JSON line or a multi-byte character.
export async function* jsonLines(stream, byteLimit) {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let buffer = '', size = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > byteLimit) throw new Error('aiUnavailable');
      buffer += decoder.decode(value, {stream:true});
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (line.trim()) yield JSON.parse(line);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) yield JSON.parse(buffer);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
