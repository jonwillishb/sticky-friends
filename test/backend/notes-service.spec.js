const { expect } = require('chai');
const {
  listNotes,
  createNote,
  updateNotePosition,
  deleteNote,
  migrateLegacyAuthor
} = require('../../backend/services/notes-service');

describe('notes-service', () => {
  it('creates a note with normalized z ordering', () => {
    const notes = [
      { id: 'a', createdAt: '2026-01-01T00:00:00.000Z', z: 99 },
      { id: 'b', createdAt: '2026-01-01T00:00:01.000Z', z: 3 }
    ];

    const result = createNote(notes, {
      title: 'New',
      contentHtml: '<b>Hello</b>',
      color: '#fff4a8',
      x: 20,
      y: 30
    }, {
      name: 'Jane Doe',
      email: 'jane@example.com',
      sub: 'auth0|123'
    });

    expect(result.error).to.equal(undefined);
    expect(result.note.title).to.equal('New');
    expect(result.note.x).to.equal(20);
    expect(result.note.y).to.equal(30);
    expect(result.note.z).to.equal(3);
    expect(result.note.author).to.equal('Jane Doe');
    expect(result.note.authorUserId).to.equal('auth0|123');
  });

  it('rejects empty note creation', () => {
    const result = createNote([], {
      title: '   ',
      contentHtml: '   '
    }, {
      sub: 'auth0|123'
    });

    expect(result.error).to.equal('A title or content is required.');
  });

  it('uses request author when token has only subject', () => {
    const result = createNote([], {
      title: 'Auth fallback',
      contentHtml: 'Body',
      author: 'Alex Example'
    }, {
      sub: 'google-oauth2|999'
    });

    expect(result.error).to.equal(undefined);
    expect(result.note.author).to.equal('Alex Example');
    expect(result.note.authorUserId).to.equal('google-oauth2|999');
  });

  it('defaults authorUserId to -1 when identity is unavailable', () => {
    const result = createNote([], {
      title: 'No identity',
      contentHtml: 'Body'
    }, {});

    expect(result.error).to.equal(undefined);
    expect(result.note.authorUserId).to.equal('-1');
  });

  it('moves note to top z and updates x/y', () => {
    const notes = [
      { id: 'a', createdAt: '2026-01-01T00:00:00.000Z', z: 1, x: 1, y: 1 },
      { id: 'b', createdAt: '2026-01-01T00:00:01.000Z', z: 2, x: 2, y: 2 }
    ];

    const result = updateNotePosition(notes, 'a', { x: 80, y: 120 });

    expect(result.error).to.equal(undefined);
    expect(result.note.id).to.equal('a');
    expect(result.note.x).to.equal(80);
    expect(result.note.y).to.equal(120);
    expect(result.note.z).to.equal(3);
  });

  it('returns 404 when move target does not exist', () => {
    const result = updateNotePosition([], 'missing', {});
    expect(result.error).to.equal('Note not found.');
    expect(result.status).to.equal(404);
  });

  it('deletes note and normalizes z ordering', () => {
    const notes = [
      { id: 'a', createdAt: '2026-01-01T00:00:00.000Z', z: 1 },
      { id: 'b', createdAt: '2026-01-01T00:00:01.000Z', z: 5 },
      { id: 'c', createdAt: '2026-01-01T00:00:02.000Z', z: 10 }
    ];

    const result = deleteNote(notes, 'b');
    expect(result.error).to.equal(undefined);
    expect(result.notes).to.have.length(2);

    const listed = listNotes(result.notes);
    expect(listed.notes.some((n) => n.id === 'b')).to.equal(false);
  });

  it('backfills missing authorUserId during list normalization', () => {
    const notes = [
      { id: 'a', createdAt: '2026-01-01T00:00:00.000Z', z: 1, author: 'A' },
      { id: 'b', createdAt: '2026-01-01T00:00:01.000Z', z: 2, authorUserId: 'auth0|2', author: 'B' }
    ];

    const result = listNotes(notes);

    expect(result.changed).to.equal(true);
    expect(notes[0].authorUserId).to.equal('-1');
    expect(notes[1].authorUserId).to.equal('auth0|2');
  });

  it('migrates legacy sub-based author values', () => {
    const notes = [
      { id: 'a', author: 'google-oauth2|999' },
      { id: 'b', author: 'Other User' },
      { id: 'c', author: 'google-oauth2|999' }
    ];

    const result = migrateLegacyAuthor(notes, 'google-oauth2|999', 'Alex Example');

    expect(result.changed).to.equal(true);
    expect(result.notes[0].author).to.equal('Alex Example');
    expect(result.notes[1].author).to.equal('Other User');
    expect(result.notes[2].author).to.equal('Alex Example');
  });
});
