const { randomUUID } = require('node:crypto');

function toIdentity(user) {
  return {
    sub: String(user?.sub || '').trim() || null,
    name: String(user?.name || '').trim() || null,
    email: String(user?.email || '').trim() || null
  };
}

function withProfileFallback(user, body) {
  return {
    ...user,
    name: String(user?.name || '').trim() || String(body?.name || '').trim() || undefined,
    email: String(user?.email || '').trim() || String(body?.email || '').trim() || undefined
  };
}

function listSessionsForUser(sessions, isSessionMember, user) {
  return sessions
    .filter((session) => isSessionMember(session, user))
    .map((session) => ({
      id: session.id,
      name: session.name,
      owner: session.owner,
      participants: Array.isArray(session.participants) ? session.participants : [],
      banList: Array.isArray(session.banList) ? session.banList : [],
      invitations: Array.isArray(session.invitations) ? session.invitations : [],
      createdAt: session.createdAt,
      updatedAt: session.updatedAt
    }));
}

function createSession(sessions, user, body) {
  const name = String(body?.name || '').trim();
  if (!name) {
    return { error: 'Session name is required.' };
  }

  const effectiveUser = withProfileFallback(user, {
    name: body?.ownerName,
    email: body?.ownerEmail
  });
  const owner = toIdentity(effectiveUser);
  if (!owner.sub && !owner.email) {
    return { error: 'Owner identity is required.' };
  }

  const now = new Date().toISOString();
  const session = {
    id: randomUUID(),
    name: name.slice(0, 120),
    owner,
    participants: [],
    invitations: [],
    notes: [],
    createdAt: now,
    updatedAt: now
  };

  sessions.push(session);
  return { session, sessions };
}

function inviteParticipant(sessions, sessionId, user, body, isSessionMember) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  if (!isSessionMember(session, user) || String(session.owner?.sub || '') !== String(user?.sub || '')) {
    return { error: 'Only the session owner can invite participants.', status: 403 };
  }

  const email = String(body?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return { error: 'A valid participant email is required.' };
  }

  const existingInvite = (session.invitations || []).find((invite) => String(invite.email || '').toLowerCase() === email);
  if (existingInvite) {
    return { invitation: existingInvite, sessions, alreadyExists: true };
  }

  if (!Array.isArray(session.invitations)) {
    session.invitations = [];
  }

  const invitation = {
    id: randomUUID(),
    email,
    invitedBySub: String(user?.sub || '').trim() || null,
    createdAt: new Date().toISOString()
  };

  session.invitations.push(invitation);
  session.updatedAt = new Date().toISOString();
  return { invitation, sessions, alreadyExists: false };
}

function joinSession(sessions, sessionId, user, isSessionMember, upsertParticipant) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  if (isSessionMember(session, user)) {
    return { session, sessions, changed: false };
  }

  const userEmail = String(user?.email || '').trim().toLowerCase();
  const invitationIndex = (session.invitations || []).findIndex((invite) => String(invite.email || '').toLowerCase() === userEmail);

  if (invitationIndex < 0) {
    return { error: 'No invitation found for this user.', status: 403 };
  }

  const changed = upsertParticipant(session, user, 'participant');
  session.invitations.splice(invitationIndex, 1);
  session.updatedAt = new Date().toISOString();

  return { session, sessions, changed: changed || true };
}

function joinSessionById(sessions, sessionId, user, body, isSessionMember, upsertParticipant) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  const effectiveUser = withProfileFallback(user, body);

  if (isSessionMember(session, effectiveUser)) {
    return { session, sessions, changed: false };
  }

  const changed = upsertParticipant(session, effectiveUser, 'participant');
  session.updatedAt = new Date().toISOString();
  return { session, sessions, changed: changed || true };
}

function createInviteLink(sessions, sessionId, user, isSessionMember) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  if (!isSessionMember(session, user) || String(session.owner?.sub || '') !== String(user?.sub || '')) {
    return { error: 'Only the session owner can generate invite links.', status: 403 };
  }

  if (!Array.isArray(session.invitations)) {
    session.invitations = [];
  }

  const invitation = {
    id: randomUUID(),
    email: null,
    invitedBySub: String(user?.sub || '').trim() || null,
    kind: 'link',
    createdAt: new Date().toISOString()
  };

  session.invitations.push(invitation);
  session.updatedAt = new Date().toISOString();
  return { invitation, session, sessions };
}

function acceptInviteLink(sessions, sessionId, inviteId, user, body, isSessionMember, upsertParticipant) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  const effectiveUser = withProfileFallback(user, body);

  const invitation = (session.invitations || []).find((item) => item.id === inviteId && item.kind === 'link');
  if (!invitation) {
    return { error: 'Invite link is invalid or expired.', status: 404 };
  }

  if (isSessionMember(session, effectiveUser)) {
    return { session, sessions, changed: false };
  }

  const changed = upsertParticipant(session, effectiveUser, 'participant');
  session.updatedAt = new Date().toISOString();
  return { session, sessions, changed: changed || true };
}

