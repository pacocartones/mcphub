const mockBaseFetch = jest.fn();
let mockConfig: any;

jest.mock('../../src/services/oauthService.js', () => ({
  initializeAllOAuthClients: jest.fn(),
}));

jest.mock('../../src/services/mcpOAuthProvider.js', () => ({
  createOAuthProvider: jest.fn(async () => undefined),
}));

jest.mock('../../src/services/groupService.js', () => ({
  getServersInGroup: jest.fn(),
  getServerConfigInGroup: jest.fn(),
}));

jest.mock('../../src/services/sseService.js', () => ({
  getGroup: jest.fn(() => ''),
}));

jest.mock('../../src/services/vectorSearchService.js', () => ({
  removeServerToolEmbeddings: jest.fn(),
  saveToolsAsVectorEmbeddings: jest.fn(),
}));

jest.mock('../../src/services/services.js', () => ({
  getDataService: jest.fn(() => ({
    filterData: (data: any) => data,
  })),
}));

jest.mock('../../src/services/smartRoutingService.js', () => ({
  initSmartRoutingService: jest.fn(),
  getSmartRoutingTools: jest.fn(),
  handleSearchToolsRequest: jest.fn(),
  handleDescribeToolRequest: jest.fn(),
  isSmartRoutingGroup: jest.fn(() => false),
}));

jest.mock('../../src/services/activityLoggingService.js', () => ({
  getActivityLoggingService: jest.fn(() => ({
    logToolCall: jest.fn(),
  })),
}));

jest.mock('../../src/services/keepAliveService.js', () => ({
  setupClientKeepAlive: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/services/proxy.js', () => ({
  createFetchWithProxy: jest.fn(() => mockBaseFetch),
  getProxyConfigFromEnv: jest.fn(() => undefined),
}));

jest.mock('../../src/dao/index.js', () => ({
  getUserDao: jest.fn(() => ({
    findByUsername: jest.fn(async (username: string) => ({ isAdmin: username === 'admin' })),
  })),
  getServerDao: jest.fn(() => ({
    findAll: jest.fn(async () => []),
    findById: jest.fn(async () => mockConfig),
  })),
  getSystemConfigDao: jest.fn(() => ({
    get: jest.fn(async () => ({})),
  })),
  getBuiltinPromptDao: jest.fn(() => ({
    findEnabled: jest.fn(async () => []),
  })),
  getBuiltinResourceDao: jest.fn(() => ({
    findEnabled: jest.fn(async () => []),
  })),
}));

import * as mcpService from '../../src/services/mcpService.js';

// Answers one tools/call, then exits by itself, like a server that crashes or ends when idle.
const serverScript = `
const readline = require('node:readline');
readline.createInterface({ input: process.stdin }).on('line', line => {
  const req = JSON.parse(line);
  if (req.id === undefined) return;
  let result = {};
  if (req.method === 'initialize') result = { protocolVersion: req.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'one', version: '1' } };
  if (req.method === 'tools/list') result = { tools: [{ name: 'pid', inputSchema: { type: 'object' } }] };
  if (req.method === 'tools/call') { result = { content: [{ type: 'text', text: String(process.pid) }] }; setTimeout(() => process.exit(0), 50); }
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result }) + '\\n');
});`;

it('PROBE real child exits after each call', async () => {
  mockConfig = { name: 'demo', type: 'stdio', command: process.execPath, args: ['-e', serverScript], startOnDemand: true, enabled: true };
  const info: any = { name: 'demo', status: 'disconnected', enabled: true, error: null, tools: [{ name: 'demo-pid', description: '', inputSchema: { type: 'object' } }], prompts: [], resources: [], options: {}, config: mockConfig };
  mcpService.setServerInfosForTest([info]);
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) {
    const r: any = await mcpService.handleCallToolRequest({ params: { name: 'demo-pid', arguments: {} } }, { sessionId: 's' });
    seen.push(`${r.isError ? 'error' : 'ok'} ${r.content[0].text.slice(0, 120)}`);
    await new Promise((r) => setTimeout(r, 1000));
    seen.push(`after exit: status=${info.status} client=${!!info.client}`);
  }
  mcpService.closeServer('demo');
  console.log('PROBE\n' + seen.join('\n'));
  expect(seen.filter((s) => s.startsWith('error'))).toEqual([]);
}, 30000);
