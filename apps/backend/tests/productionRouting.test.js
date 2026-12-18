import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { createApp } from '../dist/app.js';
import { testSessionOptions } from './helpers/sessions.js';

const shell = '<!doctype html><html><body><div id="root"></div></body></html>';

async function setup(t) {
  const staticDirectory = await mkdtemp(path.join(tmpdir(), 'leverx-routing-'));
  t.after(async () => {
    assert.equal(path.dirname(staticDirectory), path.resolve(tmpdir()));
    await rm(staticDirectory, { recursive: true, force: true });
  });
  for (const directory of ['assets', 'users', 'api'])
    await mkdir(path.join(staticDirectory, directory));
  await writeFile(path.join(staticDirectory, 'index.html'), shell);
  await writeFile(path.join(staticDirectory, 'assets', 'app.js'), 'export {};');
  await writeFile(path.join(staticDirectory, 'users', 'avatar.svg'), '<svg/>');
  // Even a colliding public file must not override API authentication.
  await writeFile(path.join(staticDirectory, 'api', 'me'), 'public file');
  const events = [];
  const options = testSessionOptions();
  const app = createApp(
    {
      authRateLimit: {
        async upsert() {
          return { hits: 1 };
        },
        async deleteMany() {
          return { count: 0 };
        },
      },
    },
    {
      ...options,
      appOrigin: 'https://app.example',
      trustProxy: ['loopback'],
      session: { ...options.session, production: true },
      audit: (event) => events.push(event),
      frontendPort: 5173,
      staticDirectory,
    },
  );
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  );
  const base = `http://127.0.0.1:${server.address().port}`;
  return { events, request: (url, options) => fetch(base + url, options) };
}

test('direct React page navigation and HEAD requests serve the production shell', async (t) => {
  const { request } = await setup(t);
  for (const url of [
    '/',
    '/signin',
    '/signup',
    '/new-password',
    '/main',
    '/details/employee-123?tab=profile',
    '/roles',
    '/requests/employee-123',
    '/create',
    '/rendering-test',
  ]) {
    const response = await request(url, { headers: { accept: 'text/html' } });
    assert.equal(response.status, 200, url);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(await response.text(), shell);
  }
  const head = await request('/details/employee-123', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.match(head.headers.get('content-type'), /text\/html/);
  assert.equal(await head.text(), '');
});

test('frontend assets and avatars are separate from protected API routes', async (t) => {
  const { request } = await setup(t);
  const script = await request('/assets/app.js');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /javascript/);
  assert.equal(await script.text(), 'export {};');
  const avatar = await request('/users/avatar.svg');
  assert.equal(avatar.status, 200);
  assert.equal(await avatar.text(), '<svg/>');
  for (const url of [
    '/api/me',
    '/api/users',
    '/api/requests/employee-123',
    '/api/employees/employee-123/visas',
  ]) {
    const response = await request(url);
    assert.equal(response.status, 401, url);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'Sign in required' });
  }
});

test('Swagger UI serves the visa contract and local assets without creating a session', async (t) => {
  const { request } = await setup(t);
  const page = await request('/api/docs');
  assert.equal(page.status, 200);
  assert.equal(new URL(page.url).pathname, '/api/docs/');
  assert.equal(page.headers.get('set-cookie'), null);
  assert.match(
    page.headers.get('content-security-policy'),
    /script-src 'self';/,
  );
  const html = await page.text();
  assert.match(html, /id="swagger-ui"/);
  for (const asset of [
    'swagger-ui.css',
    'swagger-ui-bundle.js',
    'swagger-ui-standalone-preset.js',
    'swagger-ui-init.js',
  ]) {
    assert.ok(html.includes('./' + asset));
    const response = await request('/api/docs/' + asset);
    assert.equal(response.status, 200, asset);
    await response.body.cancel();
  }
  const source = await request('/api/openapi.yaml');
  assert.match(source.headers.get('content-type'), /application\/yaml/);
  assert.equal(
    await source.text(),
    await readFile(new URL('../openapi.yaml', import.meta.url), 'utf8'),
  );
  assert.equal((await request('/api/docs/missing.js')).status, 404);
  assert.equal(
    (await request('/api/employees/employee-a/visas', { method: 'POST' }))
      .status,
    403,
  );
});