function claimSessionOwner(session, user, body) {
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  const identity = toIdentity(user);
  if (!identity.sub && !identity.email) {
    return { error: 'User identity is required.', status: 400 };
  }

  const ownerSub = String(session.owner?.sub || '').trim();
  const ownerEmail = String(session.owner?.email || '').trim().toLowerCase();
  const userSub = String(identity.sub || '').trim();
  const userEmail = String(identity.email || '').trim().toLowerCase();

  const sameOwner = (ownerSub && userSub && ownerSub === userSub)
    || (ownerEmail && userEmail && ownerEmail === userEmail);

  const claimable = !ownerSub
    || ownerSub === 'legacy-owner'
    || ownerSub === 'unclaimed-owner'
    || sameOwner;

  if (!claimable) {
    return { error: 'Session owner is already set to another user.', status: 409 };
  }

  const requestedName = String(body?.name || '').trim() || null;
  const requestedEmail = String(body?.email || '').trim().toLowerCase() || null;

  session.owner = {
    sub: identity.sub,
    name: identity.name || requestedName,
    email: identity.email || requestedEmail
  };
  session.isPublic = false;
  session.updatedAt = new Date().toISOString();

  return { session, changed: !sameOwner };
}

function removeParticipant(sessions, sessionId, user, body) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  const ownerSub = String(session.owner?.sub || '').trim();
  const ownerEmail = String(session.owner?.email || '').trim().toLowerCase();
  const userSub = String(user?.sub || '').trim();
  const userEmail = String(user?.email || '').trim().toLowerCase();
  const ownerMatch = (ownerSub && userSub && ownerSub === userSub)
    || (ownerEmail && userEmail && ownerEmail === userEmail);

  if (!ownerMatch) {
    return { error: 'Only the session owner can remove participants.', status: 403 };
  }

  const participantSub = String(body?.participantSub || '').trim();
  const participantEmail = String(body?.participantEmail || '').trim().toLowerCase();
  if (!participantSub && !participantEmail) {
    return { error: 'Participant identity is required.', status: 400 };
  }

  const removingOwner = (participantSub && ownerSub && participantSub === ownerSub)
    || (participantEmail && ownerEmail && participantEmail === ownerEmail);
  if (removingOwner) {
    return { error: 'Session owner cannot be removed.', status: 400 };
  }

  const participants = Array.isArray(session.participants) ? session.participants : [];
  const participantIndex = participants.findIndex((participant) => {
    const currentSub = String(participant?.sub || '').trim();
    const currentEmail = String(participant?.email || '').trim().toLowerCase();
    const subMatch = !!participantSub && !!currentSub && participantSub === currentSub;
    const emailMatch = !!participantEmail && !!currentEmail && participantEmail === currentEmail;
    return subMatch || emailMatch;
  });

  if (participantIndex < 0) {
    return { error: 'Participant not found in this session.', status: 404 };
  }

  const [removedParticipant] = participants.splice(participantIndex, 1);
  session.participants = participants;

  if (!Array.isArray(session.banList)) {
    session.banList = [];
  }

  const banEntry = {
    sub: String(removedParticipant?.sub || participantSub || '').trim() || null,
    name: String(removedParticipant?.name || '').trim() || null,
    email: String(removedParticipant?.email || participantEmail || '').trim().toLowerCase() || null,
    bannedAt: new Date().toISOString(),
    bannedBySub: userSub || null
  };

  const exists = session.banList.some((entry) => {
    const entrySub = String(entry?.sub || '').trim();
    const entryEmail = String(entry?.email || '').trim().toLowerCase();
    const subMatch = !!banEntry.sub && !!entrySub && banEntry.sub === entrySub;
    const emailMatch = !!banEntry.email && !!entryEmail && banEntry.email === entryEmail;
    return subMatch || emailMatch;
  });

  if (!exists) {
    session.banList.push(banEntry);
  }

  session.updatedAt = new Date().toISOString();

  return {
    session,
    participants,
    sessions,
    changed: true
  };
}

function revokeParticipantBan(sessions, sessionId, user, body) {
  const session = sessions.find((item) => item.id === sessionId);
  if (!session) {
    return { error: 'Session not found.', status: 404 };
  }

  const ownerSub = String(session.owner?.sub || '').trim();
  const ownerEmail = String(session.owner?.email || '').trim().toLowerCase();
  const userSub = String(user?.sub || '').trim();
  const userEmail = String(user?.email || '').trim().toLowerCase();
  const ownerMatch = (ownerSub && userSub && ownerSub === userSub)
    || (ownerEmail && userEmail && ownerEmail === userEmail);

  if (!ownerMatch) {
    return { error: 'Only the session owner can revoke bans.', status: 403 };
  }

  const participantSub = String(body?.participantSub || '').trim();
  const participantEmail = String(body?.participantEmail || '').trim().toLowerCase();
  if (!participantSub && !participantEmail) {
    return { error: 'Participant identity is required.', status: 400 };
  }

  if (!Array.isArray(session.banList)) {
    session.banList = [];
  }

  const index = session.banList.findIndex((entry) => {
    const entrySub = String(entry?.sub || '').trim();
    const entryEmail = String(entry?.email || '').trim().toLowerCase();
    const subMatch = !!participantSub && !!entrySub && participantSub === entrySub;
    const emailMatch = !!participantEmail && !!entryEmail && participantEmail === entryEmail;
    return subMatch || emailMatch;
  });

  if (index < 0) {
    return { error: 'Ban entry not found for this participant.', status: 404 };
  }

  session.banList.splice(index, 1);
  session.updatedAt = new Date().toISOString();

  return {
    session,
    banList: session.banList,
    changed: true
  };
}

module.exports = {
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
};
