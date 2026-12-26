import readline from 'node:readline';
const str = { type: 'string' }, int = { type: 'integer' };
const list = { type: 'array', items: str };
const obj = (properties = {}, required = []) => ({ type: 'object', properties, required });
const tools = {
  fields: obj({ 'user.fields': list }),
  needed: obj({ 'filter.name': str, 'page.size': int }, ['filter.name']),
  flag: obj({ 'dry.run': { type: 'boolean' }, 'meta.data': { type: 'object' } }),
  both: obj({ user: obj({ fields: str, 'first.name': str }), 'user.fields': str }),
  items: obj({ 'line.items': { type: 'array', items: obj({ 'unit.price': int, name: str }) } }),
  tilde: obj({ 'a~1b': str, 'a.b': str, 'a~b': str }),
  plain: obj({ owner: str, paging: obj({ page: int }) }, ['owner']),
};
const prompts = [{ name: 'greet', description: 'greet', arguments: [{ name: 'user.name', required: true }] }];
const echo = (a) => 'args ' + JSON.stringify(a ?? {});
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (m.id === undefined) return;
  const p = m.params ?? {};
  const r = {
    initialize: () => ({ protocolVersion: p.protocolVersion, capabilities: { tools: {}, prompts: {}, resources: {} }, serverInfo: { name: 'stub', version: '1' } }),
    ping: () => ({}),
    'tools/list': () => ({ tools: Object.entries(tools).map(([name, inputSchema]) => ({ name, description: name, inputSchema })) }),
    'tools/call': () => ({ content: [{ type: 'text', text: echo(p.arguments) }] }),
    'prompts/list': () => ({ prompts }),
    'prompts/get': () => ({ messages: [{ role: 'user', content: { type: 'text', text: echo(p.arguments) } }] }),
    'resources/list': () => ({ resources: [{ uri: 'docs://guide', name: 'guide' }] }),
  }[m.method]?.();
  process.stdout.write(JSON.stringify(r ? { jsonrpc: '2.0', id: m.id, result: r } : { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found' } }) + '\n');
});
