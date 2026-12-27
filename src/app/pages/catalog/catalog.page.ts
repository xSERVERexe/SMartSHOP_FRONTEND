import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ProductService } from '../../services/product.service';
import { CategoryService } from '../../services/category.service';
import { CartService } from '../../services/cart.service';
import { Product } from '../../models/product.model';
import { Category } from '../../models/category.model';
import { PlnCurrencyPipe } from '../../pipes/pln-currency.pipe';

@Component({
  selector: 'app-catalog-page',
  imports: [RouterLink, PlnCurrencyPipe],
  templateUrl: './catalog.page.html',
})
export class CatalogPage implements OnInit, OnDestroy {
  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  cartService = inject(CartService);

  private debouncedSearch$ = new Subject<string>();
  private immediateSearch$ = new Subject<string>();
  private searchSub?: Subscription;

  private suggestionPool = signal<Product[]>([]);
  products = signal<Product[]>([]);
  categories = signal<Category[]>([]);
  isLoading = signal<boolean>(true);
  isSearching = signal<boolean>(false);
  error = signal<string | null>(null);

  searchQuery = signal<string>('');
  resolvedQuery = signal<string | null>(null);
  usedAi = signal<boolean>(false);
  selectedCategory = signal<string>('ALL');

  showSuggestions = signal<boolean>(false);
  highlightedIndex = signal<number>(-1);

  readonly pageSizeOptions = [6, 12, 24, 48] as const;
  pageSize = signal<number>(6);
  currentPage = signal<number>(1);
  totalServerProducts = signal<number>(0);

  isAiSearchMode = computed<boolean>(() => Boolean(this.resolvedQuery()));

  categoryNames = computed<string[]>(() => {
    const fromApi = this.categories().map((c) => c.name);
    if (fromApi.length > 0) {
      return ['ALL', ...Array.from(new Set(fromApi))];
    }
    const fromProducts = this.suggestionPool()
      .map((p) => p.categoryName)
      .filter((name): name is string => Boolean(name));
    return ['ALL', ...Array.from(new Set(fromProducts))];
  });

  suggestions = computed<string[]>(() => {
    const raw = this.searchQuery().trim().toLowerCase();
    if (!raw || raw.length < 2) {
      return [];
    }

    const candidates: string[] = [];

    for (const c of this.categories()) {
      if (c.name.toLowerCase().includes(raw)) {
        candidates.push(c.name);
      }
    }

    for (const p of this.suggestionPool()) {
      if (p.categoryName.toLowerCase().includes(raw)) {
        candidates.push(p.categoryName);
      }
      if (p.name.toLowerCase().includes(raw)) {
        candidates.push(p.name);
      }
    }

    return Array.from(new Set(candidates)).slice(0, 6);
  });

  aiFilteredProducts = computed<Product[]>(() => {
    const category = this.selectedCategory();
    return this.products().filter((p) => category === 'ALL' || p.categoryName === category);
  });

  totalItemsCount = computed<number>(() => {
    return this.isAiSearchMode() ? this.aiFilteredProducts().length : this.totalServerProducts();
  });

  totalPages = computed<number>(() => {
    return Math.max(1, Math.ceil(this.totalItemsCount() / this.pageSize()));
  });

  pageNumbers = computed<number[]>(() => {
    return Array.from({ length: this.totalPages() }, (_, idx) => idx + 1);
  });

  pagedProducts = computed<Product[]>(() => {
    if (!this.isAiSearchMode()) {
      return this.products();
    }
    const safePage = Math.min(Math.max(1, this.currentPage()), this.totalPages());
    const start = (safePage - 1) * this.pageSize();
    return this.aiFilteredProducts().slice(start, start + this.pageSize());
  });

  constructor() {
    effect(() => {
      const maxPage = this.totalPages();
      if (this.currentPage() > maxPage) {
        this.currentPage.set(maxPage);
      }
    });
  }

  ngOnInit(): void {
    this.loadCategories();
    this.loadSuggestionPool();
    this.loadPagedProducts(true);

    const debounced$ = this.debouncedSearch$.pipe(debounceTime(700), distinctUntilChanged());

    this.searchSub = new Subscription();

    this.searchSub.add(
      debounced$
        .pipe(
          switchMap((term) => {
            const trimmed = term.trim();
            if (!trimmed) {
              return of(null);
            }
            this.isSearching.set(true);
            this.error.set(null);
            return this.productService.searchProducts(trimmed);
          }),
        )
        .subscribe({
          next: (res) => {
            this.isSearching.set(false);
            if (!res) {
              this.resolvedQuery.set(null);
              this.usedAi.set(false);
              this.currentPage.set(1);
              this.loadPagedProducts(false);
              return;
            }
            if (res.originalQuery.trim() !== this.searchQuery().trim()) {
              return;
            }
            this.currentPage.set(1);
            this.products.set(res.items);
            this.resolvedQuery.set(res.correctedQuery || res.originalQuery);
            this.usedAi.set(res.usedAi);
          },
          error: () => {
            this.error.set('Nie udało się wyszukać produktów.');
            this.isSearching.set(false);
          },
        }),
    );

    this.searchSub.add(
      this.immediateSearch$
        .pipe(
          switchMap((term) => {
            const trimmed = term.trim();
            if (!trimmed) {
              return of(null);
            }
            this.isSearching.set(true);
            this.error.set(null);
            return this.productService.searchProducts(trimmed);
          }),
        )
        .subscribe({
          next: (res) => {
            this.isSearching.set(false);
            this.showSuggestions.set(false);
            this.highlightedIndex.set(-1);
            if (!res) {
              this.resolvedQuery.set(null);
              this.usedAi.set(false);
              this.currentPage.set(1);
              this.loadPagedProducts(false);
              return;
            }
            this.currentPage.set(1);
            this.products.set(res.items);
            this.resolvedQuery.set(res.correctedQuery || res.originalQuery);
            this.usedAi.set(res.usedAi);
          },
          error: () => {
            this.error.set('Nie udało się wyszukać produktów.');
            this.isSearching.set(false);
            this.showSuggestions.set(false);
          },
        }),
    );
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
  }

