// each marked line must be reported
async function a(url: string) {
  const r = await fetch(url); // HIT fetch-no-signal
  const s = await fetch(url, { method: "POST" }); // HIT fetch-no-signal
  const reader = r.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value); // HIT textdecoder-no-stream
    const lines = text.split("\n"); // HIT sse-split-lf-only (file mentions data:)
  }
  return s;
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
function d(seconds: number, f: () => void) {
  setTimeout(f, seconds * 1000); // HIT timer-ms-unclamped
}
