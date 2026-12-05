import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { Observable } from 'rxjs';
import { environment } from '../../../environments';
import { User } from '../models/types';

interface AuthResponse {
  token: string;
  user: User;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = `${environment.apiUrl}/auth`;
  readonly currentUser = signal<User | null>(this.readStoredUser());
  readonly coinDelta = signal<number>(0);
  readonly isLoggedIn = computed(() => !!this.currentUser());
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');

  constructor(private readonly http: HttpClient) {}

  register(payload: FormData): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/register`, payload).pipe(
      tap((res) => this.persistSession(res))
    );
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, { email, password }).pipe(
      tap((res) => this.persistSession(res))
    );
  }

  logout(): void {
    sessionStorage.removeItem('readwave_token');
    sessionStorage.removeItem('readwave_user');
    this.currentUser.set(null);
    this.http.post(`${this.apiUrl}/logout`, {}).subscribe();
  }

  token(): string | null {
    return sessionStorage.getItem('readwave_token');
  }

  updateUser(user: User): void {
    const previousCoins = this.currentUser()?.coins ?? null;
    this.currentUser.set(user);
    sessionStorage.setItem('readwave_user', JSON.stringify(user));
    if (previousCoins !== null && typeof user.coins === 'number' && previousCoins !== user.coins) {
      this.coinDelta.set(user.coins - previousCoins);
      setTimeout(() => this.coinDelta.set(0), 2200);
    }
  }

  private persistSession(res: AuthResponse): void {
    sessionStorage.setItem('readwave_token', res.token);
    sessionStorage.setItem('readwave_user', JSON.stringify(res.user));
    this.currentUser.set(res.user);
  }

  private readStoredUser(): User | null {
    const raw = sessionStorage.getItem('readwave_user');
    return raw ? (JSON.parse(raw) as User) : null;
  }
}
