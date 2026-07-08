const { expect } = require('chai');
const { createAuthService } = require('../../backend/services/auth-service');

describe('auth-service', () => {
  it('returns dev user when AUTH_REQUIRED is false', async () => {
    const service = createAuthService(
      {
        AUTH_ISSUER_BASE_URL: '',
        AUTH_AUDIENCE: '',
        AUTH_ISSUER: '',
        AUTH_REQUIRED: false
      },
      () => {
        throw new Error('sendJson should not be called');
      }
    );

    const user = await service.requireAuth(
      { headers: {} },
      {},
      new URL('http://localhost:3000/api/notes')
    );

    expect(user).to.deep.equal({ sub: 'dev-user' });
  });
});
