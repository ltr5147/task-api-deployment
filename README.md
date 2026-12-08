# Task API Deployment

Logan Runyan - Application Development I: Backend

**Live API:** https://logan-task-api.onrender.com

**GitHub:** https://github.com/ltr5147/task-api-deployment

The deployed API passed live registration, login, authenticated task create/read/update/delete, and unauthenticated-access checks. The public `/api/health` endpoint checks database connectivity. The health-endpoint update was deployed through Render's API; GitHub-triggered automatic deployment still needs verification.

Express, SQLite/Sequelize, bcrypt hashing, JWT authentication, task CRUD, CORS, and Render configuration. No starter URL was supplied, so this implements the assignment independently.

## Local setup

```sh
npm install
npm run setup
npm run seed
npm start
```

Open http://localhost:3000. The ZIP includes a private production `.env` and random JWT secret. Git ignores environment files, databases, and dependencies. For a GitHub clone, copy `.env.example` to `.env` and replace the secret using:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Development seeding creates `logan@example.com` / `DemoPassword123!` and two tasks. Production seeding creates tables but skips public demo credentials; register your own account instead. Startup automatically creates tables on a fresh server.

## Deploy to Render

Publish this folder as a public GitHub repository named `task-api-deployment`. Create a Render **Web Service**, connect the repo, select Node and the **Free** tier, and deploy `main`.

- Build: `npm ci --omit=dev`
- Start: `npm start`
- Initial health check: `/`
- Automatic deploys: enabled for commits to `main`

Set these environment variables in Render:

| Key | Value |
| --- | --- |
| NODE_ENV | production |
| JWT_SECRET | A fresh random secret of at least 32 characters |
| JWT_EXPIRES_IN | 24h |
| DB_NAME | tasks.db |
| NODE_VERSION | 22.16.0 |

Render supplies PORT automatically. The server uses it and listens on `0.0.0.0`. Alternatively, create a Render Blueprint from `render.yaml`; it requests Free and generates a secret automatically.

Render Free sleeps when idle. SQLite data is lost after restarts, redeploys, or spin-down. This follows the assignment's free SQLite setup; it is not durable cloud storage. Register again after a reset.

## Test with Postman

Use the actual Render URL as the base URL.

`POST /api/register`:

```json
{"name":"Logan","email":"logan@example.com","password":"MyPassword123!"}
```

`POST /api/login`:

```json
{"email":"logan@example.com","password":"MyPassword123!"}
```

Copy the returned token. Set Postman Authorization to **Bearer Token**, or send header `Authorization: Bearer YOUR_TOKEN`.

`POST /api/tasks`:

```json
{"title":"Test my deployed API","description":"Verify login and task creation.","completed":false}
```

| Method | Route | Behavior |
| --- | --- | --- |
| GET | `/` | Public API information |
| POST | `/api/register` | Register, 201, returns JWT |
| POST | `/api/login` | Login, 200, returns JWT |
| POST | `/api/logout` | Client should discard token |
| GET | `/api/tasks` | List own tasks |
| GET | `/api/tasks/:id` | Read own task |
| POST | `/api/tasks` | Create own task, 201 |
| PUT | `/api/tasks/:id` | Update own task using title and optional description/completed |
| DELETE | `/api/tasks/:id` | Delete own task |

Task routes require authentication. Successful reads/updates/deletes return 200. Invalid input returns 400, missing/expired/invalid tokens 401, missing or inaccessible tasks 404. Errors have an `error` property. Users cannot assign tasks to another account. Password hashes are never returned. JWT verification checks the signature, HS256 algorithm, expiry, issuer, and audience. Logout does not revoke issued tokens; clients discard them and tokens expire naturally.

## Automatic deployment

The service is configured for automatic deploys from `main`, but the health-endpoint commit did not trigger a deployment automatically. Connect this GitHub repository through Render's Git provider integration in service Settings, then push a small change and verify that its deployment is triggered by the commit. A manual deployment does not demonstrate this assignment step.

## Verification and submission

`npm test` checks JWT login, password hashing, protected CRUD, two-user isolation, CORS, input validation, and expired tokens in a separate database.

Submit your actual live Render URL and public GitHub repository URL on Rize. Deployment and the second auto-deploy must be completed before submission.

References: [Render Express guide](https://render.com/docs/deploy-node-express-app), [Free service limitations](https://render.com/docs/free).
