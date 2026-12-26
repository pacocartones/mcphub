// Writes the hub settings. For the form cases it also serves one operation of the public X API document on port 4000.
import fs from 'node:fs';
import http from 'node:http';
const [mode, file] = process.argv.slice(2);
const mcpServers = { probe: { command: 'node', args: [process.env.GITHUB_WORKSPACE + '/kit/stub.mjs'] } };
if (mode === 'form') {
  const doc = await (await fetch('https://api.x.com/2/openapi.json')).json();
  const path = '/2/users/by/username/{username}';
  console.log('document', doc.info.title, doc.info.version, 'operation', doc.paths[path].get.operationId);
  const schema = { ...doc, servers: [{ url: 'http://127.0.0.1:4000' }], paths: { [path]: doc.paths[path] } };
  delete schema.security; delete schema.paths[path].get.security;
  mcpServers.xapi = { type: 'openapi', openapi: { schema } };
  http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ asked: decodeURIComponent(q.url) })); }).listen(4000);
}
fs.writeFileSync(file, JSON.stringify({ mcpServers, users: [], groups: [], systemConfig: { routing: { skipAuth: true }, network: { allowedCidrs: ['127.0.0.1/32'] } } }));
console.log('ready');
