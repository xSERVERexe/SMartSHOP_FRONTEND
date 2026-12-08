import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CreateProductRequest, Product } from '../models/product.model';

export interface ProductSearchResponse {
  originalQuery: string;
  correctedQuery: string | null;
  usedAi: boolean;
  items: Product[];
}

export interface PagedResult<T> {
  total: number;
  count: number;
  offset: number;
  limit: number;
  items: T[];
}

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private http = inject(HttpClient);
  private readonly apiUrl = '/api/products';

  getProducts(): Observable<Product[]> {
    return this.http.get<Product[]>(this.apiUrl);
  }

  getPagedProducts(options?: {
    limit?: number;
    offset?: number;
    q?: string;
    category?: string;
  }): Observable<PagedResult<Product>> {
    let params = new HttpParams();

    if (options?.limit !== undefined) {
      params = params.set('limit', String(options.limit));
    }
    if (options?.offset !== undefined) {
      params = params.set('offset', String(options.offset));
    }
    if (options?.q && options.q.trim()) {
      params = params.set('q', options.q.trim());
    }
    if (options?.category && options.category.trim() && options.category !== 'ALL') {
      params = params.set('category', options.category.trim());
    }

    return this.http.get<PagedResult<Product>>(`${this.apiUrl}/paged`, { params });
  }

  searchProducts(query: string): Observable<ProductSearchResponse> {
    const trimmed = query.trim();
    const params = new HttpParams().set('q', trimmed);
    return this.http.get<ProductSearchResponse>(`${this.apiUrl}/search`, { params });
  }

  createProduct(payload: CreateProductRequest): Observable<Product> {
    return this.http.post<Product>(this.apiUrl, payload);
  }

  updateProduct(id: number, payload: CreateProductRequest): Observable<Product> {
    return this.http.put<Product>(`${this.apiUrl}/${id}`, payload);
  }

  deleteProduct(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
