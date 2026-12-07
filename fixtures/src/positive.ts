// each line marked HIT must be reported by that rule, and nothing else in this file
async function a(url: string) {
  const r = await fetch(url); // HIT fetch-no-signal
  const reader = r.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value); // HIT textdecoder-no-stream
    const lines = text.split("\n"); // HIT sse-split-lf-only (file mentions data:)
  }
  return r;
}
function b(stream: any, res: any) {
  stream.on("data", (chunk: Buffer) => {
    const t = chunk.toString(); // HIT chunk-tostring-in-stream
    if (t.startsWith("data:")) res.writeHead(200); // HIT writehead-no-headerssent
  });
}
function c(result: any) {
  return result.usage.prompt_tokens; // HIT usage-unguarded
}
async function d(reader: any, decoder: TextDecoder) {
  let buffer = "";
  const { value } = await reader.read();
  buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n"); // HIT crlf-normalised-per-chunk
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  return lines;
}
async function e(reader: any, decoder: TextDecoder) {
  let buffer = "";
  const { value } = await reader.read();
  buffer += decoder // HIT crlf-normalised-per-chunk
    .decode(value, { stream: true })
    .replace(/\r\n|\r/g, "\n");
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  return lines;
}
