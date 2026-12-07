// nothing here must be reported
async function a(url: string, signal: AbortSignal) {
  const r = await fetch(url, { signal });
  const s = await fetch(url, { method: "POST", signal: AbortSignal.timeout(5000) });
  const reader = r.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    const lines = text.split(/\r?\n/);
  }
  return s;
}
function b(res: any) {
  if (!res.headersSent) res.writeHead(200);
}
function c(result: any) {
  if (result.usage) return result.usage.prompt_tokens;
  const t = result.usage ? result.usage.total_tokens : 0;
  return (result.usage && result.usage.completion_tokens) || t || result.usage?.x;
}
function d2(seconds: number, f: () => void) {
  setTimeout(f, Math.min(seconds * 1000, 2147483647));
}
