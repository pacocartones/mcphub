// nothing here must be reported
async function a(url: string, signal: AbortSignal) {
  const r = await fetch(url, { signal });
  const s = await fetch(url, { method: "POST", signal: AbortSignal.timeout(5000) });
  // options without a signal: a known blind spot, kept out to cut noise (1,417 hits in one repository)
  const t = await fetch(url, { method: "POST" });
  const reader = r.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    const lines = text.split(/\r?\n/);
  }
  return [s, t];
}
function b(res: any) {
  if (!res.headersSent) res.writeHead(200);
}
function c(result: any) {
  if (result.usage) return result.usage.prompt_tokens;
  const t = result.usage ? result.usage.total_tokens : 0;
  return (result.usage && result.usage.completion_tokens) || t || result.usage?.x;
}
async function d(reader: any, decoder: TextDecoder) {
  // the fixed shapes: CRLF normalised on the whole buffer, LF split with a carry-over
  let buffer = "";
  const { value } = await reader.read();
  buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  return lines.filter((line) => line.startsWith("data:"));
}