  private notify(message: string): void {
    window.dispatchEvent(new CustomEvent<string>('smartshop:notice', { detail: message }));
  }

  private loadCategories(): void {
    this.categoryService.getCategories().subscribe({
      next: (data) => this.categories.set(data),
      error: () => {},
    });
  }

  private loadSuggestionPool(): void {
    this.productService.getPagedProducts({ limit: 100, offset: 0 }).subscribe({
      next: (res) => this.suggestionPool.set(res.items),
      error: () => {},
    });
  }

  loadPagedProducts(showSpinner = false): void {
    if (showSpinner) {
      this.isLoading.set(true);
    }
    this.error.set(null);

    const offset = (this.currentPage() - 1) * this.pageSize();

    this.productService
      .getPagedProducts({
        limit: this.pageSize(),
        offset,
        category: this.selectedCategory(),
      })
      .subscribe({
        next: (res) => {
          this.products.set(res.items);
          this.totalServerProducts.set(res.total);
          this.isLoading.set(false);
          this.isSearching.set(false);
        },
        error: () => {
          this.error.set('Nie udało się pobrać produktów z serwera.');
          this.isLoading.set(false);
          this.isSearching.set(false);
        },
      });
  }

  addToCart(product: Product): void {
    const result = this.cartService.addProduct(product);
    if (!result.ok) {
      if (result.message) {
        this.notify(result.message);
      }
      return;
    }
    this.notify(`Dodano do koszyka: ${product.name}`);
  }

  goToPage(page: number): void {
    const target = Math.min(Math.max(1, page), this.totalPages());
    this.currentPage.set(target);

    if (!this.isAiSearchMode()) {
      this.loadPagedProducts(false);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onPageSizeChange(newSize: number): void {
    if (!Number.isFinite(newSize) || newSize < 1) {
      return;
    }
    this.pageSize.set(newSize);
    this.currentPage.set(1);

    if (!this.isAiSearchMode()) {
      this.loadPagedProducts(false);
    }
  }

  onSearchChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchQuery.set(value);
    this.highlightedIndex.set(-1);

    if (!value.trim()) {
      this.resolvedQuery.set(null);
      this.usedAi.set(false);
      this.showSuggestions.set(false);
      this.currentPage.set(1);
      this.loadPagedProducts(false);
      this.debouncedSearch$.next('');
      return;
    }

    this.showSuggestions.set(value.trim().length >= 2);
    this.debouncedSearch$.next(value);
  }

  onSearchFocus(): void {
    if (this.searchQuery().trim().length >= 2 && this.suggestions().length > 0) {
      this.showSuggestions.set(true);
    }
  }

  onSearchBlur(): void {
    setTimeout(() => {
      this.showSuggestions.set(false);
      this.highlightedIndex.set(-1);
    }, 150);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const items = this.suggestions();

    if (event.key === 'ArrowDown' && this.showSuggestions() && items.length > 0) {
      event.preventDefault();
      const next = (this.highlightedIndex() + 1) % items.length;
      this.highlightedIndex.set(next);
      return;
    }

    if (event.key === 'ArrowUp' && this.showSuggestions() && items.length > 0) {
      event.preventDefault();
      const prev = (this.highlightedIndex() - 1 + items.length) % items.length;
      this.highlightedIndex.set(prev);
      return;
    }

    if (event.key === 'Escape') {
      this.showSuggestions.set(false);
      this.highlightedIndex.set(-1);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const idx = this.highlightedIndex();
      if (this.showSuggestions() && idx >= 0 && idx < items.length) {
        this.selectSuggestion(items[idx]);
      } else {
        this.submitSearchNow();
      }
    }
  }

  selectSuggestion(suggestion: string): void {
    this.searchQuery.set(suggestion);
    this.showSuggestions.set(false);
    this.highlightedIndex.set(-1);
    this.immediateSearch$.next(suggestion);
  }

  submitSearchNow(): void {
    this.showSuggestions.set(false);
    this.highlightedIndex.set(-1);
    this.immediateSearch$.next(this.searchQuery());
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.resolvedQuery.set(null);
    this.usedAi.set(false);
    this.showSuggestions.set(false);
    this.highlightedIndex.set(-1);
    this.currentPage.set(1);
    this.loadPagedProducts(false);
    this.immediateSearch$.next('');
  }

  selectCategory(category: string): void {
    this.selectedCategory.set(category);
    this.currentPage.set(1);

    if (!this.isAiSearchMode()) {
      this.loadPagedProducts(false);
    }
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.resolvedQuery.set(null);
    this.usedAi.set(false);
    this.selectedCategory.set('ALL');
    this.showSuggestions.set(false);
    this.highlightedIndex.set(-1);
    this.currentPage.set(1);
    this.loadPagedProducts(false);
    this.immediateSearch$.next('');
  }
}
