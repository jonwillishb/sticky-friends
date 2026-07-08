function sanitizeUser(payload) {
  return {
    sub: payload.sub,
    name: payload.name || null,
    email: payload.email || null,
    picture: payload.picture || null
  };
}

function createAccountController(authService, sendJson) {
  async function handle(req, res, requestUrl) {
    if (req.method !== 'GET' || requestUrl.pathname !== '/api/account/me') {
      return false;
    }

    const user = await authService.requireAuth(req, res, requestUrl);
    if (!user) {
      return true;
    }

    sendJson(res, 200, sanitizeUser(user));
    return true;
  }

  return {
    handle
  };
}

module.exports = {
  createAccountController
};
