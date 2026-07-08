const { expect } = require('chai');
const sinon = require('sinon');
const { createAccountController } = require('../../backend/controllers/account-controller');

describe('account-controller', () => {
  it('handles /api/account/me and returns sanitized user', async () => {
    const requireAuth = sinon.stub().resolves({
      sub: 'user-1',
      name: 'Jane',
      email: 'jane@example.com',
      picture: 'https://example.com/p.png',
      extra: 'ignored'
    });
    const sendJson = sinon.spy();
    const controller = createAccountController({ requireAuth }, sendJson);

    const handled = await controller.handle(
      { method: 'GET' },
      {},
      new URL('http://localhost:3000/api/account/me')
    );

    expect(handled).to.equal(true);
    expect(sendJson.calledOnce).to.equal(true);
    const [, status, payload] = sendJson.firstCall.args;
    expect(status).to.equal(200);
    expect(payload).to.deep.equal({
      sub: 'user-1',
      name: 'Jane',
      email: 'jane@example.com',
      picture: 'https://example.com/p.png'
    });
  });

  it('returns false for non-account route', async () => {
    const controller = createAccountController({ requireAuth: sinon.stub() }, sinon.spy());
    const handled = await controller.handle(
      { method: 'GET' },
      {},
      new URL('http://localhost:3000/api/notes')
    );

    expect(handled).to.equal(false);
  });
});
