const { parseBody, sendSseHeaders } = require('../lib/http');

function createNotesController(options) {
  const {
    dataFile,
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
  } = options;

  const sseClients = new Set();

  function toViewerIdentity(user) {
    return {
      sub: String(user?.sub || '').trim() || null,
      name: String(user?.name || '').trim() || null,
      email: String(user?.email || '').trim() || null
    };
  }

  function viewerKey(viewer) {
    return String(viewer?.sub || '').trim()
      || String(viewer?.email || '').trim().toLowerCase()
      || String(viewer?.name || '').trim().toLowerCase();
  }

  function viewerMatchesIdentity(viewer, identity) {
    const viewerSub = String(viewer?.sub || '').trim();
    const viewerEmail = String(viewer?.email || '').trim().toLowerCase();
    const identitySub = String(identity?.sub || '').trim();
    const identityEmail = String(identity?.email || '').trim().toLowerCase();
    const subMatch = !!identitySub && !!viewerSub && identitySub === viewerSub;
    const emailMatch = !!identityEmail && !!viewerEmail && identityEmail === viewerEmail;
    return subMatch || emailMatch;
  }

  function listSessionViewers(sessionId) {
    const deduped = new Map();

    for (const client of sseClients) {
      if (client.sessionId !== sessionId) {
        continue;
      }

      const key = viewerKey(client.viewer);
      if (!key || deduped.has(key)) {
        continue;
      }

      deduped.set(key, client.viewer);
    }

    return Array.from(deduped.values());
  }

  function removeClientByResponse(res) {
    for (const client of sseClients) {
      if (client.res === res) {
        sseClients.delete(client);
        return client;
      }
    }

    return null;
  }

  function broadcastPresenceUpdated(sessionId) {
    const payload = JSON.stringify({
      sessionId,
      viewers: listSessionViewers(sessionId),
      at: new Date().toISOString()
    });

    for (const client of sseClients) {
      if (client.sessionId !== sessionId) {
        continue;
      }

      try {
        client.res.write('event: presence-updated\n');
        client.res.write(`data: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  function broadcastNotesUpdated(changeType, noteId, sessionId) {
    const payload = JSON.stringify({
      changeType,
      noteId,
      sessionId,
      at: new Date().toISOString()
    });

    for (const client of sseClients) {
      if (sessionId && client.sessionId !== sessionId) {
        continue;
      }

      try {
        client.res.write(`event: notes-updated\n`);
        client.res.write(`data: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  async function handleStream(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    if (sessionResult.changed) {
      await writeStore(dataFile, store);
    }

    const currentSessionId = sessionResult.session.id;

    sseClients.add({
      res,
      sessionId: currentSessionId,
      viewer: toViewerIdentity(user)
    });

    sendSseHeaders(res);
    res.write('event: connected\n');
    res.write(`data: ${JSON.stringify({
      ok: true,
      sessionId: currentSessionId,
      viewers: listSessionViewers(currentSessionId)
    })}\n\n`);

    broadcastPresenceUpdated(currentSessionId);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        const removed = removeClientByResponse(res);
        if (removed) {
          broadcastPresenceUpdated(removed.sessionId);
        }
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      const removed = removeClientByResponse(res);
      if (removed) {
        broadcastPresenceUpdated(removed.sessionId);
      }
      res.end();
    });

    return true;
  }

  async function handleGetNotes(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    const notes = sessionResult.session.notes;
    const result = listNotes(notes);

    if (sessionResult.changed) {
      sessionResult.session.updatedAt = new Date().toISOString();
    }

    if (result.changed) {
      sessionResult.session.updatedAt = new Date().toISOString();
    }

    if (sessionResult.changed || result.changed) {
      await writeStore(dataFile, store);
    }

    sendJson(res, 200, result.notes);
    return true;
  }

  async function handleCreate(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const body = await parseBody(req);
    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    const notes = sessionResult.session.notes;
    const result = createNote(notes, body, user);

    if (result.error) {
      sendJson(res, 400, { error: result.error });
      return true;
    }

    sessionResult.session.updatedAt = new Date().toISOString();
    await writeStore(dataFile, store);
    broadcastNotesUpdated('created', result.note.id, sessionResult.session.id);
    sendJson(res, 201, result.note);
    return true;
  }

  async function handleMove(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const id = requestUrl.pathname.split('/').at(-1);
    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    const notes = sessionResult.session.notes;
    const result = updateNotePosition(notes, id, body);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    sessionResult.session.updatedAt = new Date().toISOString();
    await writeStore(dataFile, store);
    broadcastNotesUpdated('moved', result.note.id, sessionResult.session.id);
    sendJson(res, 200, result.note);
    return true;
  }

  async function handleDelete(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const id = requestUrl.pathname.split('/').at(-1);
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    const notes = sessionResult.session.notes;
    const result = deleteNote(notes, id);

    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    sessionResult.session.updatedAt = new Date().toISOString();
    await writeStore(dataFile, store);
    broadcastNotesUpdated('deleted', id, sessionResult.session.id);
    sendJson(res, 204, {});
    return true;
  }

  async function handleMigrateAuthor(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error, code: sessionResult.code });
      return true;
    }

    const result = migrateLegacyAuthor(sessionResult.session.notes, user.sub, body.author);

    if (result.changed) {
      sessionResult.session.updatedAt = new Date().toISOString();
      await writeStore(dataFile, store);
      broadcastNotesUpdated('migrated-author', user.sub, sessionResult.session.id);
    }

    sendJson(res, 200, { changed: result.changed });
    return true;
  }

  async function handleClaimNote(req, res, requestUrl) {
    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    const sessionId = requestUrl.searchParams.get('sessionId') || null;
    const id = requestUrl.pathname.split('/')[3];
    const body = await parseBody(req);
    const store = await readStore(dataFile);
    const sessionResult = resolveSessionForUser(store, user, sessionId);
    if (sessionResult.error) {
      sendJson(res, sessionResult.status || 400, { error: sessionResult.error });
      return true;
    }

    const result = claimNoteOwnership(sessionResult.session.notes, id, user, body);
    if (result.error) {
      sendJson(res, result.status || 400, { error: result.error });
      return true;
    }

    sessionResult.session.updatedAt = new Date().toISOString();
    await writeStore(dataFile, store);
    broadcastNotesUpdated('claimed-note', id, sessionResult.session.id);
    sendJson(res, 200, result.note);
    return true;
  }

  async function handle(req, res, requestUrl) {
    if (req.method === 'GET' && requestUrl.pathname === '/api/notes/stream') {
      return handleStream(req, res, requestUrl);
    }

    if (req.method === 'GET' && requestUrl.pathname === '/api/notes') {
      return handleGetNotes(req, res, requestUrl);
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/notes') {
      return handleCreate(req, res, requestUrl);
    }

    if (req.method === 'POST' && requestUrl.pathname === '/api/notes/migrate-author') {
      return handleMigrateAuthor(req, res, requestUrl);
    }

    if (req.method === 'POST' && /\/api\/notes\/[^/]+\/claim-owner$/.test(requestUrl.pathname)) {
      return handleClaimNote(req, res, requestUrl);
    }

    if (req.method === 'PUT' && requestUrl.pathname.startsWith('/api/notes/')) {
      return handleMove(req, res, requestUrl);
    }

    if (req.method === 'DELETE' && requestUrl.pathname.startsWith('/api/notes/')) {
      return handleDelete(req, res, requestUrl);
    }

    return false;
  }

  function revokeSessionAccess(sessionId, identity) {
    let changed = false;

    for (const client of Array.from(sseClients)) {
      if (client.sessionId !== sessionId) {
        continue;
      }

      if (!viewerMatchesIdentity(client.viewer, identity)) {
        continue;
      }

      changed = true;
      try {
        client.res.write('event: session-access-revoked\n');
        client.res.write(`data: ${JSON.stringify({ sessionId, reason: 'removed' })}\n\n`);
      } catch {
        // Ignore write errors; client will be removed below.
      }

      try {
        client.res.end();
      } catch {
        // Ignore close errors.
      }

      sseClients.delete(client);
    }

    if (changed) {
      broadcastPresenceUpdated(sessionId);
    }
  }

  return {
    handle,
    revokeSessionAccess
  };
}

module.exports = {
  createNotesController
};
