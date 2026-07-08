export interface AuthConfig {
  domain: string;
  clientId: string;
  audience: string;
}

// Replace these placeholders with values from your Auth0 application/API setup.
export const authConfig: AuthConfig = {
  domain: 'dev-dz2xeyws4qc2t7y7.us.auth0.com',
  clientId: 'bZxww6cWeIdNiTWLZKnCb6bqSHwgx9AR',
  audience: 'https://dev-dz2xeyws4qc2t7y7.us.auth0.com/api/v2/'
};
