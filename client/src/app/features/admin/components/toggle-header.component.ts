import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface ToggleHeaderOption {
  label: string;
  value: string;
  description?: string;
}

@Component({
  selector: 'app-toggle-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toggle-header" role="tablist" [attr.aria-label]="ariaLabel">
      <button
        *ngFor="let option of options"
        type="button"
        class="toggle-header__option"
        [class.is-active]="option.value === value"
        [attr.aria-selected]="option.value === value"
        (click)="select(option.value)"
      >
        <span class="toggle-header__label">{{ option.label }}</span>
        <span class="toggle-header__description" *ngIf="option.description">{{ option.description }}</span>
      </button>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      max-width: 520px;
      margin: 0 auto;
    }

    .toggle-header {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.5rem;
      padding: 0.5rem;
      border-radius: 1rem;
      border: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(15, 23, 42, 0.74);
      box-shadow: 0 18px 40px rgba(2, 6, 23, 0.14);
      backdrop-filter: blur(18px);
    }

    .toggle-header__option {
      min-width: 0;
      display: grid;
      gap: 0.18rem;
      justify-items: center;
      padding: 0.9rem 1rem;
      border-radius: 0.85rem;
      border: 1px solid transparent;
      background: transparent;
      color: #94a3b8;
      cursor: pointer;
      transition: transform 180ms ease, background 180ms ease, border-color 180ms ease, box-shadow 180ms ease, color 180ms ease;
    }

    .toggle-header__option:hover {
      color: #e2e8f0;
      background: rgba(255, 255, 255, 0.03);
    }

    .toggle-header__option.is-active {
      color: #eff6ff;
      background: linear-gradient(135deg, rgba(59, 130, 246, 0.2), rgba(99, 102, 241, 0.14));
      border-color: rgba(96, 165, 250, 0.32);
      box-shadow: 0 12px 24px rgba(37, 99, 235, 0.16);
      transform: translateY(-1px);
    }

    .toggle-header__label {
      font-size: 0.95rem;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .toggle-header__description {
      font-size: 0.76rem;
      color: inherit;
      opacity: 0.74;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :host-context([data-theme='light']) .toggle-header {
      background: rgba(255, 255, 255, 0.92);
      border-color: rgba(148, 163, 184, 0.22);
      box-shadow: 0 18px 36px rgba(15, 23, 42, 0.08);
    }

    :host-context([data-theme='light']) .toggle-header__option {
      color: #64748b;
    }

    :host-context([data-theme='light']) .toggle-header__option:hover {
      color: #0f172a;
      background: rgba(148, 163, 184, 0.08);
    }

    :host-context([data-theme='light']) .toggle-header__option.is-active {
      color: #0f172a;
      background: linear-gradient(135deg, rgba(96, 165, 250, 0.24), rgba(129, 140, 248, 0.16));
      border-color: rgba(96, 165, 250, 0.28);
      box-shadow: 0 14px 28px rgba(59, 130, 246, 0.12);
    }
  `]
})
export class ToggleHeaderComponent {
  @Input() options: ToggleHeaderOption[] = [];
  @Input() value = '';
  @Input() ariaLabel = 'View switcher';
  @Output() readonly valueChange = new EventEmitter<string>();

  select(value: string): void {
    if (value === this.value) return;
    this.valueChange.emit(value);
  }
}
