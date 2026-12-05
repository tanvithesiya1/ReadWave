import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LoadingService } from '../../core/services/loading.service';
import { ToastService } from '../../core/services/toast.service';
import { readwaveEmailValidator } from '../../core/validators/readwave-email.validator';

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './auth.component.scss'
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly loading = inject(LoadingService);
  private readonly toast = inject(ToastService);
  private photo: File | null = null;
  photoPreview = '';

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email, readwaveEmailValidator()]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.photo = input.files?.[0] || null;
    this.photoPreview = this.photo ? URL.createObjectURL(this.photo) : '';
  }

  initials(): string {
    const name = String(this.form.controls.name.value ?? '').trim();
    if (!name) return 'YP';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'YP';
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const fd = new FormData();
    const { name, email, password } = this.form.getRawValue();
    fd.append('name', name ?? '');
    fd.append('email', email ?? '');
    fd.append('password', password ?? '');
    if (this.photo) fd.append('photo', this.photo);

    this.loading.show();
    this.auth.register(fd).subscribe({
      next: () => {
        this.toast.push('Account created successfully', 'success');
        this.loading.hide();
        this.router.navigate(['/discover']);
      },
      error: (err) => {
        this.toast.push(err.error?.message || 'Registration failed', 'error');
        this.loading.hide();
      }
    });
  }
}
