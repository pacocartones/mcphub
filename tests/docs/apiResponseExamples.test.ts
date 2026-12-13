import { Request, Response } from 'express';
import { docSection, firstJsonBlock } from './apiDocsExamples.helpers.js';

jest.mock('../../src/services/mcpService.js', () => ({
  // Same shape as ServerConnectionStats in src/services/mcpService.ts.
  getServerConnectionStats: jest.fn(() => ({ total: 3, connected: 3, disconnected: 0 })),
}));

jest.mock('../../src/db/connection.js', () => ({
  getDatabaseHealth: jest.fn(() => ({ healthy: true, lastError: null })),
}));

import logService from '../../src/services/logService.js';
import { healthCheck } from '../../src/controllers/healthController.js';

// Every field the docs show must be sent, with the same JSON type, recursively.
const expectDocumentedShape = (documented: any, actual: any, where = '$') => {
  for (const [key, value] of Object.entries(documented)) {
    const path = `${where}.${key}`;
    expect({ path, present: actual !== null && typeof actual === 'object' && key in actual }).toEqual({
      path,
      present: true,
    });
    expect({ path, type: typeof actual[key] }).toEqual({ path, type: typeof value });
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      expectDocumentedShape(value, actual[key], path);
    }
  }
};

describe.each([
  ['api-reference/logs.mdx', '### Get All Logs', '### Stream Logs'],
  ['zh/api-reference/logs.mdx', '### 获取所有日志', '### 流式传输日志'],
])('documented log entries in %s', (file, listHeading, streamHeading) => {
  const entry = () => {
    (logService as any).addLog('info', 'main', 'Server started successfully.');
    return logService.getLogs()[logService.getLogs().length - 1];
  };

  it('match GET /api/logs entries', () => {
    expectDocumentedShape(firstJsonBlock(docSection(file, listHeading)).data[0], entry());
  });

  it('match the stream event', () => {
    const match = docSection(file, streamHeading).match(/data: (\{.*\})/);
    const event = JSON.parse(match![1]);
    expect(event.type).toBe('log');
    expectDocumentedShape(event.log, entry());
  });
});

describe.each([
  ['api-reference/system.mdx', '### Health Check'],
  ['zh/api-reference/system.mdx', '### 健康检查'],
  ['features/monitoring.mdx', '## Health endpoint'],
  ['zh/features/monitoring.mdx', '## 健康检查端点'],
])('documented /health response in %s', (file, heading) => {
  const originalUseDb = process.env.USE_DB;
  afterAll(() => {
    if (originalUseDb === undefined) delete process.env.USE_DB;
    else process.env.USE_DB = originalUseDb;
  });

  it('matches what healthCheck sends', () => {
    process.env.USE_DB = 'false';
    const res = {} as Response;
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);

    healthCheck({} as Request, res);

    const documented = firstJsonBlock(docSection(file, heading));
    expect(['healthy', 'degraded', 'unhealthy']).toContain(documented.status);
    expectDocumentedShape(documented, (res.json as jest.Mock).mock.calls[0][0]);
  });
});
