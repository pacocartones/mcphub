import { Request, Response } from 'express';
import { curlBody, docSection } from './groupDocsExamples.helpers.js';

jest.mock('../../src/dao/index.js', () => ({
  getGroupDao: jest.fn(),
  getUserDao: jest.fn(),
}));

jest.mock('../../src/services/groupService.js', () => ({
  addServerToGroup: jest.fn(async (id: string, serverName: string) => ({
    id,
    name: 'web-tools',
    servers: [serverName],
  })),
  presentGroup: jest.fn(async (group: unknown) => group),
}));

jest.mock('../../src/services/auditService.js', () => ({ recordAuditEvent: jest.fn() }));

import { addServerToExistingGroup } from '../../src/controllers/groupController.js';
import { addServerToGroup } from '../../src/services/groupService.js';

const mockResponse = () => {
  const res = {} as Response;
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe.each([
  ['features/group-management.mdx', '### Adding Servers to Groups'],
  ['zh/features/group-management.mdx', '### 向分组添加服务器'],
])('documented add-server body in %s', (file, heading) => {
  it('is accepted by POST /api/groups/:id/servers', async () => {
    const body = curlBody(docSection(file, heading));
    const res = mockResponse();

    await addServerToExistingGroup({ params: { id: 'g1' }, body } as unknown as Request, res);

    expect(res.status).not.toHaveBeenCalledWith(400);
    expect(addServerToGroup).toHaveBeenCalledWith('g1', 'new-server');
  });
});
