import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export type UserRole = 'Admin' | 'User';

export interface AdminUser {
  id: number;
  email: string;
  role: string;
  createdAt: string;
}

export interface UpdateUserRequest {
  email: string;
  role: UserRole;
  password?: string;
}

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private http = inject(HttpClient);
  private readonly apiUrl = '/api/users';

  getUsers(): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(this.apiUrl);
  }

  updateUser(id: number, payload: UpdateUserRequest): Observable<AdminUser> {
    return this.http.put<AdminUser>(`${this.apiUrl}/${id}`, payload);
  }

  updateUserRole(id: number, role: UserRole): Observable<AdminUser> {
    return this.http.put<AdminUser>(`${this.apiUrl}/${id}/role`, { role });
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
