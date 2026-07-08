import { Injectable, signal } from '@angular/core';
import { authConfig } from './auth.config';

type Auth0ClientType = import('@auth0/auth0-spa-js').Auth0Client;
type User = import('@auth0/auth0-spa-js').User;

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly isReady = signal(false);
  readonly isAuthenticated = signal(false);
  readonly user = signal<User | null>(null);
  readonly authError = signal('');

  private client?: Auth0ClientType;
  private readonly debugEnabled = localStorage.getItem('authDebug') === 'true';

  private debugLog(message: string, context?: unknown): void {
    if (!this.debugEnabled) {
      return;
    }

    if (context !== undefined) {
      console.log('[auth-debug]', message, context);
      return;
    }

    console.log('[auth-debug]', message);
  }

  async initialize(): Promise<void> {
    if (this.client) {
      return;
    }

    if (!this.hasConfiguredAuth()) {
      this.authError.set('Authentication is not configured. Update src/app/auth.config.ts.');
      this.isReady.set(true);
      return;
    }

    const auth0 = await import('@auth0/auth0-spa-js');

    this.client = await auth0.createAuth0Client({
      domain: authConfig.domain,
      clientId: authConfig.clientId,
      authorizationParams: {
        redirect_uri: window.location.origin,
        audience: authConfig.audience
      },
      cacheLocation: 'localstorage'
    });

    this.debugLog('auth client initialized', {
      domain: authConfig.domain,
      clientIdPrefix: authConfig.clientId.slice(0, 6),
      audience: authConfig.audience
    });

    const searchParams = new URLSearchParams(window.location.search);
    const callbackError = searchParams.get('error');
    const callbackErrorDescription = searchParams.get('error_description');
    if (callbackError) {
      const message = `Auth callback error: ${callbackError}${callbackErrorDescription ? ` - ${callbackErrorDescription}` : ''}`;
      this.authError.set(message);
      this.debugLog(message);
    }

    if (window.location.search.includes('code=') && window.location.search.includes('state=')) {
      try {
        await this.client.handleRedirectCallback();
        this.debugLog('redirect callback handled successfully');
      } catch (error) {
        this.authError.set(`Auth callback handling failed: ${String((error as Error)?.message || error)}`);
        this.debugLog('redirect callback failed', error);
      }

      window.history.replaceState({}, document.title, window.location.pathname);
    }

    await this.refreshAuthState();
    this.isReady.set(true);
  }

  async login(provider?: 'google-oauth2' | 'facebook' | 'apple'): Promise<void> {
    if (!this.client) {
      return;
    }

    this.debugLog('login requested', { provider });

    await this.client.loginWithRedirect({
      authorizationParams: {
        connection: provider
      }
    });
  }

  logout(): void {
    if (!this.client) {
      return;
    }

    this.client.logout({
      logoutParams: {
        returnTo: window.location.origin
      }
    });
  }

  async getAccessToken(): Promise<string | null> {
    if (!this.client || !this.isAuthenticated()) {
      return null;
    }

    try {
      const token = await this.client.getTokenSilently();
      this.debugLog('silent token acquired', { tokenLength: token.length });
      return token;
    } catch (error) {
      this.debugLog('silent token acquisition failed', error);
      await this.refreshAuthState();
      return null;
    }
  }

  private async refreshAuthState(): Promise<void> {
    if (!this.client) {
      return;
    }

    const authenticated = await this.client.isAuthenticated();
    this.isAuthenticated.set(authenticated);

    if (!authenticated) {
      this.user.set(null);
      return;
    }

    this.user.set((await this.client.getUser()) ?? null);
  }

  private hasConfiguredAuth(): boolean {
    return (
      !!authConfig.domain &&
      !authConfig.domain.includes('YOUR_AUTH0_') &&
      !!authConfig.clientId &&
      !authConfig.clientId.includes('YOUR_AUTH0_') &&
      !!authConfig.audience &&
      !authConfig.audience.includes('YOUR_AUTH0_')
    );
  }
}
