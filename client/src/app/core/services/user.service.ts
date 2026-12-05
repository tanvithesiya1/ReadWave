import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments';
import { CreatorStats, TransactionActivity, User, UserListItem } from '../models/types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly apiUrl = `${environment.apiUrl}/users`;

  constructor(private readonly http: HttpClient) {}

  me(): Observable<User> {
    return this.http.get<ApiResponse<User>>(`${this.apiUrl}/me`).pipe(map((res) => res.data));
  }

  getRecentActivity(): Observable<TransactionActivity[]> {
    return this.http.get<ApiResponse<TransactionActivity[]>>(`${this.apiUrl}/activity`).pipe(map((res) => res.data));
  }

  getCreatorStats(): Observable<CreatorStats> {
    return this.http.get<ApiResponse<CreatorStats>>(`${this.apiUrl}/creator-stats`).pipe(map((res) => res.data));
  }

  updateMe(payload: FormData): Observable<User> {
    return this.http.put<ApiResponse<User>>(`${this.apiUrl}/me`, payload).pipe(map((res) => res.data));
  }

  deleteMe(currentPassword: string): Observable<{ message: string }> {
    return this.http
      .request<ApiResponse<null>>('DELETE', `${this.apiUrl}/me`, { body: { currentPassword } })
      .pipe(map((res) => ({ message: res.message || 'Account deleted' })));
  }

  getUsers(): Observable<User[]> {
    return this.http.get<ApiResponse<User[]>>(this.apiUrl).pipe(map((res) => res.data));
  }

  getPublicUser(id: string): Observable<User> {
    return this.http.get<ApiResponse<User>>(`${this.apiUrl}/public/${id}`).pipe(map((res) => res.data));
  }

  getPublicUserByName(name: string): Observable<User> {
    return this.http.get<ApiResponse<User>>(`${this.apiUrl}/public/by-name/${encodeURIComponent(name)}`).pipe(map((res) => res.data));
  }

  lookupUsers(ids: string[]): Observable<UserListItem[]> {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (!uniqueIds.length) {
      return of([]);
    }

    const query = encodeURIComponent(uniqueIds.join(','));
    return this.http
      .get<ApiResponse<UserListItem[]>>(`${this.apiUrl}/lookup?ids=${query}`)
      .pipe(map((res) => res.data));
  }

  followUser(id: string): Observable<{
    following: boolean;
    currentUser: User;
    targetUser: User;
  }> {
    return this.http
      .post<ApiResponse<{ following: boolean; currentUser: User; targetUser: User }>>(`${this.apiUrl}/follow/${id}`, {})
      .pipe(map((res) => res.data));
  }

  claimDailyLoginReward(): Observable<{ claimed: boolean; coins: number; reward?: number; message?: string }> {
    return this.http
      .post<ApiResponse<{ claimed: boolean; coins: number; reward?: number; message?: string }>>(
        `${this.apiUrl}/daily-login`,
        {}
      )
      .pipe(map((res) => res.data));
  }

  deleteUser(id: string): Observable<{ message: string }> {
    return this.http
      .delete<ApiResponse<null>>(`${this.apiUrl}/${id}`)
      .pipe(map((res) => ({ message: res.message || 'User deleted' })));
  }
}
