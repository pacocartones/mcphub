import fs from 'fs';
import os from 'os';
import path from 'path';
import { docSection, firstJsonBlock } from './groupDocsExamples.helpers.js';

describe.each([
  ['configuration/mcp-settings.mdx', '### Group Configuration'],
  ['zh/configuration/mcp-settings.mdx', '### 组配置'],
])('documented groups block in %s', (file, heading) => {
  let directory: string;
  let originalPath: string | undefined;

  beforeEach(() => {
    jest.resetModules();
    originalPath = process.env.MCPHUB_SETTING_PATH;
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mcphub-docs-'));
    const settingsPath = path.join(directory, 'mcp_settings.json');
    process.env.MCPHUB_SETTING_PATH = settingsPath;
    const example = firstJsonBlock(docSection(file, heading));
    fs.writeFileSync(settingsPath, JSON.stringify({ mcpServers: {}, users: [], ...example }));
  });

  afterEach(() => {
    if (originalPath === undefined) delete process.env.MCPHUB_SETTING_PATH;
    else process.env.MCPHUB_SETTING_PATH = originalPath;
    fs.rmSync(directory, { recursive: true, force: true });
    jest.resetModules();
  });

  it('loads as a list of groups the file DAO can read', async () => {
    const { GroupDaoImpl } = await import('../../src/dao/GroupDao.js');
    const groups = new GroupDaoImpl();

    await expect(groups.findById('missing')).resolves.toBeNull();
    const all = await groups.findAll();
    expect(Array.isArray(all)).toBe(true);
    expect(all.map((group) => group.servers.length)).toEqual([3, 2]);
  });
});
