import { Injectable, computed, effect, signal } from '@angular/core';
import { CartItem } from '../models/cart.model';
import { Product } from '../models/product.model';

export interface CartActionResult {
  ok: boolean;
  message?: string;
}

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private readonly storageKey = 'smartshop_cart_v1';
  private itemsSignal = signal<CartItem[]>(this.readFromStorage());

  items = this.itemsSignal.asReadonly();

  totalCount = computed<number>(() =>
    this.itemsSignal().reduce((acc, item) => acc + item.quantity, 0),
  );

  totalAmount = computed<number>(() =>
    this.itemsSignal().reduce((acc, item) => acc + item.product.price * item.quantity, 0),
  );

  constructor() {
    effect(() => {
      localStorage.setItem(this.storageKey, JSON.stringify(this.itemsSignal()));
    });
  }

  private readFromStorage(): CartItem[] {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed
        .filter(
          (entry): entry is CartItem =>
            entry &&
            typeof entry.quantity === 'number' &&
            entry.quantity > 0 &&
            entry.product &&
            typeof entry.product.id === 'number' &&
            typeof entry.product.price === 'number',
        )
        .map((entry) => {
          const stockQuantity =
            typeof entry.product.stockQuantity === 'number' ? entry.product.stockQuantity : 0;
          const clampedQty =
            stockQuantity > 0 ? Math.min(entry.quantity, stockQuantity) : entry.quantity;
          return {
            product: { ...entry.product, stockQuantity },
            quantity: clampedQty,
          };
        });
    } catch {
      return [];
    }
  }

  addProduct(product: Product, amount = 1): CartActionResult {
    if (amount <= 0) {
      return { ok: false, message: 'Nieprawidłowa ilość produktu.' };
    }

    const stock = product.stockQuantity ?? 0;
    if (stock <= 0) {
      return { ok: false, message: 'Produkt jest obecnie niedostępny.' };
    }

    const current = this.itemsSignal();
    const existing = current.find((i) => i.product.id === product.id);
    const currentQty = existing?.quantity ?? 0;
    const targetQty = currentQty + amount;

    if (targetQty > stock) {
      return {
        ok: false,
        message: `Dostępne tylko ${stock} szt. tego produktu.`,
      };
    }

    this.itemsSignal.set(
      existing
        ? current.map((item) =>
            item.product.id === product.id
              ? { product: { ...product, stockQuantity: stock }, quantity: targetQty }
              : item,
          )
        : [...current, { product: { ...product, stockQuantity: stock }, quantity: amount }],
    );

    return { ok: true };
  }

  increment(productId: number): CartActionResult {
    const current = this.itemsSignal();
    const item = current.find((i) => i.product.id === productId);
    if (!item) {
      return { ok: false };
    }

    const stock = item.product.stockQuantity ?? 0;
    if (stock <= 0 || item.quantity + 1 > stock) {
      return {
        ok: false,
        message: `Osiągnięto maksymalny stan magazynowy (${stock} szt.).`,
      };
    }

    this.itemsSignal.set(
      current.map((entry) =>
        entry.product.id === productId ? { ...entry, quantity: entry.quantity + 1 } : entry,
      ),
    );

    return { ok: true };
  }

  decrement(productId: number): void {
    this.itemsSignal.update((current) =>
      current
        .map((item) =>
          item.product.id === productId ? { ...item, quantity: item.quantity - 1 } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }

  removeItem(productId: number): void {
    this.itemsSignal.update((current) => current.filter((item) => item.product.id !== productId));
  }

  clearCart(): void {
    this.itemsSignal.set([]);
  }

  syncWithProducts(freshProducts: Product[]): void {
    const byId = new Map(freshProducts.map((p) => [p.id, p]));

    this.itemsSignal.update((current) =>
      current
        .map((item) => {
          const fresh = byId.get(item.product.id);
          if (!fresh || (fresh.stockQuantity ?? 0) <= 0) {
            return null;
          }
          const stock = fresh.stockQuantity;
          return {
            product: { ...item.product, ...fresh, stockQuantity: stock },
            quantity: Math.min(item.quantity, stock),
          };
        })
        .filter((item): item is CartItem => item !== null),
    );
  }
}
