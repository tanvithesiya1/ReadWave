import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="not-found">
      <div class="not-found__content">
        <span class="not-found__code">404</span>
        <h1 class="not-found__title">Page not found</h1>
        <p class="not-found__sub">The page you're looking for doesn't exist or has been moved.</p>
        <a routerLink="/" class="not-found__btn">Go Home</a>
      </div>
    </div>
  `,
  styles: [`
    .not-found {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #060a18;
      text-align: center;
    }
    .not-found__content { display: flex; flex-direction: column; align-items: center; gap: 1rem; }
    .not-found__code { font-size: 7rem; font-weight: 800; color: #7c6af7; line-height: 1; }
    .not-found__title { font-size: 1.8rem; color: #e8eaf6; margin: 0; }
    .not-found__sub { color: #8892b0; margin: 0; }
    .not-found__btn {
      margin-top: 1rem;
      padding: 0.75rem 2rem;
      background: #7c6af7;
      color: #fff;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 600;
      transition: opacity 0.2s;
    }
    .not-found__btn:hover { opacity: 0.85; }
  `]
})
export class NotFoundComponent {}
