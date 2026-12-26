import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/tmp/pw/')('playwright');
const out = '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
const base = 'http://localhost:3000';
const FIELDS = ['description', 'owner', 'visibility', 'sharedWithUsers', 'sharedWithUserGroups', 'resources', 'startOnDemand', 'idleTimeoutMs', 'credentialTemplate'];
const stub = { command: 'node', args: [process.env.GITHUB_WORKSPACE + '/kit/stub.mjs'], enabled: false };
const slot = [{ target: 'env', name: 'TAVILY_API_KEY', label: 'Tavily API key' }];
const cases = [
  ['plain stdio', { a1: stub }],
  ['example of the per-user credentials page', { a2: { type: 'stdio', command: 'npx', args: ['-y', 'tavily-mcp'], owner: 'admin', visibility: 'public', idleTimeoutMs: 300000, credentialTemplate: slot } }],
  ['description', { a3: { ...stub, description: 'Web search' } }],
  ['resources', { a4: { ...stub, resources: { 'docs://guide': { enabled: false } } } }],
  ['on demand', { a5: { ...stub, startOnDemand: true, idleTimeoutMs: 60000 } }],
  ['shared with a group', { a6: { ...stub, visibility: 'group', sharedWithUsers: ['alice'], sharedWithUserGroups: ['research'] } }],
  ['sharing lists on a private server', { a7: { ...stub, sharedWithUsers: ['alice'] } }],
  ['http server, header slot', { a8: { type: 'streamable-http', url: 'https://example.com/mcp', enabled: false, description: 'Remote', startOnDemand: true, credentialTemplate: [{ target: 'headers', name: 'Authorization', prefix: 'Bearer ' }] } }],
  ['openapi server', { a9: { type: 'openapi', enabled: false, openapi: { url: 'https://example.com/openapi.json' }, description: 'API' } }],
  ['hub-written entry with id', { b1: { ...stub, id: 'other-hub-id', owner: 'admin' } }],
  ['typo', { b2: { ...stub, descripton: 'x' } }],
  ['invalid slot next to a good server', { b3: { ...stub, credentialTemplate: [{ target: 'headers', name: 'X' }] }, b4: stub }],
  ['argument without its slot next to a good server', { b5: { ...stub, args: ['{{args.KEY}}'] }, b6: stub }],
  ['slot list that is text', { b7: { ...stub, credentialTemplate: 'x' } }],
  ['wrong types', { c1: { ...stub, description: 42, idleTimeoutMs: '5', startOnDemand: 'yes' } }],
  ['sharing list that is text', { c2: { ...stub, visibility: 'group', sharedWithUsers: 'bob' } }],
  ['group list that is text', { c3: { ...stub, visibility: 'group', sharedWithUserGroups: 'bob' } }],
  ['resources that is text', { c4: { ...stub, resources: 'x' } }],
  ['null values', { c5: { ...stub, description: null, owner: null, resources: null, credentialTemplate: null, sharedWithUsers: null, idleTimeoutMs: null, startOnDemand: null } }],
  ['empty values', { c6: { ...stub, description: '', owner: '', resources: {}, credentialTemplate: [], sharedWithUsers: [], idleTimeoutMs: 0, startOnDemand: false } }],
  ['sharing list with a number, next to a good server', { e1: { ...stub, visibility: 'group', sharedWithUsers: [1] }, e2: stub }],
  ['resource switched off with false', { e3: { ...stub, resources: { 'docs://guide': false } } }],
  ['negative idle time', { e4: { ...stub, idleTimeoutMs: -1 } }],
  ['route first, all with a description', { f1: { type: 'route', description: 'Route', route: { primary: 'f2', members: { eu: 'f2', us: 'f3' } } }, f2: { ...stub, description: 'EU' }, f3: { ...stub, description: 'US' } }],
  ['route shared with a group', { f4: { type: 'route', visibility: 'group', sharedWithUsers: ['alice'], route: { primary: 'a1', members: { eu: 'a1' } } } }],
  ['route with a wrong type', { f5: { type: 'route', description: 42, route: { primary: 'a1', members: { eu: 'a1' } } } }],
  ['route whose member is refused', { g1: { type: 'route', route: { primary: 'g2', members: { eu: 'g2' } } }, g2: { ...stub, owner: 'admin' }, g3: stub }],
  ['route with a description whose member is refused', { g4: { type: 'route', description: 'Route', route: { primary: 'g5', members: { eu: 'g5' } } }, g5: { ...stub, owner: 'admin' }, g6: stub }],
  ['wrong buffer size next to a good server', { h1: { ...stub, options: { maxBufferSize: 0 } }, h2: stub }],
  ['wrong buffer size alone', { h3: { ...stub, options: { maxBufferSize: 0 } } }],
  ['twenty with a description', Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`d${i}`, { ...stub, description: `n ${i}` }]))],
];
const stored = async () => (await (await fetch(base + '/api/mcp-settings/export')).json()).data.mcpServers;
const pick = (c) => c ? JSON.stringify(Object.fromEntries(FIELDS.filter((f) => c[f] !== undefined).map((f) => [f, c[f]]))) : 'absent';
if (process.argv[2] === 'after') {
  const all = await stored();
  for (const n of ['a2', 'a3', 'a4', 'a5', 'a6', 'a8', 'f1', 'f4']) console.log(`RESTART ${n}\t${pick(all[n])}`);
  const r = await fetch(base + '/api/servers'); const list = (await r.json()).data;
  console.log(`RESTART list\t${r.status}, ${list.length} servers`);
  process.exit(0);
}
const browser = await chromium.launch();
let bad = 0;
for (const [label, mcpServers] of cases) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
  const page = await ctx.newPage(); page.setDefaultTimeout(10000);
  let batch = '';
  page.on('response', (r) => { if (r.url().includes('/servers/batch')) batch = `HTTP ${r.status()}`; });
  try {
    await page.goto(base + '/servers');
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    const modal = page.locator('div.fixed', { hasText: 'Import Servers from JSON' }).last();
    await modal.locator('textarea').fill(JSON.stringify({ mcpServers }));
    await modal.getByRole('button', { name: 'Preview', exact: true }).click();
    const go = modal.getByRole('button', { name: 'Import', exact: true });
    const message = modal.locator('p.text-red-700');
    await go.or(message).first().waitFor();
    let said = (await message.count()) ? await message.innerText() : '';
    await modal.screenshot({ path: `${out}/${label.replace(/\W+/g, '-')}.png` });
    if (await go.count()) {
      const answered = page.waitForResponse((r) => r.url().includes('/servers/batch'));
      await go.click(); await answered; await page.waitForTimeout(400);
      if (await message.count()) said = await message.innerText();
    }
    const all = await stored(); const names = Object.keys(mcpServers);
    const kept = names.length > 3 ? `${names.filter((n) => all[n]?.description).length} of ${names.length} with description` : names.map((n) => `${n} ${pick(all[n])}`).join(' ');
    console.log(`CASE ${label}\t${batch || 'not sent'}; ${kept}; dialog ${(await modal.count()) ? 'open' : 'closed'}${said ? '; says: ' + said.replace(/\s+/g, ' ') : ''}`);
  } catch (e) {
    bad++; console.log(`CASE ${label}\tDRIVER ERROR ${String(e).split('\n').slice(0, 3).join(' ')}`);
    await page.screenshot({ path: `${out}/ERR-${label.replace(/\W+/g, '-')}.png` });
  }
  await ctx.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
