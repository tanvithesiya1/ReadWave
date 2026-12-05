import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-stats-column',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="stats-column">
      <span class="stats-column__label">{{ label }}</span>
      <strong class="stats-column__value">{{ value }}</strong>
      <span class="stats-column__meta" *ngIf="meta">{{ meta }}</span>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
    }

    .stats-column {
      display: grid;
      gap: 0.2rem;
      justify-items: end;
      text-align: right;
    }

    .stats-column__label {
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #7c8aa0;
    }

    .stats-column__value {
      font-size: 1rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #f8fafc;
    }

    .stats-column__meta {
      font-size: 0.76rem;
      color: #94a3b8;
    }

    :host-context([data-theme='light']) .stats-column__label {
      color: #64748b;
    }

    :host-context([data-theme='light']) .stats-column__value {
      color: #0f172a;
    }

    :host-context([data-theme='light']) .stats-column__meta {
      color: #64748b;
    }
  `]
})
export class StatsColumnComponent {
  @Input({ required: true }) label = '';
  @Input({ required: true }) value = '';
  @Input() meta = '';
}
