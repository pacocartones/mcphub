import { OpenAPIClient } from '../openapi.js';

// Field schemas as FastAPI writes them in its OpenAPI 3.1 document.
const binary = { type: 'string', format: 'binary' };
const octetStream = { type: 'string', contentMediaType: 'application/octet-stream' };
const nullable = (schema: object) => ({ anyOf: [schema, { type: 'null' }] });

async function createUploadClient(schema: object) {
  const client = new OpenAPIClient({
    type: 'openapi',
    openapi: {
      schema: {
        openapi: '3.1.0',
        info: { title: 'Upload', version: '1.0.0' },
        paths: {
          '/upload': {
            post: {
              operationId: 'upload',
              requestBody: {
                content: { 'multipart/form-data': { schema } },
              },
              responses: { '200': { description: 'Uploaded' } },
            },
          },
        },
      },
    },
  });
  await client.initialize();
  const request = jest.fn().mockResolvedValue({ data: { ok: true } });
  (client as unknown as { httpClient: { request: jest.Mock } }).httpClient = { request };
  return { client, request, tool: client.getTools()[0] };
}

const filePart = (name: string, contents: string) =>
  `Content-Disposition: form-data; name="${name}"; filename="upload"\r\n` +
  `Content-Type: application/octet-stream\r\n\r\n${contents}\r\n`;
const base64 = (contents: string) => Buffer.from(contents).toString('base64');

describe('OpenAPIClient OpenAPI 3.1 file fields', () => {
  test.each([
    ['an optional file', nullable(binary)],
    ['a contentMediaType file', octetStream],
    ['an optional contentMediaType file', nullable(octetStream)],
    ['a file with a null type', { type: ['string', 'null'], format: 'binary' }],
  ])('uploads %s as a file part', async (_label, schema) => {
    const { client, request, tool } = await createUploadClient({ properties: { file: schema } });
    expect(JSON.stringify(tool.inputSchema)).toContain('Provide base64-encoded file contents');

    await client.callTool(tool.name, { body: { file: base64('hello file') } });

    expect(request.mock.calls[0][0].data.toString()).toContain(filePart('file', 'hello file'));
  });

  test('uploads each item of an optional file list as a file part', async () => {
    const files = nullable({ type: 'array', items: binary });
    const { client, request, tool } = await createUploadClient({ properties: { files } });

    await client.callTool(tool.name, { body: { files: [base64('one'), base64('two')] } });

    const body = request.mock.calls[0][0].data.toString();
    expect(body).toContain(filePart('files', 'one'));
    expect(body).toContain(filePart('files', 'two'));
  });

  test.each([
    [
      'an allOf branch',
      { allOf: [{ properties: { file: binary } }, { properties: { note: { type: 'string' } } }] },
    ],
    [
      'one of two oneOf branches',
      { oneOf: [{ properties: { file: binary } }, { properties: { url: { type: 'string' } } }] },
    ],
    [
      'an allOf branch and described in another',
      { allOf: [{ properties: { file: binary } }, { properties: { file: { title: 'File' } } }] },
    ],
    [
      'properties and described in an allOf branch',
      { properties: { file: binary }, allOf: [{ properties: { file: { title: 'File' } } }] },
    ],
    [
      'additionalProperties',
      { properties: { note: { type: 'string' } }, additionalProperties: binary },
    ],
  ])('uploads a file declared in %s of the body', async (_label, schema) => {
    const { client, request, tool } = await createUploadClient(schema);
    expect(JSON.stringify(tool.inputSchema)).toContain('Provide base64-encoded file contents');

    await client.callTool(tool.name, { body: { file: base64('hello file'), note: 'aGk=' } });

    const body = request.mock.calls[0][0].data.toString();
    expect(body).toContain(filePart('file', 'hello file'));
    expect(body).toContain('Content-Disposition: form-data; name="note"\r\n\r\naGk=\r\n');
  });

  test('keeps text fields as text', async () => {
    const { client, request, tool } = await createUploadClient({
      properties: {
        note: nullable({ type: 'string' }),
        fileOrUrl: { anyOf: [binary, { type: 'string' }] },
        encoded: { ...octetStream, contentEncoding: 'base64' },
        json: { type: 'string', contentMediaType: 'application/json' },
      },
    });
    const body = { note: 'aGk=', fileOrUrl: 'aGk=', encoded: 'aGk=', json: 'aGk=' };

    await client.callTool(tool.name, { body });

    const sent = request.mock.calls[0][0].data.toString();
    for (const name of Object.keys(body)) {
      expect(sent).toContain(`Content-Disposition: form-data; name="${name}"\r\n\r\naGk=\r\n`);
    }
  });
});
