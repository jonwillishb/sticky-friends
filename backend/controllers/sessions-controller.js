const { parseBody } = require('../lib/http');

function createSessionsController(options) {
  const {
    dataFile,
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
    revokeSessionAccess
  } = options;

  async function handleList(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const store = await readStore(dataFile);
    const sessions = listSessionsForUser(store.sessions, isSessionMember, user);
    sendJson(res, 200, sessions);
    return true;
  }

  async function handleCreate(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const result = createSession(store.sessions, user, body);

    if (result.error) {
      sendJson(res, 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 201, result.session);
    return true;
  }

  async function handleInvite(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.pathname.split('/')[3];
    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const result = inviteParticipant(store.sessions, sessionId, user, body, isSessionMember);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, result.alreadyExists ? 200 : 201, result.invitation);
    return true;
  }

  async function handleJoin(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.pathname.split('/')[3];
    const store = await readStore(dataFile);
    const result = joinSession(store.sessions, sessionId, user, isSessionMember, upsertParticipant);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 200, {
      id: result.session.id,
      name: result.session.name,
      joined: true
    });
    return true;
  }

  async function handleClaimOwner(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const body = await parseBody(req);
    const requestedSessionId = String(body?.sessionId || '').trim() || null;
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, requestedSessionId);

    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    const result = claimSessionOwner(sessionResult.session, user, body);
    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 200, {
      id: sessionResult.session.id,
      owner: sessionResult.session.owner,
      changed: result.changed
    });
    return true;
  }

  async function handleJoinById(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const body = await parseBody(req);
    const sessionId = String(body?.sessionId || '').trim();
    if (!sessionId) {
      sendJson(res, 400, { error: 'Session ID is required.' });
      return true;
    }

    const store = await readStore(dataFile);
    const result = joinSessionById(store.sessions, sessionId, user, body, isSessionMember, upsertParticipant);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 200, {
      id: result.session.id,
      name: result.session.name,
      joined: true
    });
    return true;
  }

  async function handleCreateInviteLink(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.pathname.split('/')[3];
    const store = await readStore(dataFile);
    const result = createInviteLink(store.sessions, sessionId, user, isSessionMember);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 201, {
      sessionId,
      inviteId: result.invitation.id
    });
    return true;
  }

  async function handleAcceptInviteLink(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const body = await parseBody(req);
    const sessionId = String(body?.sessionId || '').trim();
    const inviteId = String(body?.inviteId || '').trim();
    if (!sessionId || !inviteId) {
      sendJson(res, 400, { error: 'Session ID and invite ID are required.' });
      return true;
    }

    const store = await readStore(dataFile);
    const result = acceptInviteLink(store.sessions, sessionId, inviteId, user, body, isSessionMember, upsertParticipant);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 200, {
      id: result.session.id,
      name: result.session.name,
      joined: true
    });
    return true;
  }

  async function handleRemoveParticipant(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.pathname.split('/')[3];
    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const result = removeParticipant(store.sessions, sessionId, user, body);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);

    if (typeof revokeSessionAccess === 'function') {
      revokeSessionAccess(sessionId, {
        sub: String(body?.participantSub || '').trim() || null,
        email: String(body?.participantEmail || '').trim().toLowerCase() || null
      });
    }

    sendJson(res, 200, {
      sessionId: result.session.id,
      participants: result.participants,
      removed: true
    });
    return true;
  }

  async function handleRevokeParticipantBan(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.pathname.split('/')[3];
    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const result = revokeParticipantBan(store.sessions, sessionId, user, body);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    await writeStore(dataFile, store);
    sendJson(res, 200, {
      sessionId: result.session.id,
      banList: result.banList,
      revoked: true
    });
    return true;
  }

  async function handle(req, res, requestUrl) {
    if (req.method === 'GET' && requestUrl.pathname === '/api/sessions') {
      return handleList(req, res, requestUrl);
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/sessions') {
      return handleCreate(req, res, requestUrl);
    }

    if (req.method === 'POST' && /\/api\/sessions\/[^/]+\/invitations$/.test(requestUrl.pathname)) {
      return handleInvite(req, res, requestUrl);
    }

    if (req.method === 'POST' && /\/api\/sessions\/[^/]+\/join$/.test(requestUrl.pathname)) {
      return handleJoin(req, res, requestUrl);
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/sessions/claim-owner') {
      return handleClaimOwner(req, res, requestUrl);
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/sessions/join-by-id') {
      return handleJoinById(req, res, requestUrl);
    }

    if (req.method === 'POST' && /\/api\/sessions\/[^/]+\/invite-link$/.test(requestUrl.pathname)) {
      return handleCreateInviteLink(req, res, requestUrl);
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/sessions/accept-invite-link') {
      return handleAcceptInviteLink(req, res, requestUrl);
    }

    if (req.method === 'DELETE' && /\/api\/sessions\/[^/]+\/participants$/.test(requestUrl.pathname)) {
      return handleRemoveParticipant(req, res, requestUrl);
    }

    if (req.method === 'DELETE' && /\/api\/sessions\/[^/]+\/bans$/.test(requestUrl.pathname)) {
      return handleRevokeParticipantBan(req, res, requestUrl);
    }

    return false;
  }

  return {
    handle
  };
}

module.exports = {
  createSessionsController
};
