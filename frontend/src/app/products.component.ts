import { SessionService } from './session.service';
import { Component, DestroyRef, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';
import { errorMessage } from './api.service';
import { Product, ProductDraft } from './models';
import { IconComponent } from './icon.component';
import { ProductService } from './services/product.service';

@Component({
  standalone: true,
  imports: [FormsModule, CurrencyPipe, IconComponent],
  templateUrl: './products.component.html',
})
export class ProductsComponent implements OnInit {
  readonly canEdit = inject(SessionService).canEdit;
  private readonly productService = inject(ProductService);
  private readonly destroyRef = inject(DestroyRef);
  private loadSubscription?: Subscription;
  readonly editor = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  readonly products = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly busy = signal<Set<number>>(new Set());
  readonly error = signal('');
  readonly formError = signal('');
  readonly success = signal('');
  search = '';
  filter: 'all' | 'selected' | 'unselected' = 'all';
  page = 0;
  editingId?: number;
  draft: ProductDraft = this.emptyDraft();

  get selectedCount() { return this.products().filter(product => product.selected).length; }
  get filtered() {
    const query = this.search.trim().toLocaleLowerCase('fr');
    return this.products().filter(product =>
      (product.name + ' ' + product.sku).toLocaleLowerCase('fr').includes(query)
      && (this.filter === 'all' || product.selected === (this.filter === 'selected')),
    );
  }

  ngOnInit() { this.load(); }

  load() {
    this.loadSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.loadSubscription = this.productService.getAllProducts().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: products => { this.products.set(products); this.clampPage(); },
      error: error => this.error.set(errorMessage(error)),
    });
  }

  setFilter(filter: 'all' | 'selected' | 'unselected') { this.filter = filter; this.page = 0; }

  open(product?: Product) {
    this.editingId = product?.id;
    this.draft = product
      ? { name: product.name, sku: product.sku, unitPrice: product.unitPrice, quantity: product.quantity, selected: product.selected }
      : this.emptyDraft();
    this.formError.set('');
    this.editor().nativeElement.showModal();
  }

  close() { if (!this.saving()) this.editor().nativeElement.close(); }

  save() {
    if (!this.draft.name.trim() || this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    this.productService.saveProduct({ ...this.draft, name: this.draft.name.trim() }, this.editingId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.editor().nativeElement.close();
        this.success.set('Le produit a bien été enregistré.');
        this.load();
      },
      error: error => this.formError.set(errorMessage(error)),
    });
  }

  toggleSelection(product: Product) {
    if (this.busy().has(product.id)) return;
    this.setBusy(product.id, true);
    this.error.set('');
    this.success.set('');
    this.productService.setSelected(product, !product.selected).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.setBusy(product.id, false)),
    ).subscribe({
      next: updated => {
        this.products.update(products => products.map(value => value.id === updated.id ? updated : value));
        this.clampPage();
        this.success.set(updated.name + (updated.selected ? ' a été sélectionné.' : ' a été désélectionné.'));
      },
      error: error => this.error.set(errorMessage(error)),
    });
  }

  remove(product: Product) {
    if (this.busy().has(product.id) || !window.confirm('Supprimer « ' + product.name + ' » du catalogue ? Les factures déjà émises conserveront leurs informations.')) return;
    this.setBusy(product.id, true);
    this.error.set('');
    this.success.set('');
    this.productService.deleteProduct(product).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.setBusy(product.id, false)),
    ).subscribe({
      next: () => { this.success.set('Le produit a été supprimé du catalogue.'); this.load(); },
      error: error => this.error.set(errorMessage(error)),
    });
  }

  private emptyDraft(): ProductDraft { return { name: '', sku: '', unitPrice: 0, quantity: 0, selected: false }; }
  private clampPage() { this.page = Math.min(this.page, Math.max(0, Math.ceil(this.filtered.length / 10) - 1)); }
  private setBusy(id: number, value: boolean) {
    this.busy.update(current => { const next = new Set(current); if (value) next.add(id); else next.delete(id); return next; });
  }
}
