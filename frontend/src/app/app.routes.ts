import { Routes } from '@angular/router';
import { requireEditor } from './session.service';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: 'home', loadComponent: () => import('./home.component').then(m => m.HomeComponent), title: 'Accueil — Facture' },
  { path: 'dashboard', loadComponent: () => import('./dashboard.component').then(m => m.DashboardComponent), title: 'Vue d’ensemble — Facture' },
  { path: 'analyses', loadComponent: () => import('./analytics.component').then(m => m.AnalyticsComponent), title: 'Analyses en direct — Facture' },
  { path: 'clients', loadComponent: () => import('./customers.component').then(m => m.CustomersComponent), title: 'Clients — Facture' },
  { path: 'products', loadComponent: () => import('./products.component').then(m => m.ProductsComponent), title: 'Produits — Facture' },
  { path: 'produits', redirectTo: 'products', pathMatch: 'full' },
  { path: 'factures/nouvelle', canActivate: [requireEditor], loadComponent: () => import('./bill-create.component').then(m => m.BillCreateComponent), title: 'Nouvelle facture — Facture' },
  { path: 'factures/:id', loadComponent: () => import('./bill-detail.component').then(m => m.BillDetailComponent), title: 'Détail de la facture — Facture' },
  { path: 'factures', loadComponent: () => import('./bills.component').then(m => m.BillsComponent), title: 'Factures — Facture' },
  { path: '**', redirectTo: '' },
];
