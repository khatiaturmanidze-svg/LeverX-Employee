# LeverX-Employee

An employee directory and leave-management demo built with React, Express, and PostgreSQL. The frontend and backend share an npm-workspaces repository and can run behind one application URL.

## Features

- Employee directory with search, filters, and grid, list, and table views.
- Employee profiles with work contacts and permission-controlled personal details.
- Admin employee creation, spreadsheet import, and role management.
- Leave requests with manager/Admin approval.
- Visa management, including dedicated CRUD API endpoints.
- PostgreSQL-backed cookie sessions, CSRF protection, and temporary-password replacement.

The project also retains its rendering research page and optional AI/GitHub automation. Use fake data for public demos.

## Stack and repository layout

| Area     | Technology / location                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------ |
| Frontend | React 19, TypeScript, Redux Toolkit Query, React Router, Sass, Vite; `apps/frontend`                               |
| Backend  | Express 5, TypeScript, Prisma 7 with the PostgreSQL adapter; `apps/backend`                                        |
| Database | PostgreSQL; schema and migrations in `apps/backend/prisma`                                                         |
| Tests    | Vitest/Testing Library for React; Node's test runner and isolated PostgreSQL schemas for backend integration tests |
| CI/CD    | GitHub Actions validates changes. Render deploys passing commits from `main` and checks `/health`.                 |

```text
apps/frontend/              Browser UI, public assets, and frontend tests
apps/backend/src/           Routes, controllers, services, repositories, middleware
apps/backend/prisma/        Database schema and migration history
apps/backend/tests/         Backend regression and integration tests
docs/                       Sample employee-upload spreadsheet
.github/workflows/          CI and optional repository automation
.agents/skills/             Instructions used by the optional AI tooling
scripts/                    Local Jira/Codex helpers and AI PR review
```

## Full stack with Docker Compose

