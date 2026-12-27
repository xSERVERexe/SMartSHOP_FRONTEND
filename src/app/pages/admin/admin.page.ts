import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProductService } from '../../services/product.service';
import { CategoryService } from '../../services/category.service';
import { AdminUser, UpdateUserRequest, UserRole, UserService } from '../../services/user.service';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import { CreateProductRequest, Product } from '../../models/product.model';
import { Category } from '../../models/category.model';
import { PlnCurrencyPipe } from '../../pipes/pln-currency.pipe';

export type AdminSection = 'users' | 'products' | 'categories';

@Component({
  selector: 'app-admin-page',
  imports: [ReactiveFormsModule, PlnCurrencyPipe, DatePipe],
  templateUrl: './admin.page.html',
})
export class AdminPage implements OnInit {
  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  private userService = inject(UserService);
  private cartService = inject(CartService);
  private authService = inject(AuthService);
  private fb = inject(FormBuilder);

  activeSection = signal<AdminSection>('users');

  users = signal<AdminUser[]>([]);
  products = signal<Product[]>([]);
  categories = signal<Category[]>([]);

  isLoading = signal<boolean>(true);
  errorMsg = signal<string | null>(null);

  readonly userPageSize = 6;
  userPage = signal<number>(1);
  editingUserId = signal<number | null>(null);
  updatingUserId = signal<number | null>(null);
  deletingUserId = signal<number | null>(null);
  isSavingUser = signal<boolean>(false);
  userError = signal<string | null>(null);

  readonly productPageSize = 6;
  productPage = signal<number>(1);
  editingProductId = signal<number | null>(null);
  deletingProductId = signal<number | null>(null);
  isSavingProduct = signal<boolean>(false);
  productError = signal<string | null>(null);

  readonly categoryPageSize = 6;
  categoryPage = signal<number>(1);
  editingCategoryId = signal<number | null>(null);
  deletingCategoryId = signal<number | null>(null);
  isSavingCategory = signal<boolean>(false);
  categoryError = signal<string | null>(null);

  userForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    role: ['User' as UserRole, [Validators.required]],
    password: ['', [Validators.minLength(6), Validators.maxLength(150)]],
  });

  productForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(500)]],
    price: [0, [Validators.required, Validators.min(0.01), Validators.max(1000000)]],
    stockQuantity: [0, [Validators.required, Validators.min(0), Validators.max(100000)]],
    categoryId: [0, [Validators.required, Validators.min(1)]],
  });

  categoryForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
  });

  userTotalPages = computed<number>(() => {
    return Math.max(1, Math.ceil(this.users().length / this.userPageSize));
  });

  userPageNumbers = computed<number[]>(() => {
    return Array.from({ length: this.userTotalPages() }, (_, idx) => idx + 1);
  });

  pagedUsers = computed<AdminUser[]>(() => {
    const safePage = Math.min(Math.max(1, this.userPage()), this.userTotalPages());
    const start = (safePage - 1) * this.userPageSize;
    return this.users().slice(start, start + this.userPageSize);
  });

  productTotalPages = computed<number>(() => {
    return Math.max(1, Math.ceil(this.products().length / this.productPageSize));
  });

  productPageNumbers = computed<number[]>(() => {
    return Array.from({ length: this.productTotalPages() }, (_, idx) => idx + 1);
  });

  pagedProducts = computed<Product[]>(() => {
    const safePage = Math.min(Math.max(1, this.productPage()), this.productTotalPages());
    const start = (safePage - 1) * this.productPageSize;
    return this.products().slice(start, start + this.productPageSize);
  });

  categoryTotalPages = computed<number>(() => {
    return Math.max(1, Math.ceil(this.categories().length / this.categoryPageSize));
  });

  categoryPageNumbers = computed<number[]>(() => {
    return Array.from({ length: this.categoryTotalPages() }, (_, idx) => idx + 1);
  });

  pagedCategories = computed<Category[]>(() => {
    const safePage = Math.min(Math.max(1, this.categoryPage()), this.categoryTotalPages());
    const start = (safePage - 1) * this.categoryPageSize;
    return this.categories().slice(start, start + this.categoryPageSize);
  });

  constructor() {
    effect(() => {
      const maxUser = this.userTotalPages();
      if (this.userPage() > maxUser) {
        this.userPage.set(maxUser);
      }
    });

    effect(() => {
      const maxProd = this.productTotalPages();
      if (this.productPage() > maxProd) {
        this.productPage.set(maxProd);
      }
    });

    effect(() => {
      const maxCat = this.categoryTotalPages();
      if (this.categoryPage() > maxCat) {
        this.categoryPage.set(maxCat);
      }
    });
  }

  ngOnInit(): void {
    this.reloadAll();
  }

  selectSection(section: AdminSection): void {
    this.activeSection.set(section);
  }

  private notify(message: string): void {
    window.dispatchEvent(new CustomEvent<string>('smartshop:notice', { detail: message }));
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 401) {
        return 'Brak autoryzacji (401). Zaloguj się ponownie.';
      }
      if (err.status === 403) {
        return 'Brak uprawnień administratora (403).';
      }
      if (typeof err.error === 'string' && err.error.trim().length > 0) {
        return err.error;
      }
      if (err.error?.message) {
        return String(err.error.message);
      }
      if (err.error?.errors) {
        const firstKey = Object.keys(err.error.errors)[0];
        const firstMsg = firstKey ? err.error.errors[firstKey]?.[0] : null;
        if (firstMsg) {
          return String(firstMsg);
        }
      }
      if (err.error?.title) {
        return String(err.error.title);
      }
    }
    return fallback;
  }

  reloadAll(): void {
    this.isLoading.set(true);
    this.errorMsg.set(null);
    this.userError.set(null);

    this.userService.getUsers().subscribe({
      next: (list) => this.users.set(list),
      error: (err: unknown) => {
        this.userError.set(this.extractErrorMessage(err, 'Nie udało się pobrać użytkowników.'));
      },
    });

    this.categoryService.getCategories().subscribe({
      next: (cats) => {
        this.categories.set(cats);
        if (cats.length > 0 && this.productForm.controls.categoryId.value === 0) {
          this.productForm.controls.categoryId.setValue(cats[0].id);
        }
      },
      error: () => {},
    });

    this.productService.getProducts().subscribe({
      next: (prods) => {
        this.products.set(prods);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMsg.set('Nie udało się pobrać danych panelu.');
        this.isLoading.set(false);
      },
    });
  }

  startEditUser(user: AdminUser): void {
    this.userError.set(null);
    this.editingUserId.set(user.id);
    const normalizedRole: UserRole = user.role === 'Admin' ? 'Admin' : 'User';
    this.userForm.reset({
      email: user.email,
      role: normalizedRole,
      password: '',
    });
  }

  resetUserForm(): void {
    this.editingUserId.set(null);
    this.userError.set(null);
    this.userForm.reset({
      email: '',
      role: 'User',
      password: '',
    });
  }

  submitUser(): void {
    this.userError.set(null);
    const editingId = this.editingUserId();
    if (editingId === null) {
      return;
    }

    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.userError.set(
        'Sprawdź poprawność danych (e-mail, rola, opcjonalne hasło min. 6 znaków).',
      );
      return;
    }

    const raw = this.userForm.getRawValue();
    const payload: UpdateUserRequest = {
      email: raw.email.trim(),
      role: raw.role,
      password: raw.password.trim() ? raw.password : undefined,
    };

    this.isSavingUser.set(true);
    this.userService.updateUser(editingId, payload).subscribe({
      next: (updated) => {
        this.isSavingUser.set(false);
        this.resetUserForm();
        this.users.update((list) => list.map((u) => (u.id === editingId ? updated : u)));
        this.notify(`Zaktualizowano użytkownika: ${updated.email}`);
      },
      error: (err: unknown) => {
        this.isSavingUser.set(false);
        this.userError.set(
          this.extractErrorMessage(err, 'Nie udało się zaktualizować użytkownika.'),
        );
      },
    });
  }

  toggleUserRole(user: AdminUser): void {
    const nextRole: UserRole = user.role === 'Admin' ? 'User' : 'Admin';
    this.updatingUserId.set(user.id);
    this.userError.set(null);

    this.userService.updateUserRole(user.id, nextRole).subscribe({
      next: (updated) => {
        this.updatingUserId.set(null);
        this.users.update((list) =>
          list.map((u) => (u.id === user.id ? { ...u, role: updated?.role ?? nextRole } : u)),
        );
        if (this.editingUserId() === user.id) {
          this.userForm.controls.role.setValue(nextRole);
        }
        this.notify(`Zmieniono rolę użytkownika ${user.email} na ${nextRole}`);
      },
      error: (err: unknown) => {
        this.updatingUserId.set(null);
        this.userError.set(
          this.extractErrorMessage(err, 'Nie udało się zmienić roli użytkownika.'),
        );
      },
    });
  }

  deleteUser(user: AdminUser): void {
    if (user.email.toLowerCase() === (this.authService.userEmail() ?? '').toLowerCase()) {
      this.userError.set('Nie możesz usunąć aktualnie zalogowanego konta.');
      return;
    }

    if (!window.confirm(`Usunąć konto użytkownika "${user.email}"?`)) {
      return;
    }

    this.deletingUserId.set(user.id);
    this.userError.set(null);

    this.userService.deleteUser(user.id).subscribe({
      next: () => {
        this.deletingUserId.set(null);
        if (this.editingUserId() === user.id) {
          this.resetUserForm();
        }
        this.users.update((list) => list.filter((u) => u.id !== user.id));
        this.notify(`Usunięto użytkownika: ${user.email}`);
      },
      error: (err: unknown) => {
        this.deletingUserId.set(null);
        this.userError.set(this.extractErrorMessage(err, 'Nie udało się usunąć użytkownika.'));
      },
    });
  }

  goToUserPage(page: number): void {
    this.userPage.set(Math.min(Math.max(1, page), this.userTotalPages()));
  }

  goToProductPage(page: number): void {
    this.productPage.set(Math.min(Math.max(1, page), this.productTotalPages()));
  }

  goToCategoryPage(page: number): void {
    this.categoryPage.set(Math.min(Math.max(1, page), this.categoryTotalPages()));
  }

  startEditCategory(category: Category): void {
    this.categoryError.set(null);
    this.editingCategoryId.set(category.id);
    this.categoryForm.reset({ name: category.name });
  }

  resetCategoryForm(): void {
    this.editingCategoryId.set(null);
    this.categoryError.set(null);
    this.categoryForm.reset({ name: '' });
  }

  submitCategory(): void {
    this.categoryError.set(null);
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      this.categoryError.set('Podaj poprawną nazwę kategorii.');
      return;
    }

    const name = this.categoryForm.controls.name.getRawValue().trim();
    if (!name) {
      this.categoryError.set('Nazwa kategorii nie może być pusta.');
      return;
    }

    this.isSavingCategory.set(true);
    const editingId = this.editingCategoryId();
    const req$ =
      editingId !== null
        ? this.categoryService.updateCategory(editingId, name)
        : this.categoryService.createCategory(name);

    req$.subscribe({
      next: (saved) => {
        this.isSavingCategory.set(false);
        this.resetCategoryForm();
        this.notify(
          editingId !== null
            ? `Zaktualizowano kategorię: ${saved.name}`
            : `Dodano kategorię: ${saved.name}`,
        );
        this.reloadAll();
      },
      error: (err: unknown) => {
        this.isSavingCategory.set(false);
        this.categoryError.set(this.extractErrorMessage(err, 'Nie udało się zapisać kategorii.'));
      },
    });
  }

  deleteCategory(category: Category): void {
    if (!window.confirm(`Usunąć kategorię "${category.name}"?`)) {
      return;
    }

    this.deletingCategoryId.set(category.id);
    this.categoryService.deleteCategory(category.id).subscribe({
      next: () => {
        this.deletingCategoryId.set(null);
        if (this.editingCategoryId() === category.id) {
          this.resetCategoryForm();
        }
        this.categories.update((list) => list.filter((c) => c.id !== category.id));
        this.notify(`Usunięto kategorię: ${category.name}`);
      },
      error: (err: unknown) => {
        this.deletingCategoryId.set(null);
        this.categoryError.set(this.extractErrorMessage(err, 'Nie udało się usunąć kategorii.'));
      },
    });
  }

  startEditProduct(product: Product): void {
    this.productError.set(null);
    this.editingProductId.set(product.id);
    const matched = this.categories().find((c) => c.name === product.categoryName);
    this.productForm.reset({
      name: product.name,
      description: product.description ?? '',
      price: product.price,
      stockQuantity: product.stockQuantity ?? 0,
      categoryId: matched?.id ?? this.categories()[0]?.id ?? 0,
    });
  }

  resetProductForm(): void {
    this.editingProductId.set(null);
    this.productError.set(null);
    this.productForm.reset({
      name: '',
      description: '',
      price: 0,
      stockQuantity: 0,
      categoryId: this.categories()[0]?.id ?? 0,
    });
  }

  submitProduct(): void {
    this.productError.set(null);
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      this.productError.set('Sprawdź poprawność pól (cena > 0, stan >= 0, kategoria).');
      return;
    }

    const raw = this.productForm.getRawValue();
    const payload: CreateProductRequest = {
      name: raw.name.trim(),
      description: raw.description.trim(),
      price: Number(raw.price),
      stockQuantity: Math.max(0, Math.floor(Number(raw.stockQuantity))),
      categoryId: Number(raw.categoryId),
    };

    this.isSavingProduct.set(true);
    const editingId = this.editingProductId();
    const req$ =
      editingId !== null
        ? this.productService.updateProduct(editingId, payload)
        : this.productService.createProduct(payload);

    req$.subscribe({
      next: (saved) => {
        this.isSavingProduct.set(false);
        this.resetProductForm();
        this.notify(
          editingId !== null
            ? `Zaktualizowano produkt: ${saved.name}`
            : `Dodano produkt: ${saved.name}`,
        );
        this.reloadAll();
      },
      error: (err: unknown) => {
        this.isSavingProduct.set(false);
        this.productError.set(this.extractErrorMessage(err, 'Nie udało się zapisać produktu.'));
      },
    });
  }

  deleteProduct(product: Product): void {
    if (!window.confirm(`Usunąć produkt "${product.name}"?`)) {
      return;
    }

    this.deletingProductId.set(product.id);
    this.productService.deleteProduct(product.id).subscribe({
      next: () => {
        this.deletingProductId.set(null);
        this.cartService.removeItem(product.id);
        this.products.update((list) => list.filter((p) => p.id !== product.id));
        this.notify(`Usunięto produkt: ${product.name}`);
      },
      error: (err: unknown) => {
        this.deletingProductId.set(null);
        this.productError.set(this.extractErrorMessage(err, 'Nie udało się usunąć produktu.'));
      },
    });
  }
}
