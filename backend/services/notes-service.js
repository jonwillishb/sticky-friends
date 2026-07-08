const { randomUUID } = require('node:crypto');

function toFiniteNumber(value, fallback) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : fallback;
}

function noteZ(note) {
  const z = Number(note.z);
  if (!Number.isFinite(z) || z <= 0 || z >= 5000) {
    return 0;
  }

  return Math.floor(z);
}

function normalizeZOrder(notes) {
  const sorted = [...notes].sort((a, b) => {
    const zDiff = noteZ(a) - noteZ(b);
    if (zDiff !== 0) {
      return zDiff;
    }

    return new Date(a.createdAt) - new Date(b.createdAt);
  });

  let changed = false;
  for (let index = 0; index < sorted.length; index++) {
    const normalized = index + 1;
    if (noteZ(sorted[index]) !== normalized) {
      sorted[index].z = normalized;
      changed = true;
    }
  }

  return changed;
}

function normalizeAuthorUserIds(notes) {
  let changed = false;
  for (const note of notes) {
    const authorUserId = String(note.authorUserId || '').trim();
    if (!authorUserId) {
      note.authorUserId = '-1';
      changed = true;
    }
  }

  return changed;
}

function listNotes(notes) {
  const changed = normalizeZOrder(notes) || normalizeAuthorUserIds(notes);
  const sortedByCreatedAt = [...notes].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return { changed, notes: sortedByCreatedAt };
}

function resolveAuthor(user, body) {
  const name = String(user?.name || '').trim();
  if (name) {
    return name;
  }

  const email = String(user?.email || '').trim();
  if (email) {
    return email;
  }

  const bodyAuthor = String(body?.author || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (bodyAuthor) {
    return bodyAuthor.slice(0, 120);
  }

  const sub = String(user?.sub || '').trim();
  return sub || 'Unknown author';
}

function resolveAuthorUserId(user, body) {
  const sub = String(user?.sub || '').trim();
  if (sub) {
    return sub;
  }

  const bodyAuthorUserId = String(body?.authorUserId || '').trim();
  if (bodyAuthorUserId) {
    return bodyAuthorUserId.slice(0, 200);
  }

  return '-1';
}

function createNote(notes, body, user) {
  const title = String(body.title || '').trim();
  const contentHtml = String(body.contentHtml || '');
  const color = String(body.color || '#fff4a8');

  if (!title && !contentHtml.replace(/<[^>]*>/g, '').trim()) {
    return { error: 'A title or content is required.' };
  }

  normalizeZOrder(notes);

  const note = {
    id: randomUUID(),
    title,
    authorUserId: resolveAuthorUserId(user, body),
    author: resolveAuthor(user, body),
    contentHtml,
    color,
    x: toFiniteNumber(body.x, 24),
    y: toFiniteNumber(body.y, 24),
    z: notes.length + 1,
    createdAt: new Date().toISOString()
  };

  notes.unshift(note);
  return { note, notes };
}

function updateNotePosition(notes, id, body) {
  const noteIndex = notes.findIndex((note) => note.id === id);
  if (noteIndex < 0) {
    return { error: 'Note not found.', status: 404 };
  }

  normalizeZOrder(notes);

  const existing = notes[noteIndex];
  const updated = {
    ...existing,
    x: toFiniteNumber(body.x, toFiniteNumber(existing.x, 24)),
    y: toFiniteNumber(body.y, toFiniteNumber(existing.y, 24)),
    z: notes.length + 1
  };

  notes[noteIndex] = updated;
  return { note: updated, notes };
}

function deleteNote(notes, id) {
  const nextNotes = notes.filter((note) => note.id !== id);
  if (nextNotes.length === notes.length) {
    return { error: 'Note not found.', status: 404 };
  }

  normalizeZOrder(nextNotes);
  return { notes: nextNotes };
}

function migrateLegacyAuthor(notes, sub, author) {
  const normalizedSub = String(sub || '').trim();
  const normalizedAuthor = String(author || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 120);

  if (!normalizedSub || !normalizedAuthor) {
    return { changed: false, notes };
  }

  let changed = false;
  for (const note of notes) {
    if (String(note.author || '').trim() === normalizedSub) {
      note.author = normalizedAuthor;
      changed = true;
    }
  }

  return { changed, notes };
}

function claimNoteOwnership(notes, id, user, body) {
  const noteIndex = notes.findIndex((note) => note.id === id);
  if (noteIndex < 0) {
    return { error: 'Note not found.', status: 404 };
  }

  const existing = notes[noteIndex];
  const author = resolveAuthor(user, body);
  const authorUserId = resolveAuthorUserId(user, body);

  const updated = {
    ...existing,
    author,
    authorUserId
  };

  notes[noteIndex] = updated;
  return { note: updated, notes };
}

module.exports = {
  listNotes,
  createNote,
  updateNotePosition,
  deleteNote,
  migrateLegacyAuthor,
  claimNoteOwnership
};
