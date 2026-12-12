import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, exhaustMap, timer } from 'rxjs';
import { PageCount, visitPages } from './visit-pages';
import { environment } from '../environments/environment';

@Component({
  imports: [DatePipe, DecimalPipe, PercentPipe],
  styles: [`
    .panel-heading { gap: 12px; flex-wrap: wrap; }
    .panel-heading .stream-status { margin: 0; font-size: 12px; }
    .live { display: inline-flex; align-items: center; gap: 8px; border-radius: 20px; padding: 6px 12px; background: #e8f2e8; color: var(--green); font-weight: 600; }
    .live .tiny-dot { margin: 0; }
    table { font-size: 13px; font-variant-numeric: tabular-nums; }
    thead th { color: var(--green); font-size: 12px; letter-spacing: normal; }
    th[scope="row"] { background: transparent; color: inherit; font-size: inherit; letter-spacing: normal; }
    tbody td, tbody th { padding-block: 12px; }
    .traffic { width: 35%; }
    .share { display: grid; grid-template-columns: minmax(4rem, 1fr) 3.5rem; align-items: center; gap: 12px; }
    .track { height: 7px; border-radius: 4px; background: #edf1ed; overflow: hidden; }
    .track span { display: block; background: #46775e; height: 100%; border-radius: inherit; transition: width .3s; }
    tfoot { background: #fafbf8; font-weight: 600; }
    @media (max-width: 650px) {
      table { table-layout: fixed; font-size: 12px; white-space: normal; }
      th, td { padding-inline: 6px; }
      th:first-child { width: 36%; padding-left: 12px; }
      .traffic { width: 30%; text-align: right; }
      .share { grid-template-columns: 1fr; gap: 3px; }
      .track { grid-row: 2; }
      .wide { display: none; }
      .panel-bottom { padding-inline: 12px; }
    }
  `],
  template: `
    <div class="page-heading">
      <div><h1>Analyses en direct<span class="orange-dot">.</span></h1>
        <p>Suivez les consultations des pages de votre espace de gestion.</p>
      </div>
    </div>
    <section class="panel" aria-labelledby="visits-heading">
      <div class="panel-heading">
        <div><h2 id="visits-heading">Visites par page</h2>
          <p>La part du trafic web exclut les visites de démonstration générées automatiquement.</p>
        </div>
        <p class="stream-status" role="status">
          @switch (connection()) {
            @case ('disabled') { Pour activer le suivi, démarrez Kafka puis relancez l’application avec <code>Start-Billing.ps1 -Kafka{{ secured ? ' -Keycloak' : '' }}</code>. }
            @case ('waiting') { Connexion au flux… }
            @case ('offline') { Flux indisponible. Reconnexion automatique… }
            @case ('live') { <span class="live"><span class="tiny-dot green"></span> En direct</span> }
          }
        </p>
      </div>
      @if (rows(); as counts) {
        <div class="table-wrap"><table>
          <caption class="sr-only">Visites cumulées par page et par source</caption>
          <thead><tr><th scope="col">Page</th><th scope="col" class="numeric"><span class="wide">Visites </span>web</th>
            <th scope="col" class="traffic">Part <span class="wide">du trafic </span>web</th>
            <th scope="col" class="numeric">Démo<span class="wide">nstration</span></th></tr></thead>
          <tbody>
            @for (row of counts; track row.page) {
              <tr><th scope="row">{{ labels[row.page] }}</th><td class="numeric">{{ row.web | number }}</td>
                <td class="numeric">
                  <div class="share">
                    <span class="track" aria-hidden="true"><span [style.width.%]="webTotal() ? 100 * row.web / webTotal() : 0"></span></span>
                    {{ webTotal() ? (row.web / webTotal() | percent) : '—' }}
                  </div>
                </td>
                <td class="numeric">{{ row.demo | number }}</td></tr>
            }
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td class="numeric">{{ webTotal() | number }}</td><td></td>
            <td class="numeric">{{ demoTotal() | number }}</td></tr></tfoot>
        </table></div>
        <div class="panel-bottom">Dernière lecture à {{ lastRead() | date:'HH:mm:ss' }} · Actualisation toutes les 2 secondes</div>
      }
    </section>
  `,
})
export class AnalyticsComponent {
  readonly secured = environment.keycloak;
  private readonly http = inject(HttpClient);
  readonly labels = visitPages;
  readonly rows = signal<PageCount[] | null>(null);
  readonly connection = signal<'waiting' | 'live' | 'offline' | 'disabled'>('waiting');
  readonly lastRead = signal<Date | null>(null);
  readonly webTotal = computed(() => this.rows()?.reduce((count, row) => count + row.web, 0) ?? 0);
  readonly demoTotal = computed(() => this.rows()?.reduce((count, row) => count + row.demo, 0) ?? 0);

  constructor() {
    if (!environment.kafkaAnalytics) {
      this.connection.set('disabled');
      return;
    }
    timer(0, 2000).pipe(
      exhaustMap(() => this.http.get<PageCount[]>('/api/analytics/counts', { timeout: 5000 }).pipe(
        catchError(() => {
          this.connection.set('offline');
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe(rows => {
      this.rows.set(rows);
      this.lastRead.set(new Date());
      this.connection.set('live');
    });
  }
}
