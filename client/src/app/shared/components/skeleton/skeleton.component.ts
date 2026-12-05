import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="skeleton-grid">
      <div class="skeleton-card" *ngFor="let _ of items"></div>
    </div>
  `,
  styleUrl: './skeleton.component.scss'
})
export class SkeletonComponent {
  readonly items = Array.from({ length: 4 });
}
