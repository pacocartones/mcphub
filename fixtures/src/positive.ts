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
