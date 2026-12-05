import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { StatsColumnComponent } from './stats-column.component';

@Component({
  selector: 'app-chapter-card',
  standalone: true,
  imports: [CommonModule, StatsColumnComponent],
  template: `
    <article class="chapter-card" [class.chapter-card--highlight]="highlighted">
      <div class="chapter-card__main">
        <div class="chapter-card__eyebrow">
          <span class="chapter-card__kicker">Chapter</span>
          <span class="chapter-card__badge" *ngIf="badge">{{ badge }}</span>
        </div>

        <div class="chapter-card__copy">
          <h4>{{ chapterTitle }}</h4>
          <div class="chapter-card__meta">
            <button type="button" class="chapter-card__pill chapter-card__pill--story" (click)="storyClick.emit()">
              {{ storyTitle }}
            </button>
            <button type="button" class="chapter-card__pill chapter-card__pill--author" (click)="authorClick.emit()">
              {{ authorName }}
            </button>
          </div>
        </div>
      </div>

      <div class="chapter-card__aside">
        <div class="chapter-card__stats">
          <app-stats-column label="Price" [value]="price"></app-stats-column>
          <app-stats-column label="Unlocks" [value]="unlocks"></app-stats-column>
          <app-stats-column label="Earnings" [value]="earnings"></app-stats-column>
        </div>

        <div class="chapter-card__actions">
          <button type="button" class="chapter-card__menu-btn" aria-label="Open actions" (click)="toggleMenu($event)">
            <span></span>
            <span></span>
            <span></span>
          </button>

          <div class="chapter-card__menu" *ngIf="menuOpen" (click)="$event.stopPropagation()">
            <button type="button" (click)="onManage()">Open in Studio</button>
            <button type="button" (click)="onStory()">Open Story</button>
            <button type="button" (click)="onAuthor()">View Author</button>
          </div>
        </div>
      </div>
    </article>
  `,
  styles: [`
    :host {
      display: block;
    }

    .chapter-card {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1.75fr) minmax(280px, 1fr);
      gap: 1.5rem;
      align-items: center;
      padding: 1.25rem 1.4rem;
      border-radius: 1rem;
      border: 1px solid rgba(148, 163, 184, 0.12);
      background: rgba(15, 23, 42, 0.72);
      box-shadow: 0 18px 34px rgba(2, 6, 23, 0.14);
      transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease, background 180ms ease;
    }

    .chapter-card:hover {
      transform: translateY(-2px);
      border-color: rgba(96, 165, 250, 0.28);
      box-shadow: 0 22px 40px rgba(2, 6, 23, 0.18);
      background: rgba(15, 23, 42, 0.82);
    }

    .chapter-card--highlight {
      border-color: rgba(129, 140, 248, 0.3);
      box-shadow: 0 24px 42px rgba(79, 70, 229, 0.14);
    }

    .chapter-card__main {
      display: grid;
      gap: 0.7rem;
      min-width: 0;
    }

    .chapter-card__eyebrow {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      flex-wrap: wrap;
    }

    .chapter-card__kicker {
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #7c8aa0;
    }

    .chapter-card__badge {
      padding: 0.28rem 0.55rem;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.16);
      color: #c7d2fe;
      font-size: 0.72rem;
      font-weight: 700;
    }

    .chapter-card__copy {
      display: grid;
      gap: 0.8rem;
      min-width: 0;
    }

    .chapter-card__copy h4 {
      margin: 0;
      font-size: 1.16rem;
      font-weight: 750;
      letter-spacing: -0.03em;
      color: #f8fafc;
      line-height: 1.35;
    }

    .chapter-card__meta {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      flex-wrap: wrap;
    }

    .chapter-card__pill {
      padding: 0.48rem 0.82rem;
      border-radius: 999px;
      font-size: 0.84rem;
      font-weight: 600;
      border: 1px solid transparent;
      cursor: pointer;
      transition: transform 160ms ease, border-color 160ms ease, background 160ms ease, color 160ms ease;
    }

    .chapter-card__pill:hover {
      transform: translateY(-1px);
    }

    .chapter-card__pill--story {
      background: rgba(59, 130, 246, 0.14);
      color: #dbeafe;
    }

    .chapter-card__pill--story:hover {
      background: rgba(59, 130, 246, 0.2);
    }

    .chapter-card__pill--author {
      background: transparent;
      border-color: rgba(148, 163, 184, 0.24);
      color: #cbd5e1;
    }

    .chapter-card__pill--author:hover {
      border-color: rgba(129, 140, 248, 0.28);
      color: #e2e8f0;
    }

    .chapter-card__aside {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 1rem;
      min-width: 0;
    }

    .chapter-card__stats {
      flex: 1;
      min-width: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(72px, 1fr));
      gap: 1rem;
      align-items: center;
    }

    .chapter-card__actions {
      position: relative;
      flex-shrink: 0;
    }

    .chapter-card__menu-btn {
      width: 2.75rem;
      height: 2.75rem;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.18rem;
      border-radius: 0.9rem;
      border: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(255, 255, 255, 0.03);
      cursor: pointer;
      transition: border-color 160ms ease, background 160ms ease, transform 160ms ease;
    }

    .chapter-card__menu-btn:hover {
      border-color: rgba(96, 165, 250, 0.28);
      background: rgba(255, 255, 255, 0.06);
      transform: translateY(-1px);
    }

    .chapter-card__menu-btn span {
      width: 0.22rem;
      height: 0.22rem;
      border-radius: 999px;
      background: #cbd5e1;
    }

    .chapter-card__menu {
      position: absolute;
      top: 50%;
      right: 0;
      transform: translateY(-50%);
      min-width: 11rem;
      display: grid;
      gap: 0.2rem;
      padding: 0.35rem;
      border-radius: 0.9rem;
      border: 1px solid rgba(148, 163, 184, 0.16);
      background: rgba(15, 23, 42, 0.96);
      box-shadow: 0 18px 36px rgba(2, 6, 23, 0.24);
      z-index: 5;
    }

    .chapter-card__menu button {
      padding: 0.72rem 0.82rem;
      border: 0;
      border-radius: 0.65rem;
      background: transparent;
      color: #e2e8f0;
      text-align: left;
      cursor: pointer;
    }

    .chapter-card__menu button:hover {
      background: rgba(255, 255, 255, 0.06);
    }

    :host-context([data-theme='light']) .chapter-card {
      background: rgba(255, 255, 255, 0.92);
      border-color: rgba(148, 163, 184, 0.16);
      box-shadow: 0 18px 36px rgba(15, 23, 42, 0.08);
    }

    :host-context([data-theme='light']) .chapter-card:hover {
      background: #ffffff;
      box-shadow: 0 22px 40px rgba(15, 23, 42, 0.12);
    }

    :host-context([data-theme='light']) .chapter-card__kicker {
      color: #64748b;
    }

    :host-context([data-theme='light']) .chapter-card__badge {
      background: rgba(99, 102, 241, 0.1);
      color: #4338ca;
    }

    :host-context([data-theme='light']) .chapter-card__copy h4 {
      color: #0f172a;
    }

    :host-context([data-theme='light']) .chapter-card__pill--story {
      background: rgba(59, 130, 246, 0.12);
      color: #1d4ed8;
    }

    :host-context([data-theme='light']) .chapter-card__pill--author {
      border-color: rgba(148, 163, 184, 0.28);
      color: #475569;
    }

    :host-context([data-theme='light']) .chapter-card__menu-btn {
      background: rgba(248, 250, 252, 0.92);
    }

    :host-context([data-theme='light']) .chapter-card__menu-btn span {
      background: #475569;
    }

    :host-context([data-theme='light']) .chapter-card__menu {
      background: rgba(255, 255, 255, 0.98);
      box-shadow: 0 18px 34px rgba(15, 23, 42, 0.12);
    }

    :host-context([data-theme='light']) .chapter-card__menu button {
      color: #0f172a;
    }

    @media (max-width: 980px) {
      .chapter-card {
        grid-template-columns: 1fr;
      }

      .chapter-card__aside {
        justify-content: space-between;
      }
    }

    @media (max-width: 640px) {
      .chapter-card {
        gap: 1rem;
        padding: 1rem;
      }

      .chapter-card__aside {
        flex-direction: column;
        align-items: stretch;
      }

      .chapter-card__stats {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .chapter-card__actions {
        align-self: flex-end;
      }

      .chapter-card__menu {
        top: calc(100% + 0.5rem);
        transform: none;
      }
    }
  `]
})
export class ChapterCardComponent {
  @Input({ required: true }) chapterTitle = '';
  @Input({ required: true }) storyTitle = '';
  @Input({ required: true }) authorName = '';
  @Input({ required: true }) price = '';
  @Input({ required: true }) unlocks = '';
  @Input({ required: true }) earnings = '';
  @Input() badge = '';
  @Input() highlighted = false;

  @Output() readonly storyClick = new EventEmitter<void>();
  @Output() readonly authorClick = new EventEmitter<void>();
  @Output() readonly manageClick = new EventEmitter<void>();

  menuOpen = false;

  @HostListener('document:click')
  closeMenu(): void {
    this.menuOpen = false;
  }

  toggleMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  onStory(): void {
    this.menuOpen = false;
    this.storyClick.emit();
  }

  onAuthor(): void {
    this.menuOpen = false;
    this.authorClick.emit();
  }

  onManage(): void {
    this.menuOpen = false;
    this.manageClick.emit();
  }
}
