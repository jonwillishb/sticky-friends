const { expect } = require('chai');
const sinon = require('sinon');
const { createNotesController } = require('../../backend/controllers/notes-controller');

function makeJsonRequest(method, body) {
  const listeners = new Map();
  const payload = body ? JSON.stringify(body) : '';

  return {
    method,
    headers: {},
    on(event, cb) {
      listeners.set(event, cb);

      // Trigger parseBody lifecycle after listeners are attached.
      if (event === 'end') {
        setImmediate(() => {
          if (payload && listeners.has('data')) {
            listeners.get('data')(payload);
          }

          listeners.get('end')();
        });
      }

      return this;
    }
  };
}

describe('notes-controller', () => {
  function createController(overrides = {}) {
    const defaultSession = { id: 's1', notes: [], updatedAt: '2026-01-01T00:00:00.000Z' };
    const dependencies = {
      dataFile: 'data/notes.json',
      authService: { requireAuth: sinon.stub().resolves({ sub: 'user-1' }) },
      sendJson: sinon.spy(),
      readStore: sinon.stub().resolves({ sessions: [defaultSession] }),
      writeStore: sinon.stub().resolves(),
      resolveSessionForUser: sinon.stub().returns({ session: defaultSession, changed: false }),
      listNotes: sinon.stub().returns({ changed: false, notes: [] }),
      createNote: sinon.stub(),
      updateNotePosition: sinon.stub(),
      deleteNote: sinon.stub(),
      migrateLegacyAuthor: sinon.stub().returns({ changed: false, notes: [] }),
      claimNoteOwnership: sinon.stub()
    };

    Object.assign(dependencies, overrides);

    return {
      controller: createNotesController(dependencies),
      dependencies
    };
  }

  it('returns false for non-notes route', async () => {
    const { controller } = createController();
    const handled = await controller.handle(
      { method: 'GET', on: () => {} },
      {},
      new URL('http://localhost:3000/api/account/me')
    );

    expect(handled).to.equal(false);
  });

  it('handles GET /api/notes and returns listed notes', async () => {
    const listedNotes = [{ id: 'n1' }];
    const session = { id: 's1', notes: [{ id: 'n1' }], updatedAt: '2026-01-01T00:00:00.000Z' };
    const { controller, dependencies } = createController({
      readStore: sinon.stub().resolves({ sessions: [session] }),
      resolveSessionForUser: sinon.stub().returns({ session, changed: false }),
      listNotes: sinon.stub().returns({ changed: false, notes: listedNotes })
    });

    const handled = await controller.handle(
      { method: 'GET', on: () => {} },
      {},
      new URL('http://localhost:3000/api/notes')
    );

    expect(handled).to.equal(true);
    expect(dependencies.readStore.calledOnceWithExactly('data/notes.json')).to.equal(true);
    expect(dependencies.sendJson.calledOnce).to.equal(true);
    const [, status, payload] = dependencies.sendJson.firstCall.args;
    expect(status).to.equal(200);
    expect(payload).to.deep.equal(listedNotes);
  });

  it('handles POST /api/notes and persists created note', async () => {
    const notes = [{ id: 'old' }];
    const session = { id: 's1', notes, updatedAt: '2026-01-01T00:00:00.000Z' };
    const newNote = { id: 'new-note' };

    const { controller, dependencies } = createController({
      readStore: sinon.stub().resolves({ sessions: [session] }),
      resolveSessionForUser: sinon.stub().returns({ session, changed: false }),
      createNote: sinon.stub().returns({ note: newNote, notes: [...notes, newNote] })
    });

    const handled = await controller.handle(
      makeJsonRequest('POST', {
        title: 'Test',
        contentHtml: '<b>Hello</b>',
        color: '#fff4a8'
      }),
      { writeHead: () => {}, end: () => {} },
      new URL('http://localhost:3000/api/notes')
    );

    expect(handled).to.equal(true);
    expect(dependencies.createNote.calledOnce).to.equal(true);
    const createNoteArgs = dependencies.createNote.firstCall.args;
    expect(createNoteArgs[2]).to.deep.equal({ sub: 'user-1' });
    expect(dependencies.writeStore.calledOnce).to.equal(true);
    const [, status, payload] = dependencies.sendJson.lastCall.args;
    expect(status).to.equal(201);
    expect(payload).to.deep.equal(newNote);
  });

  it('handles PUT /api/notes/:id and persists moved note', async () => {
    const existing = [{ id: 'n1', x: 1, y: 2, z: 1 }];
    const session = { id: 's1', notes: existing, updatedAt: '2026-01-01T00:00:00.000Z' };
    const updated = { id: 'n1', x: 40, y: 50, z: 2 };

    const { controller, dependencies } = createController({
      readStore: sinon.stub().resolves({ sessions: [session] }),
      resolveSessionForUser: sinon.stub().returns({ session, changed: false }),
      updateNotePosition: sinon.stub().returns({ note: updated, notes: [updated] })
    });

    const handled = await controller.handle(
      makeJsonRequest('PUT', { x: 40, y: 50, z: 2 }),
      { writeHead: () => {}, end: () => {} },
      new URL('http://localhost:3000/api/notes/n1')
    );

    expect(handled).to.equal(true);
    expect(dependencies.updateNotePosition.calledOnce).to.equal(true);
    expect(dependencies.writeStore.calledOnce).to.equal(true);
    const [, status, payload] = dependencies.sendJson.lastCall.args;
    expect(status).to.equal(200);
    expect(payload).to.deep.equal(updated);
  });

  it('short-circuits when auth fails', async () => {
    const { controller, dependencies } = createController({
      authService: { requireAuth: sinon.stub().resolves(null) }
    });

    const handled = await controller.handle(
      { method: 'GET', on: () => {} },
      {},
      new URL('http://localhost:3000/api/notes')
    );

    expect(handled).to.equal(true);
    expect(dependencies.readStore.called).to.equal(false);
    expect(dependencies.sendJson.called).to.equal(false);
  });

  it('handles POST /api/notes/migrate-author', async () => {
    const existing = [
      { id: 'n1', author: 'google-oauth2|999' },
      { id: 'n2', author: 'Other User' }
    ];
    const session = { id: 's1', notes: existing, updatedAt: '2026-01-01T00:00:00.000Z' };
    const migrated = [
      { id: 'n1', author: 'Alex Example' },
      { id: 'n2', author: 'Other User' }
    ];

    const { controller, dependencies } = createController({
      authService: { requireAuth: sinon.stub().resolves({ sub: 'google-oauth2|999' }) },
      readStore: sinon.stub().resolves({ sessions: [session] }),
      resolveSessionForUser: sinon.stub().returns({ session, changed: false }),
      migrateLegacyAuthor: sinon.stub().returns({ changed: true, notes: migrated })
    });

    const handled = await controller.handle(
      makeJsonRequest('POST', { author: 'Alex Example' }),
      { writeHead: () => {}, end: () => {} },
      new URL('http://localhost:3000/api/notes/migrate-author')
    );

    expect(handled).to.equal(true);
    expect(dependencies.migrateLegacyAuthor.calledOnceWithExactly(existing, 'google-oauth2|999', 'Alex Example')).to.equal(true);
    expect(dependencies.writeStore.calledOnce).to.equal(true);
    const [, status, payload] = dependencies.sendJson.lastCall.args;
    expect(status).to.equal(200);
    expect(payload).to.deep.equal({ changed: true });
  });

  it('handles POST /api/notes/:id/claim-owner', async () => {
    const existing = [{ id: 'n1', author: 'Unknown author', authorUserId: '-1' }];
    const session = { id: 's1', notes: existing, updatedAt: '2026-01-01T00:00:00.000Z' };
    const claimed = { id: 'n1', author: 'Alex Example', authorUserId: 'google-oauth2|999' };

    const { controller, dependencies } = createController({
      authService: { requireAuth: sinon.stub().resolves({ sub: 'google-oauth2|999' }) },
      readStore: sinon.stub().resolves({ sessions: [session] }),
      resolveSessionForUser: sinon.stub().returns({ session, changed: false }),
      claimNoteOwnership: sinon.stub().returns({ note: claimed, notes: [claimed] })
    });

    const handled = await controller.handle(
      makeJsonRequest('POST', { author: 'Alex Example', authorUserId: 'google-oauth2|999' }),
      { writeHead: () => {}, end: () => {} },
      new URL('http://localhost:3000/api/notes/n1/claim-owner')
    );

    expect(handled).to.equal(true);
    expect(dependencies.claimNoteOwnership.calledOnceWithExactly(existing, 'n1', { sub: 'google-oauth2|999' }, {
      author: 'Alex Example',
      authorUserId: 'google-oauth2|999'
    })).to.equal(true);
    expect(dependencies.writeStore.calledOnce).to.equal(true);
    const [, status, payload] = dependencies.sendJson.lastCall.args;
    expect(status).to.equal(200);
    expect(payload).to.deep.equal(claimed);
  });

  it('emits presence-updated when SSE stream connects', async () => {
    const session = { id: 's1', notes: [], updatedAt: '2026-01-01T00:00:00.000Z' };
    const user = { sub: 'google-oauth2|999', name: 'Alex Example', email: 'alex@example.com' };
    const writes = [];

    const { controller } = createController({
      authService: { requireAuth: sinon.stub().resolves(user) },
      readStore: sinon.stub().resolves({ sessions: [session] }),
      resolveSessionForUser: sinon.stub().returns({ session, changed: false })
    });

    const reqListeners = new Map();
    const req = {
      method: 'GET',
      headers: {},
      on(event, cb) {
        reqListeners.set(event, cb);
        return this;
      }
    };

    const res = {
      writeHead: sinon.stub(),
      write: sinon.stub().callsFake((chunk) => {
        writes.push(String(chunk));
      }),
      end: sinon.stub()
    };

    const handled = await controller.handle(
      req,
      res,
      new URL('http://localhost:3000/api/notes/stream?sessionId=s1')
    );

    expect(handled).to.equal(true);
    const output = writes.join('');
    expect(output).to.include('event: connected');
    expect(output).to.include('"sessionId":"s1"');
    expect(output).to.include('"viewers"');
    expect(output).to.include('event: presence-updated');
    expect(output).to.include('"sub":"google-oauth2|999"');

    const closeHandler = reqListeners.get('close');
    expect(closeHandler).to.be.a('function');
    closeHandler();
  });
});
