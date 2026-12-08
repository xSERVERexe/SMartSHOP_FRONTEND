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

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private http = inject(HttpClient);
  private readonly apiUrl = '/api/products';

  getProducts(): Observable<Product[]> {
    return this.http.get<Product[]>(this.apiUrl);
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
