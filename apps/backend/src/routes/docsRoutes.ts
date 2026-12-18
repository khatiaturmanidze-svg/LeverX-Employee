import { readFileSync } from 'node:fs';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

// Swagger UI serializes this function into its browser-side initialization script.
async function requestInterceptor(request: {
  url: string;
  method: string;
  headers: Record<string, string>;
}) {
  const url = new URL(request.url, window.location.origin);
  if (
    url.origin !== window.location.origin ||
    !/^\/api\/employees\/[^/]+\/visas(?:\/[^/]+)?$/.test(url.pathname)
  ) {
    throw new Error('Only same-origin visa requests are supported.');
  }
  if (!['POST', 'PATCH', 'DELETE'].includes(request.method.toUpperCase())) {
    return request;
  }

  const response = await fetch('/api/csrf', { credentials: 'same-origin' });
  if (!response.ok)
    throw new Error('Could not obtain a CSRF token. Please try again.');
  const { csrfToken } = await response.json();
  return {
    ...request,
    headers: { ...request.headers, 'X-CSRF-Token': csrfToken },
  };
}

export function createDocsRoutes() {
  const router = Router();
  const source = readFileSync(
    new URL('../../openapi.yaml', import.meta.url),
    'utf8',
  );
  const spec = parse(source);

  // Only the interactive copy omits inputs supplied by the browser and interceptor.
  for (const path of Object.keys(spec.paths)) {
    for (const method of ['post', 'patch', 'delete']) {
      const operation = spec.paths[path][method];
      if (!operation?.parameters) continue;
      operation.parameters = operation.parameters.filter(
        (parameter: { $ref?: string }) =>
          parameter.$ref !== '#/components/parameters/Origin' &&
          parameter.$ref !== '#/components/parameters/CsrfToken',
      );
    }
  }
  spec.info.description = `[Sign in](/signin) in this browser before using **Try it out**.
The browser sends your session cookie and origin. Swagger UI adds the CSRF token.
**Writes change real records.** [Download the OpenAPI contract](/api/openapi.yaml)

${spec.info.description}`;

  const options = {
    customSiteTitle: 'LeverX Employee | Visa API',
    // HttpOnly session cookies are managed by the browser.
    customCss:
      '.swagger-ui .auth-wrapper, .swagger-ui .authorization__btn { display: none }',
    swaggerOptions: {
      url: '',
      validatorUrl: null,
      showMutatedRequest: false,
      requestInterceptor,
    },
  };
  router.get('/openapi.yaml', (_req, res) => {
    res.type('application/yaml').send(source);
  });
  const docs = Router();
  docs.get(
    [
      '/',
      '/swagger-ui.css',
      '/swagger-ui-bundle.js',
      '/swagger-ui-standalone-preset.js',
      '/swagger-ui-init.js',
      '/favicon-16x16.png',
      '/favicon-32x32.png',
    ],
    ...swaggerUi.serveFiles(spec, options),
  );
  docs.get('/', swaggerUi.setup(spec, options));
  router.use('/docs', docs);
  return router;
}
