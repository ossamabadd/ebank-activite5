import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { EMPTY, catchError, filter, mergeMap } from 'rxjs';
import { visitPages } from './visit-pages';
import { IconComponent } from './icon.component';
import { SessionService } from './session.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent],
  styles: [`
    .account { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--green); }
    .account small { font-size: 11px; padding: 4px 9px; border-radius: 5px; background: #e8eee6; }
    .login-error { max-width: 38rem; margin: 12vh auto; }
    @media (max-width: 380px) {
      .account { gap: 6px; font-size: 12px; }
      .account i, .topbar button i { display: none; }
      .account small { padding: 3px 6px; font-size: 10px; }
    }
  `],
  template: `
    @if (session.problem(); as problem) {
      <main class="login-error panel" role="alert">
        <h1>Accès à Facture</h1><p>{{ problem }}</p>
        <button class="button primary" (click)="session.logout()">{{ session.username ? 'Se déconnecter' : 'Réessayer' }}</button>
      </main>
    } @else {
    <a class="skip-link" href="#main">Aller au contenu</a>
    <aside class="sidebar">
      <a class="brand" routerLink="/" aria-label="Facture, accueil"><span class="brand-mark">f.</span><span>facture<span class="brand-dot">.</span></span></a>
      <div class="workspace"><span class="workspace-avatar">AD</span><span><strong>Atelier Digital</strong><small>Espace de démonstration</small></span></div>
      <span class="nav-caption">VOTRE ACTIVITÉ</span>
      <nav aria-label="Navigation principale">
        <a routerLink="/home" routerLinkActive="active"><app-icon name="home"/>Accueil</a>
        @if (!catalogOnly) {
        <a routerLink="/dashboard" routerLinkActive="active"><i class="bi bi-grid" aria-hidden="true"></i>Vue d’ensemble</a>
        <a routerLink="/factures" routerLinkActive="active"><app-icon name="file"/>Factures</a>
        <a routerLink="/clients" routerLinkActive="active"><app-icon name="users"/>Clients</a>
        }
        <a routerLink="/products" routerLinkActive="active"><app-icon name="box"/>Produits</a>
        @if (!catalogOnly) {
          <a routerLink="/analyses" routerLinkActive="active"><i class="bi bi-activity" aria-hidden="true"></i>Analyses en direct</a>
        }
      </nav>
      <div class="sidebar-note"><span class="note-dot"></span><strong>Moins d’administratif.<br>Plus d’essentiel.</strong><p>Votre activité, simplement.</p></div>
      <div class="sidebar-footer"><span class="user-avatar">AD</span><span><strong>Atelier Digital</strong><small>Gestion commerciale</small></span></div>
    </aside>
    <div class="app-main">
      <header class="topbar">
        @if (session.enabled) {
          <div class="account"><i class="bi bi-person-circle" aria-hidden="true"></i>
            <strong>{{ session.username }}</strong><small>{{ session.canEdit() ? 'Administrateur' : 'Lecture seule' }}</small>
          </div>
          <button class="button secondary small" (click)="session.logout()"><i class="bi bi-box-arrow-right" aria-hidden="true"></i>Déconnexion</button>
        } @else {
          <span>VOTRE ESPACE DE GESTION</span><span class="topbar-date"><app-icon name="calendar"/>{{ currentDate }}</span>
        }
      </header>
      <main id="main" tabindex="-1"><router-outlet/></main>
      <footer class="main-footer"><span>Facture. <span class="muted">La gestion, en toute clarté.</span></span><span>Prix en dirhams marocains · MAD</span></footer>
    </div>
    }
  `,
})
export class AppComponent {
  readonly session = inject(SessionService);
  readonly catalogOnly = environment.catalogOnly;
  readonly kafkaAnalytics = environment.kafkaAnalytics;
  currentDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  constructor() {
    if (!this.kafkaAnalytics || this.session.problem()) return;
    const router = inject(Router);
    const http = inject(HttpClient);
    router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      mergeMap(event => {
        const page = router.parseUrl(event.urlAfterRedirects).root.children['primary']?.segments[0]?.path.toUpperCase();
        if (!page || !Object.hasOwn(visitPages, page)) return EMPTY;
        // Navigation stays usable if the local broker is offline.
        return http.post('/api/analytics/visits/' + page, null, { timeout: 8000 }).pipe(catchError(() => EMPTY));
      }),
      takeUntilDestroyed(),
    ).subscribe();
  }
}
