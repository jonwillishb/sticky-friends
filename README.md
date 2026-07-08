# Sticky Friends!

Angular single-page application for rich text sticky notes, backed by local JSON storage.

## Node Version

This project targets Node `24.17.0`.

- `.nvmrc` is set to `24.17.0`
- `package.json` contains `"engines": { "node": ">=24.17.0" }`

## Run The App

Use two terminals from the project folder:

1. Install dependencies:

```bash
npm install
```

2. Start the JSON backend API:

```bash
npm run start:api
```

3. Start Angular dev server:

```bash
npm start
```

## Unit Testing

This project uses Mocha, Chai, and Sinon for unit tests.

Run the full suite:

```bash
npm test
```

Test layout:

- `test/backend/**/*.spec.js`: backend unit tests (controllers/services)
- `test/frontend/**/*.spec.ts`: frontend pure logic unit tests (compiled via `tsconfig.test.json`)

Current backend controller coverage includes:

- `account-controller` route handling and payload sanitization
- `notes-controller` route dispatch, create/move/list flows, and auth short-circuit behavior

Open http://localhost:4200.

The Angular dev server proxies `/api/*` requests to `http://127.0.0.1:3000` using `proxy.conf.json`.

## JSON Storage

- Notes are stored in `data/notes.json`
- API implementation is in `backend/server.js`

Endpoints:

- `GET /api/notes`
- `POST /api/notes`
- `PUT /api/notes/:id`
- `DELETE /api/notes/:id`
- `GET /api/notes/stream`
- `GET /api/account/me`
- `GET /api/health`

## Backend Structure

Backend APIs are now split by responsibility:

- `backend/controllers/account-controller.js`: account/user endpoints (`/api/account/*`)
- `backend/controllers/notes-controller.js`: notes endpoints and live stream (`/api/notes*`)
- `backend/services/auth-service.js`: token validation and auth policy
- `backend/services/notes-service.js`: note-domain business rules (validation, z-order, move/delete/create)
- `backend/services/notes-store.js`: persistence (read/write JSON store)
- `backend/lib/http.js`: shared HTTP helpers (body parsing, JSON/SSE responses)
- `backend/server.js`: composition root + routing orchestration

## Authentication (Google/Facebook/Apple via Auth0)

This app now uses Auth0 for sign-in and protects notes API endpoints with JWT validation.

### 1. Configure Auth0

1. Create an Auth0 SPA application for this Angular app.
2. Create an Auth0 API and note its `Identifier` (audience).
3. In Auth0 social connections, enable Google, Facebook, and Apple.
4. Configure SPA callback/logout URLs:
	- Allowed Callback URLs: `http://localhost:4200`
	- Allowed Logout URLs: `http://localhost:4200`
	- Allowed Web Origins: `http://localhost:4200`

### 2. Configure Frontend

Edit `src/app/auth.config.ts` and replace placeholders:

- `domain`: your Auth0 domain (for example `tenant.us.auth0.com`)
- `clientId`: your SPA application Client ID
- `audience`: your Auth0 API Identifier

### 3. Configure Backend

Create a local `.env` file (already gitignored) and set:

- `AUTH_ISSUER_BASE_URL` (for example `https://tenant.us.auth0.com`)
- `AUTH_AUDIENCE` (the same API Identifier/audience used in frontend config)

Optional:

- `AUTH_REQUIRED=false` to temporarily bypass auth for local debugging.

`npm run start:api` now loads `.env` automatically using Node's `--env-file` support.

Windows PowerShell example:

```powershell
$env:AUTH_ISSUER_BASE_URL = "https://tenant.us.auth0.com"
$env:AUTH_AUDIENCE = "https://sticky-notes-api"
npm run start:api
```

Git Bash example:

```bash
export AUTH_ISSUER_BASE_URL="https://tenant.us.auth0.com"
export AUTH_AUDIENCE="https://sticky-notes-api"
npm run start:api
```

## Copilot Instructions

A placeholder instructions file was added at:

- `.github/copilot-instructions.md`
