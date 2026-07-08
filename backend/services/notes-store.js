const { randomUUID } = require('node:crypto');
const { mkdir, readFile, writeFile } = require('node:fs/promises');

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function normalizeStore(parsed) {
  if (Array.isArray(parsed?.sessions)) {
    const sessions = parsed.sessions.map((session) => {
      const normalizedSession = { ...session };
      if (!isUuid(normalizedSession.id)) {
        normalizedSession.id = randomUUID();
      }

      if (session.id === 'legacy-migrated-session') {
        normalizedSession.isLegacyMigrated = true;
      }

      if (!Array.isArray(normalizedSession.banList)) {
        normalizedSession.banList = [];
      }

      return normalizedSession;
    });

    return {
      sessions
    };
  }

  // Legacy shape migration: { notes: [] } -> a persisted legacy session.
  if (Array.isArray(parsed?.notes)) {
    return {
      sessions: [
        {
          id: randomUUID(),
          name: 'Legacy Notes Session',
          isPublic: true,
          isLegacyMigrated: true,
          owner: {
            sub: 'legacy-owner',
            name: 'Legacy Owner',
            email: null
          },
          participants: [],
          invitations: [],
          notes: parsed.notes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ]
    };
  }

  return {
    sessions: []
  };
}

function sanitizeIdentity(user) {
  return {
    sub: String(user?.sub || '').trim(),
    name: String(user?.name || '').trim() || null,
    email: String(user?.email || '').trim() || null
  };
}

function userMatchesParticipant(user, participant) {
  if (!participant) {
    return false;
  }

  const userSub = String(user?.sub || '').trim();
  const userEmail = String(user?.email || '').trim().toLowerCase();
  const participantSub = String(participant.sub || '').trim();
  const participantEmail = String(participant.email || '').trim().toLowerCase();

  return (userSub && participantSub && userSub === participantSub)
    || (userEmail && participantEmail && userEmail === participantEmail);
}

function isSessionBanned(session, user) {
  if (!session || !Array.isArray(session.banList)) {
    return false;
  }

  return session.banList.some((entry) => userMatchesParticipant(user, entry));
}

function isSessionMember(session, user) {
  if (!session) {
    return false;
  }

  if (isSessionBanned(session, user)) {
    return false;
  }

  if (session.isPublic) {
    return true;
  }

  if (userMatchesParticipant(user, session.owner)) {
    return true;
  }

  if (Array.isArray(session.participants) && session.participants.some((p) => userMatchesParticipant(user, p))) {
    return true;
  }

  return false;
}

function upsertParticipant(session, user, role = 'participant') {
  const identity = sanitizeIdentity(user);
  if (!identity.sub && !identity.email) {
    return false;
  }

  if (!Array.isArray(session.participants)) {
    session.participants = [];
  }

  const existing = session.participants.find((p) => userMatchesParticipant(identity, p));
  if (existing) {
    existing.name = identity.name || existing.name || null;
    existing.email = identity.email || existing.email || null;
    existing.role = existing.role || role;
    return false;
  }

  session.participants.push({
    sub: identity.sub || null,
    name: identity.name,
    email: identity.email,
    role
  });
  return true;
}

function createPersonalSessionForUser(store, user) {
  const identity = sanitizeIdentity(user);
  const now = new Date().toISOString();
  const nameBase = identity.name || identity.email || 'User';
  const session = {
    id: randomUUID(),
    name: `${nameBase} Session`,
    owner: {
      sub: identity.sub || null,
      name: identity.name,
      email: identity.email
    },
    participants: [],
    invitations: [],
    notes: [],
    createdAt: now,
    updatedAt: now
  };

  store.sessions.push(session);
  return session;
}

function resolveSessionForUser(store, user, requestedSessionId) {
  if (!Array.isArray(store.sessions)) {
    store.sessions = [];
  }

  if (requestedSessionId) {
    const requested = store.sessions.find((session) => session.id === requestedSessionId);
    if (!requested) {
      return { error: 'Session not found.', status: 404 };
    }

    if (isSessionBanned(requested, user)) {
      return {
        error: 'You have been removed from this session.',
        status: 403,
        code: 'session_access_revoked'
      };
    }

    if (!isSessionMember(requested, user)) {
      return { error: 'You are not a participant of this session.', status: 403 };
    }

    return { session: requested, changed: false };
  }

  const existing = store.sessions.find((session) => isSessionMember(session, user));
  if (existing) {
    return { session: existing, changed: false };
  }

  const legacySession = store.sessions.find((session) => session.isLegacyMigrated && Array.isArray(session.notes));
  if (legacySession) {
    return { session: legacySession, changed: false };
  }

  return {
    session: createPersonalSessionForUser(store, user),
    changed: true
  };
}

async function ensureStore(dataDir, dataFile) {
  await mkdir(dataDir, { recursive: true });

  try {
    const raw = await readFile(dataFile, 'utf8');
    const parsed = JSON.parse(raw);
    const normalized = normalizeStore(parsed);
    if (JSON.stringify(parsed) !== JSON.stringify(normalized)) {
      await writeFile(dataFile, JSON.stringify(normalized, null, 2), 'utf8');
    }
  } catch {
    await writeFile(dataFile, JSON.stringify({ sessions: [] }, null, 2), 'utf8');
  }
}

async function readStore(dataFile) {
  const raw = await readFile(dataFile, 'utf8');
  const parsed = JSON.parse(raw);
  return normalizeStore(parsed);
}

async function writeStore(dataFile, store) {
  await writeFile(dataFile, JSON.stringify(normalizeStore(store), null, 2), 'utf8');
}

async function readNotes(dataFile) {
  const store = await readStore(dataFile);
  const firstSession = store.sessions[0];
  return Array.isArray(firstSession?.notes) ? firstSession.notes : [];
}

async function writeNotes(dataFile, notes) {
  const store = await readStore(dataFile);
  const firstSession = store.sessions[0] || createPersonalSessionForUser(store, {
    sub: 'legacy-owner',
    name: 'Legacy Owner',
    email: null
  });
  firstSession.notes = notes;
  firstSession.updatedAt = new Date().toISOString();
  await writeStore(dataFile, store);
}

module.exports = {
  ensureStore,
  readStore,
  writeStore,
  resolveSessionForUser,
  isSessionMember,
  upsertParticipant,
  readNotes,
  writeNotes
};