Run these commands from the repository root with Docker Desktop in Linux container mode or Docker Engine with Compose v2 or newer. Compose starts React with Vite, the compiled Express API and a separate PostgreSQL 18 database. Docker installs the workspace dependencies. For development without Docker, see [Local setup](#local-setup).

### First start

Generate `.env.docker` **once** with Node.js. This command refuses to overwrite an existing file. Keep the file private and reuse it with the same database volume.

```sh
node -e "const key = () => require('node:crypto').randomBytes(32).toString('hex'); require('node:fs').writeFileSync('.env.docker', 'DOCKER_DB_PASSWORD=' + key() + '\nDOCKER_SESSION_SECRET=' + key() + '\nAPI_PORT=3000\n', { flag: 'wx', mode: 0o600 })"
```

If a port is busy, change `API_PORT` (default 3000) or add `FRONTEND_PORT` (default 5173) in `.env.docker`. Adjust the URLs below to match. Compose updates the Vite proxy and the API's allowed browser origin automatically.

```sh
docker compose --env-file .env.docker up --build --wait
docker compose --env-file .env.docker ps -a
docker compose --env-file .env.docker logs migrate
```

Open **<http://localhost:5173>** to use the app. Use `localhost` for the frontend so the browser origin matches the API's CSRF checks. Vite forwards `/api` requests to `backend` over the Compose network. Both [the proxied health endpoint](http://localhost:5173/api/health) and [the direct API check](http://127.0.0.1:3000/health) should return HTTP 200 with `{"message":"Server is running"}`.

### Development

- Edit `apps/frontend/src`, `apps/frontend/public` or `apps/frontend/index.html` on your computer. Vite watches these read-only mounts and updates the browser. Dependencies and build caches stay in the container.
- Run the frontend tests with `docker compose --env-file .env.docker exec frontend npm test`.
- After changing dependencies, Vite configuration, backend code or migrations, rerun `docker compose --env-file .env.docker up --build --wait`.

### Migrations and restarts

Compose waits for `db` to accept connections, then runs `npm run db:migrate` (`prisma migrate deploy`) in the `migrate` image. Prisma applies pending migrations from `apps/backend/prisma/migrations` without seeding accounts. Exit code 0 lets the API start `node dist/server.js`. Once the API is healthy, Vite starts and checks the proxy through `/api/health`.

The API and migration job connect to `db:5432/employee` inside Compose. The database has no published host port. Your existing `.env`, `DATABASE_URL` and `DIRECT_URL` are separate from this setup.

- For a clean database, use a new project name, e.g. `docker compose --env-file .env.docker -p employee-check up --build --wait`. Stop the other stack first to free the port. Keep the same `-p employee-check` on subsequent commands for this project.
- Stop with `docker compose --env-file .env.docker down`. The named volume `pgdata` keeps the database across container replacement. **Adding `-v` deletes the volume and its data.**

To verify persistence in PowerShell, request a session, replace the containers and reuse the same cookie. Run this within the 30-minute session timeout. A result of `True` means the server recovered the original session from PostgreSQL.

```powershell
$url = 'http://127.0.0.1:3000/api/csrf'
$before = Invoke-RestMethod -Uri $url -SessionVariable client
docker compose --env-file .env.docker down
docker compose --env-file .env.docker up --wait
$after = Invoke-RestMethod -Uri $url -WebSession $client
[bool]($before.csrfToken -and $before.csrfToken -ceq $after.csrfToken)
```

## Local setup

### 1. Install prerequisites and dependencies

Use Node.js **22.12 or newer within the 22.x release line**, npm, and a running PostgreSQL server. CI uses Node 22 and PostgreSQL 18.

Run all commands from the repository root, containing the root `package.json` and `package-lock.json`:

```sh
npm ci
```

On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`.

### 2. Configure your local environment

Copy the template once; preserve an existing `.env`:

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

1. Set `DATABASE_URL` to your local PostgreSQL connection URL.
2. Set `SESSION_SECRET` to a stable random value generated with:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Keep `APP_ORIGIN=http://localhost:5173` for the default development server.
4. If you need an initial Admin, choose `SEED_ADMIN_EMAIL` and a unique `SEED_ADMIN_PASSWORD` before running the optional seed below.

The template leaves the session secret and seed password empty. Private `.env` files are ignored by Git; example templates can be committed.

### 3. Create the database and apply migrations

Create the database named in `DATABASE_URL` using pgAdmin, `psql`, or your PostgreSQL tool. For the example database name, the SQL is:

```sql
CREATE DATABASE leverx_employee;
```

Then build the backend and apply the committed migration history:

```sh
npm run build --workspace=@mono/backend
npm run db:migrate --workspace=@mono/backend
```

Migrations create/update tables; they do not populate demo employees. Prisma records applied migrations in `_prisma_migrations`.

### 4. Create an initial Admin, if needed

After setting the two `SEED_ADMIN_*` values in `.env`:

```sh
npm run db:seed --workspace=@mono/backend
```

The seed creates one development Admin. It preserves a matching existing account's ID, role, and password; it is not a password-reset command. Normal startup never seeds accounts. Local public signup creates ordinary Employee-role accounts by default.

### 5. Start development

```sh
npm run dev
```

This builds both workspaces, then starts the backend with file watching and the Vite development server.

- Frontend: <http://localhost:5173>
- [Swagger UI for the Visa API](http://localhost:5173/api/docs/) and [OpenAPI YAML](http://localhost:5173/api/openapi.yaml)
- Backend health: <http://localhost:3000/health>
- Browser API requests: `/api/...`; Vite forwards that prefix unchanged to Express.

Sign in with your account. An Admin can create/import fake employees; new employees receive a temporary password and must replace it on first login.

## Environment settings

| Variable                                          | Purpose                                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                    | Required runtime PostgreSQL URL; use a pooled Neon URL for the hosted demo.                                                  |
| `DIRECT_URL`                                      | Optional direct/unpooled URL for Prisma CLI migrations; falls back to `DATABASE_URL` locally.                                |
| `SESSION_SECRET`                                  | Required backend cookie-signing secret, generated once from at least 32 random bytes.                                        |
| `APP_ORIGIN`                                      | Browser-visible origin for CORS/CSRF; production requires HTTPS with no page path.                                           |
| `NODE_ENV`                                        | `development` locally; `production` when hosted.                                                                             |
| `PORT`                                            | Backend port supplied by the host; falls back to `VITE_API_PORT` or `3000`.                                                  |
| `VITE_API_TARGET` / `VITE_API_PORT`               | Local Vite proxy target / backend-port fallback.                                                                             |
| `TRUST_PROXY`                                     | Verified proxy IPs/subnets or hop count for HTTPS termination; leave unset for direct local connections. `true` is rejected. |
| `ALLOW_PUBLIC_SIGNUP`                             | Defaults to enabled locally and disabled in production.                                                                      |
| `BCRYPT_SALT_ROUNDS`                              | Password-hashing cost; template uses `13`.                                                                                   |
| `SYNTHETIC_LATENCY_MIN` / `SYNTHETIC_LATENCY_MAX` | Optional artificial delays in milliseconds; templates use `0`.                                                               |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`        | Used only by the explicit Admin seed command.                                                                                |
| `TEST_DATABASE_URL`                               | Dedicated `_test` database for integration tests, configured in `.env.test`.                                                 |
| `DATABASE_PATH`                                   | Optional legacy JSON importer input, relative to `apps/backend`; not runtime storage.                                        |

Backend secrets must not use the `VITE_` prefix, which exposes values to browser code.

## Checks and tests

```sh
npm run lint:check
npm run typecheck
npm run build
npm test
```

`npm test` runs the frontend suite only. For full backend integration coverage, copy `.env.test.example` to `.env.test` once, set your local credentials and a database name ending in `_test`, then run:

```sh
npm run test:db:setup
npm run test:integration
```

Setup creates/checks the dedicated test database. The integration runner refuses a missing/invalid test URL or unavailable database. Tests create isolated schemas and clean up their own data. Never use the hosted demo database as the test database.

`npm run test --workspace=@mono/backend` also builds/runs backend tests, but skips SQL-dependent cases when `TEST_DATABASE_URL` is absent. Use `test:integration` for the complete database-backed check.

| Other command                                 | Behavior                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run dev-backend`                         | Watch backend source and rebuild/restart on changes; requires an initial build. |
| `npm run dev-frontend`                        | Start Vite.                                                                     |
| `npm run start-backend`                       | Run the compiled backend with Node, without a watcher.                          |
| `npm run test:watch`                          | Watch frontend tests.                                                           |
| `npm run test:coverage`                       | Frontend coverage report.                                                       |
| `npm run lint` / `npm run format`             | Apply ESLint fixes / formatting; these change files.                            |
| `npm run db:studio --workspace=@mono/backend` | Inspect the database with Prisma Studio.                                        |

The local pre-commit hook runs lint and typecheck using installed dependencies. On pull requests and pushes to `develop` or `main`, [GitHub Actions](.github/workflows/ci.yml) installs from the lockfile, runs both checks, builds both workspaces, then runs the frontend and PostgreSQL suites. The CI database runs in a temporary PostgreSQL 18 service. This workflow needs no production credentials.

CI also starts the compiled server in production mode against an isolated test schema. It checks the JSON response from `/health`, the built React page and its JavaScript entry bundle. To include this check locally after configuring the test database, run from the repository root in PowerShell:

```powershell
npm.cmd run build
$env:CHECK_PRODUCTION_BUILD = '1'
try { npm.cmd run test:integration } finally { Remove-Item Env:CHECK_PRODUCTION_BUILD }
```

## Production deployment

One Render Node Web Service serves React and Express, with PostgreSQL on Neon. Render manages continuous deployment through its GitHub integration. The trigger and health path are service settings, so configure them when recreating the service.

```text
Browser -> Render: React pages + Express /api endpoints -> Neon PostgreSQL
```

Use the repository root for Render's commands:

| Setting                      | Value                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| Deployment branch            | `main`, after reviewing/testing changes on `develop`.                                   |
| Auto-Deploy                  | **After CI Checks Pass** under Settings → Deploy.                                       |
| Node version                 | Set `NODE_VERSION` to a compatible Node 22.x version.                                   |
| Build command (Free service) | `npm ci --include=dev && npm run build && npm run db:migrate --workspace=@mono/backend` |
| Start command                | `node apps/backend/dist/server.js`                                                      |
| Health check                 | `/health`                                                                               |

For a release, merge a reviewed `develop` → `main` PR. Render waits for checks on the resulting **main commit**. Failed or missing checks block automatic deployment. Keep Render as the only automatic trigger to avoid duplicate builds. [Render CI integration](https://render.com/docs/deploys#integrating-with-ci)

Render rebuilds that commit from the lockfile. The build runs `prisma migrate deploy` once after both apps compile and applies only pending migrations. Render Free has no separate pre-deploy command. Keep migrations, seeds and resets out of the start command. A restart can reuse the existing build.

Verify that the SHA on the live Render deploy matches the passing GitHub Actions run. Check the build log for the migration result, then confirm that `GET /health` returns HTTP 200 with `{"message":"Server is running"}` and the app opens over HTTPS. If a check fails, fix the cause before releasing again.

Use [.env.production.example](.env.production.example) as the checklist. In Render's Environment settings, provide the real HTTPS `APP_ORIGIN`, stable `SESSION_SECRET`, pooled Neon `DATABASE_URL`, and direct Neon `DIRECT_URL`. Keep SSL enabled, public signup off, and artificial latency at zero. The two URLs select the same Neon branch/database; Prisma CLI configuration uses the direct connection. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

Verify `TRUST_PROXY` against the hosting route so HTTPS cookies and client IPs work correctly. Check login/logout, ownership denial, visa CRUD, page refreshes, and persistence after a redeploy. `/health` is a process check, not a continuous database-readiness probe.

To load a private local production file explicitly after building:

```sh
node --env-file=.env.production apps/backend/dist/scripts/migrate.js
node --env-file=.env.production apps/backend/dist/server.js
```

The backend normally loads the root `.env`; it does not automatically select `.env.production`. Host-provided process settings take precedence. Check cloud costs and free-plan limits before creating services.

## API and database details

Application endpoints use `/api`, including `/api/me`, `/api/csrf`, `/api/users`, `/api/requests/:employeeId`, and `/api/employees/:employeeId/visas`. `/health` and `/api/health` are public. React page routes serve `index.html`; unknown API paths and missing assets return JSON 404s.

The [Visa OpenAPI specification](apps/backend/openapi.yaml) covers all five visa endpoints. See the [backend guide](apps/backend/README.md) for permissions, sessions, database tests, and the optional legacy JSON importer. PostgreSQL is runtime storage. The importer is a manual snapshot transfer; it can replace related visa/request rows for imported employees and does not synchronize JSON with SQL.

## Samples, research, and optional automation

- [Sample spreadsheet](docs/sample-users-upload.xlsx): review before using Admin employee upload.
- [Rendering research](apps/frontend/test/docs/rendering-research.md): background for the `/rendering-test` DOM, Canvas, and WebGPU examples.
- [AI skill instructions](.agents/skills/github-actions-review/SKILL.md): used by optional CI failure analysis; developer tooling, not app runtime code.
- `.github/workflows/ai-pr-review.yml`: optional frontend PR review using `OPENAI_API_KEY`; skips review without the key. API usage can incur charges.
- `.github/workflows/ci-failure-review.yml`: optional AI analysis of failed same-repository **push** runs on `develop`/`main`. Unmerged PR/fork runs are skipped because `workflow_run` can access secrets. Protect those integration branches. [GitHub workflow-run security](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run)
- `.github/workflows/create-pr.yml`: manually creates a PR from a pushed feature branch using `GITHUB_TOKEN`; repository settings must allow GitHub Actions to create PRs.
- `npm run agent:plan -- KEY-123`, `agent:implement`, and `agent:publish`: optional local Codex/Jira helpers requiring the Codex CLI and a Jira connection. Publishing asks for approval before committing/pushing.

Use feature branches and PRs into `develop`, then release tested changes through a PR from `develop` into `main`.
