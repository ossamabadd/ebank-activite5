import { Injectable, inject, signal } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import type Keycloak from 'keycloak-js';
import { from, switchMap } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private client?: Keycloak;
  readonly enabled = environment.keycloak;
  readonly canEdit = signal(!this.enabled);
  readonly problem = signal('');
  username = '';

  async initialize() {
    if (!this.enabled) return;
    try {
      const { default: Keycloak } = await import('keycloak-js');
      const client = new Keycloak({
        url: 'http://localhost:8180',
        realm: 'facture',
        clientId: 'facture-angular',
      });
      this.client = client;
      client.onAuthRefreshSuccess = () => this.readRoles(client);
      const signedIn = await client.init({
        onLoad: 'login-required', pkceMethod: 'S256', checkLoginIframe: false,
      });
      if (!signedIn) throw new Error('Login required');
      this.username = client.tokenParsed?.['preferred_username'] ?? '';
      this.readRoles(client);
    } catch {
      this.problem.set('Connexion impossible. Vérifiez que Keycloak est disponible puis réessayez.');
    }
  }

  private readRoles(client: Keycloak) {
    this.canEdit.set(client.hasRealmRole('ADMIN'));
    if (!this.canEdit() && !client.hasRealmRole('USER')) {
      this.problem.set('Ce compte ne dispose pas des droits nécessaires pour consulter cet espace.');
    }
  }

  async accessToken() {
    const client = this.client;
    if (!client?.authenticated || this.problem()) throw new Error('Session unavailable');
    try {
      await client.updateToken(30);
      if (!client.token) throw new Error('Token unavailable');
      return client.token;
    } catch (error) {
      this.problem.set('Votre session a expiré. Reconnectez-vous pour continuer.');
      throw error;
    }
  }

  async logout() {
    if (this.client?.authenticated) {
      await this.client.logout({ redirectUri: location.origin + '/' });
    } else {
      location.reload();
    }
  }
}

export const bearerInterceptor: HttpInterceptorFn = (request, next) => {
  if (!environment.keycloak || !request.url.startsWith('/api/')) return next(request);
  return from(inject(SessionService).accessToken()).pipe(
    switchMap(token => next(request.clone({ setHeaders: { Authorization: 'Bearer ' + token } }))),
  );
};

export const requireEditor: CanActivateFn = () =>
  inject(SessionService).canEdit() || inject(Router).createUrlTree(['/factures']);
