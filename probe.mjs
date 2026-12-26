// What the hub itself does with values that the dialog refuses: straight to the batch endpoint.
const base = 'http://localhost:3000';
const stub = { type: 'stdio', command: 'node', args: ['x'], enabled: false };
const cases = [
  ['startOnDemand yes', [{ name: 'p1', config: { ...stub, startOnDemand: 'yes' } }]],
  ['idleTimeoutMs text', [{ name: 'p2', config: { ...stub, idleTimeoutMs: '5' } }]],
  ['description number', [{ name: 'p3', config: { ...stub, description: 42 } }]],
  ['resource false', [{ name: 'p4', config: { ...stub, resources: { 'docs://guide': false } } }]],
  ['sharing list, no visibility', [{ name: 'p5', config: { ...stub, sharedWithUsers: ['alice'] } }]],
  ['sharing list, public', [{ name: 'p6', config: { ...stub, visibility: 'public', sharedWithUserGroups: ['research'] } }]],
  ['sharing list with a number', [{ name: 'p7', config: { ...stub, visibility: 'group', sharedWithUsers: [1] } }, { name: 'p8', config: stub }]],
  ['groups as text', [{ name: 'p9', config: { ...stub, visibility: 'group', sharedWithUserGroups: 'x' } }, { name: 'q1', config: stub }]],
  ['id and owner given', [{ name: 'q2', config: { ...stub, id: 'other-hub-id', owner: 'admin' } }]],
  ['startOnDemand on a remote server', [{ name: 'q3', config: { type: 'streamable-http', url: 'https://example.com/mcp', enabled: false, startOnDemand: true } }]],
];
for (const [label, servers] of cases) {
  const r = await fetch(base + '/api/servers/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ servers }) });
  const b = await r.json();
  const all = (await (await fetch(base + '/api/mcp-settings/export')).json()).data.mcpServers;
  const kept = servers.map(({ name }) => { const c = all[name]; if (!c) return `${name} absent`; const { type, command, args, url, enabled, ...rest } = c; if (rest.id !== 'other-hub-id') rest.id = 'new'; return `${name} ${JSON.stringify(rest)}`; }).join(' ');
  console.log(`PROBE ${label}\tHTTP ${r.status} ${JSON.stringify(b.data?.results ?? b.message)}; ${kept}`);
}