test('Swagger Try it out fetches CSRF only for same-origin visa writes', async (t) => {
  const { request } = await setup(t);
  const script = await request('/api/docs/swagger-ui-init.js');
  const window = { location: { origin: 'https://app.example', search: '' } };
  const csrf = t.mock.fn(async () =>
    Response.json({ csrfToken: 'test-token' }),
  );
  // Capture the options actually delivered to the browser, including serialized functions.
  runInNewContext(await script.text(), {
    window,
    URL,
    fetch: csrf,
    SwaggerUIStandalonePreset: {},
    SwaggerUIBundle: Object.assign((options) => options, {
      presets: {},
      plugins: {},
    }),
  });
  window.onload();
  const { spec, requestInterceptor, showMutatedRequest } = window.ui;
  assert.equal(showMutatedRequest, false);
  const collection = '/employees/{employeeId}/visas';
  assert.deepEqual(Object.keys(spec.paths[collection]), [
    'parameters',
    'get',
    'post',
  ]);
  assert.deepEqual(Object.keys(spec.paths[collection + '/{visaId}']), [
    'parameters',
    'get',
    'patch',
    'delete',
  ]);
  const url = '/api/employees/employee-a/visas';
  await requestInterceptor({ url, method: 'GET' });
  await assert.rejects(
    requestInterceptor({ url: 'https://other.example' + url, method: 'POST' }),
  );
  assert.equal(csrf.mock.callCount(), 0);
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    const original = {
      url: method === 'POST' ? url : url + '/1',
      method,
      headers: {},
    };
    const result = await requestInterceptor(original);
    assert.equal(result.headers['X-CSRF-Token'], 'test-token');
    assert.deepEqual(original.headers, {});
  }
  assert.equal(csrf.mock.callCount(), 3);
  for (const call of csrf.mock.calls)
    assert.equal(call.arguments[0], '/api/csrf');
});

test('unknown APIs and missing assets return JSON 404s instead of the React shell', async (t) => {
  const { request } = await setup(t);
  for (const url of [
    '/api',
    '/api/',
    '/api/missing',
    '/api/signin',
    '/api/assets/app.js',
    '/assets/missing.js',
    '/users/missing.svg',
    '/unknown-page',
  ]) {
    const response = await request(url, { headers: { accept: 'text/html' } });
    assert.equal(response.status, 404, url);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await response.json(), { error: 'Route not found' });
  }
  assert.equal((await request('/signin', { method: 'POST' })).status, 404);
});

test('prefixed sessions retain CSRF, secure cookies, errors, and audit events', async (t) => {
  const { request, events } = await setup(t);
  const rejected = await request('/api/sign-out', { method: 'POST' });
  assert.equal(rejected.status, 403);
  assert.equal((await rejected.json()).code, 'CSRF_FAILED');
  const headers = {
    origin: 'https://app.example',
    'x-forwarded-proto': 'https',
  };
  const csrf = await request('/api/csrf', { headers });
  assert.equal(csrf.status, 200);
  const { csrfToken } = await csrf.json();
  const cookie = csrf.headers.get('set-cookie');
  assert.match(cookie, /^__Host-leverx\.sid=/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Secure/);
  const sessionHeaders = {
    ...headers,
    cookie: cookie.split(';')[0],
    'x-csrf-token': csrfToken,
  };
  const missing = await request('/api/missing', {
    method: 'POST',
    headers: sessionHeaders,
  });
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Route not found' });
  const logout = await request('/api/sign-out', {
    method: 'POST',
    headers: sessionHeaders,
  });
  assert.equal(logout.status, 204);
  assert.ok(
    events.some((event) => event.event === 'logout' && event.status === 204),
  );
  const malformed = await request('/api/sign-in', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'invalid JSON' });
  assert.ok(
    events.some((event) => event.event === 'login' && event.status === 400),
  );
});

test('health checks remain public at both /health and /api/health', async (t) => {
  const { request } = await setup(t);
  for (const url of ['/health', '/api/health']) {
    const response = await request(url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.deepEqual(await response.json(), { message: 'Server is running' });
  }
});
