import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet } from '@angular/router';
import { NavbarComponent } from './shared/components/navbar/navbar.component';
import { SpinnerComponent } from './shared/components/spinner/spinner.component';
import { ToastComponent } from './shared/components/toast/toast.component';
import { LoadingService } from './core/services/loading.service';
import { AuthService } from './core/services/auth.service';
import { UserService } from './core/services/user.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, NavbarComponent, SpinnerComponent, ToastComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  protected readonly loading = inject(LoadingService);
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);
  private readonly userService = inject(UserService);

  isAuthPage() {
    const url = this.router.url;
    return url === '/' || url.startsWith('/login') || url.startsWith('/register');
  }

  constructor() {
    if (!this.auth.isLoggedIn()) {
      return;
    }

    this.userService.claimDailyLoginReward().subscribe({
      next: (result) => {
        const current = this.auth.currentUser();
        if (!current) return;
        this.auth.updateUser({
          ...current,
          coins: result.coins,
          lastDailyRewardAt: new Date().toISOString()
        });
      },
      error: () => {}
    });
  }
}
