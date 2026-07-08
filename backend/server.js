const http = require('node:http');
const config = require('./config');
const { sendJson } = require('./lib/http');
const {
  ensureStore,
  readStore,
  writeStore,
  resolveSessionForUser,
  isSessionMember,
  upsertParticipant
} = require('./services/notes-store');
const {
  listNotes,
  createNote,
  updateNotePosition,
  deleteNote,
  migrateLegacyAuthor,
  claimNoteOwnership
} = require('./services/notes-service');
const {
  listSessionsForUser,
  createSession,
  inviteParticipant,
  joinSession,
  joinSessionById,
  createInviteLink,
  acceptInviteLink,
  claimSessionOwner,
  removeParticipant,
  revokeParticipantBan
} = require('./services/sessions-service');
const { createAuthService } = require('./services/auth-service');
const { createAccountController } = require('./controllers/account-controller');
const { createNotesController } = require('./controllers/notes-controller');
const { createSessionsController } = require('./controllers/sessions-controller');

const authService = createAuthService(config, sendJson);

const accountController = createAccountController(authService, sendJson);

const notesController = createNotesController({
  dataFile: config.DATA_FILE,
  authService,
  sendJson,
  readStore,
  writeStore,
  resolveSessionForUser,
  listNotes,
  createNote,
  updateNotePosition,
  deleteNote,
  migrateLegacyAuthor,
  claimNoteOwnership
});

const sessionsController = createSessionsController({
  dataFile: config.DATA_FILE,
  authService,
  sendJson,
  readStore,
  writeStore,
  resolveSessionForUser,
  isSessionMember,
  listSessionsForUser,
  createSession,
  inviteParticipant,
  joinSession,
  joinSessionById,
  createInviteLink,
  acceptInviteLink,
  upsertParticipant,
  claimSessionOwner,
  removeParticipant,
  revokeParticipantBan,
  revokeSessionAccess: notesController.revokeSessionAccess
});

async function handleRequest(req, res) {
  const requestUrl = new URL(req.url, `http://${config.HOST}:${config.PORT}`);

  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET' && requestUrl.pathname === '/api/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (await accountController.handle(req, res, requestUrl)) {
    return;
  }

  if (await notesController.handle(req, res, requestUrl)) {
    return;
  }

  if (await sessionsController.handle(req, res, requestUrl)) {
    return;
  }

  sendJson(res, 404, { error: 'Not found.' });
}

async function start() {
  await ensureStore(config.DATA_DIR, config.DATA_FILE);

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      sendJson(res, 500, { error: error.message || 'Unexpected server error.' });
    });
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Error: Port ${config.PORT} is already in use. Please use a different port by setting the PORT environment variable.`);
    } else if (error.code === 'EACCES') {
      console.error(`Error: Permission denied to listen on ${config.HOST}:${config.PORT}. Try using a port number above 1024 or check your network configuration.`);
    } else {
      console.error(`Server error: ${error.message}`);
    }
    process.exitCode = 1;
  });

  server.listen(config.PORT, config.HOST, () => {
    console.log(`JSON note API running at http://${config.HOST}:${config.PORT}`);
  });
}

start().catch((error) => {
  console.error('Unable to start API server:', error);
  process.exitCode = 1;
});
