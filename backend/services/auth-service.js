const { createRemoteJWKSet, jwtVerify } = require('jose');

function createAuthService(config, sendJson) {
  const {
    AUTH_ISSUER_BASE_URL,
    AUTH_AUDIENCE,
    AUTH_ISSUER,
    AUTH_REQUIRED,
    AUTH_DEBUG
  } = config;

  function debugLog(message, context) {
    if (!AUTH_DEBUG) {
      return;
    }

    if (context) {
      console.log(`[auth-debug] ${message}`, context);
      return;
    }

    console.log(`[auth-debug] ${message}`);
  }

  const jwks = AUTH_ISSUER_BASE_URL
    ? createRemoteJWKSet(new URL(`${AUTH_ISSUER}.well-known/jwks.json`))
    : null;

  function getBearerToken(req, requestUrl) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim();
    }

    const streamToken = requestUrl.searchParams.get('access_token');
    return streamToken ? streamToken.trim() : null;
  }

  async function requireAuth(req, res, requestUrl) {
    debugLog('requireAuth called', {
      method: req.method,
      path: requestUrl.pathname,
      hasAuthorizationHeader: !!req.headers.authorization,
      hasAccessTokenQuery: requestUrl.searchParams.has('access_token')
    });

    if (!AUTH_REQUIRED) {
      debugLog('AUTH_REQUIRED is false; returning dev-user');
      return { sub: 'dev-user' };
    }

    if (!AUTH_ISSUER_BASE_URL || !AUTH_AUDIENCE || !jwks) {
      debugLog('auth config missing', {
        hasIssuerBaseUrl: !!AUTH_ISSUER_BASE_URL,
        hasAudience: !!AUTH_AUDIENCE,
        hasJwks: !!jwks
      });
      sendJson(res, 500, {
        error: 'Auth is required but server auth configuration is missing. Set AUTH_ISSUER_BASE_URL and AUTH_AUDIENCE.'
      });
      return null;
    }

    const token = getBearerToken(req, requestUrl);
    if (!token) {
      debugLog('missing token');
      sendJson(res, 401, { error: 'Missing access token.' });
      return null;
    }

    debugLog('token received', {
      tokenLength: token.length,
      issuer: AUTH_ISSUER,
      audience: AUTH_AUDIENCE
    });

    try {
      const verified = await jwtVerify(token, jwks, {
        issuer: AUTH_ISSUER,
        audience: AUTH_AUDIENCE
      });
      debugLog('token verified', {
        sub: verified.payload.sub,
        aud: verified.payload.aud,
        iss: verified.payload.iss
      });
      return verified.payload;
    } catch (error) {
      debugLog('token verification failed', {
        name: error?.name,
        code: error?.code,
        message: error?.message
      });
      sendJson(res, 401, { error: 'Invalid access token.' });
      return null;
    }
  }

  return {
    requireAuth
  };
}

module.exports = {
  createAuthService
};
