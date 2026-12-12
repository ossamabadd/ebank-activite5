import { SessionService } from './session.service';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../environments/environment';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="page-heading"><div><div class="eyebrow">BIENVENUE DANS VOTRE ESPACE</div><h1>Votre catalogue,<br>simplement<span class="orange-dot">.</span></h1><p>Vos produits, leurs prix et vos sélections au même endroit.</p></div></div>
    <section class="catalog-welcome panel">
      <div><span class="welcome-icon"><i class="bi bi-box-seam" aria-hidden="true"></i></span><h2>Une place pour chaque produit.</h2><p>Retrouvez un article en quelques lettres et consultez son prix et sa disponibilité.</p><a class="button primary" routerLink="/products">Ouvrir le catalogue <i class="bi bi-arrow-right" aria-hidden="true"></i></a></div>
      <div class="welcome-checklist">@if (canEdit()) { <span><i class="bi bi-plus-circle" aria-hidden="true"></i>Créer et modifier vos produits</span> }<span><i class="bi bi-search" aria-hidden="true"></i>Rechercher en temps réel</span><span><i class="bi bi-check-circle" aria-hidden="true"></i>Retrouver votre sélection</span>@if (canEdit()) { <span><i class="bi bi-trash" aria-hidden="true"></i>Garder un catalogue à jour</span> }</div>
    </section>
    <section class="quick-grid mt-4" aria-label="Accès rapides">
      <a class="quick-card" routerLink="/products"><span class="quick-icon peach"><i class="bi bi-box-seam" aria-hidden="true"></i></span><div><h3>{{ canEdit() ? 'Gérer les produits' : 'Consulter les produits' }}</h3><p>Consultez les prix, les stocks et les sélections.</p></div><i class="bi bi-arrow-right ms-auto" aria-hidden="true"></i></a>
      @if (!catalogOnly) { <a class="quick-card" routerLink="/dashboard"><span class="quick-icon"><i class="bi bi-receipt" aria-hidden="true"></i></span><div><h3>Suivre la facturation</h3><p>Retrouvez vos clients et vos factures.</p></div><i class="bi bi-arrow-right ms-auto" aria-hidden="true"></i></a> }
    </section>
  `,
})
export class HomeComponent {
  readonly catalogOnly = environment.catalogOnly;
  readonly canEdit = inject(SessionService).canEdit;
}
