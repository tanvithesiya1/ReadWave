import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { Story } from '../../../core/models/types';
import { environment } from '../../../../environments';

@Component({
  selector: 'app-story-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <article class="story-card" [class.story-card--row]="layout === 'row'" (click)="select.emit(story)">
      <ng-container *ngIf="layout !== 'row'; else rowLayout">
        <div class="story-card__cover story-card__cover--default" [style.background-image]="coverBg">
          <button
            *ngIf="showActions"
            type="button"
            class="story-card__menu-trigger"
            aria-label="Open story actions"
            (click)="toggleMenu($event)"
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <span class="story-card__badge">{{ typeLabel }}</span>
          <div class="story-card__menu" *ngIf="menuOpen" (click)="$event.stopPropagation()">
            <button type="button" (click)="onManage()">Manage</button>
            <button type="button" class="is-danger" (click)="onRemove()">Delete</button>
          </div>
        </div>

        <div class="story-card__body story-card__body--default">
          <span class="story-card__eyebrow">{{ story.genre || typeLabel }}</span>
          <h4 class="story-card__title">{{ story.title }}</h4>
          <p class="story-card__author">{{ story.author }}</p>

          <div class="story-card__stats story-card__stats--default" *ngIf="showStats">
            <span>{{ story.views || 0 }} reads</span>
            <span>{{ totalLikes }} likes</span>
          </div>
        </div>
      </ng-container>

      <ng-template #rowLayout>
        <div class="story-card__cover" [style.background-image]="coverBg">
          <div class="story-card__cover-scrim"></div>
          <div class="story-card__cover-top">
            <span class="story-card__type">{{ typeLabel }}</span>
            <span class="story-card__status">{{ statusLabel }}</span>
          </div>
        </div>

        <div class="story-card__body">
          <div class="story-card__header">
            <div class="story-card__title-block">
              <h4 class="story-card__title">{{ story.title }}</h4>
              <p class="story-card__subtitle">{{ chapterCountLabel }}</p>
            </div>
            <span class="story-card__genre">{{ story.genre || 'Story' }}</span>
          </div>

          <p class="story-card__description">{{ descriptionPreview }}</p>

          <div class="story-card__stats" *ngIf="showStats">
            <span class="story-card__stat">
              <strong>{{ story.views || 0 }}</strong>
              <small>Views</small>
            </span>
            <span class="story-card__stat">
              <strong>{{ totalLikes }}</strong>
              <small>Likes</small>
            </span>
            <span class="story-card__stat">
              <strong>{{ story.commentCount || 0 }}</strong>
              <small>Comments</small>
            </span>
          </div>

          <div class="story-card__footer">
            <span class="story-card__date">{{ createdLabel }}</span>

            <div class="story-card__actions" *ngIf="showActions" (click)="$event.stopPropagation()">
              <button class="story-card__action story-card__action--ghost" (click)="manage.emit(story)">Manage</button>
              <button class="story-card__action story-card__action--danger" (click)="remove.emit(story)">Delete</button>
            </div>
          </div>
        </div>
      </ng-template>
    </article>
  `,
  styleUrl: './story-card.component.scss'
})
export class StoryCardComponent {
  @Input({ required: true }) story!: Story;
  @Input() showStats = false;
  @Input() showActions = false;
  @Input() layout: 'default' | 'row' = 'default';
  @Output() select = new EventEmitter<Story>();
  @Output() manage = new EventEmitter<Story>();
  @Output() remove = new EventEmitter<Story>();
  menuOpen = false;

  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  get totalLikes(): number {
    return (this.story.likes?.length ?? 0) + (this.story.chapterLikeCount ?? 0);
  }

  get typeLabel(): string {
    if (this.story.type === 'audio') return 'Audio';
    if (this.story.type === 'chat') return 'Chat';
    return 'Novel';
  }

  get statusLabel(): string {
    return this.story.status === 'completed' ? 'Completed' : 'Ongoing';
  }

  get chapterCountLabel(): string {
    const count = this.story.chapters?.length || 0;
    const unit = this.story.type === 'audio' ? 'episodes' : 'chapters';
    return `${count} ${unit}`;
  }

  get descriptionPreview(): string {
    const text = (this.story.description || '').trim();
    if (!text) return 'Open this story to continue editing chapters, structure, and publishing details.';
    return text.length > 120 ? `${text.slice(0, 117)}...` : text;
  }

  get createdLabel(): string {
    const raw = this.story.createdAt;
    const date = raw ? new Date(raw) : null;
    if (!date || Number.isNaN(date.getTime())) return 'Recently updated';
    return `Created ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.menuOpen = false;
  }

  toggleMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  onManage(): void {
    this.menuOpen = false;
    this.manage.emit(this.story);
  }

  onRemove(): void {
    this.menuOpen = false;
    this.remove.emit(this.story);
  }

  get coverBg(): string {
    const raw = (this.story.coverImage || '').trim();
    let url = '';
    if (raw && raw !== 'undefined' && raw !== 'null') {
      url = raw.startsWith('http') ? raw : `${environment.fileUrl}${raw.startsWith('/') ? raw : '/' + raw}`;
    }
    if (!url) {
      const seed = this.story.title.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
      url = this.defaultCovers[seed % this.defaultCovers.length];
    }
    return `url("${url}")`;
  }
}
