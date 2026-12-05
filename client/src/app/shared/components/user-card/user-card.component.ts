import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Story, User } from '../../../core/models/types';
import { environment } from '../../../../environments';

@Component({
  selector: 'app-user-card',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="user-card" [class.expanded]="storiesExpanded">
      <div class="user-card__avatar" [class.has-photo]="!!photoUrl">
        <img *ngIf="photoUrl" [src]="photoUrl" [alt]="user.name" />
        <span *ngIf="!photoUrl">{{ initials }}</span>
      </div>
      <div class="user-card__info">
        <div class="user-card__topline">
          <a class="user-card__name-link" [routerLink]="authorLink">{{ user.name }}</a>
          <span class="role-badge" [class.admin]="displayRole === 'Admin'" [class.writer]="displayRole === 'Writer'">
            {{ displayRole }}
          </span>
        </div>
        <p class="user-card__email">{{ user.email }}</p>
        <div class="user-card__meta">
          <span>{{ storyCount }} stor{{ storyCount === 1 ? 'y' : 'ies' }}</span>
          <span>{{ displayRole === 'Reader' ? 'Reading only' : 'Publishing access' }}</span>
        </div>

        <div class="user-card__actions" *ngIf="stories.length">
          <button class="story-toggle" type="button" (click)="toggleStories()">
            {{ storiesExpanded ? 'Hide stories' : 'View stories' }}
          </button>
        </div>

        <div class="user-card__stories-grid" *ngIf="stories.length && storiesExpanded">
          <article class="story-preview-card" *ngFor="let story of stories">
            <a class="story-preview-card__cover-link" [routerLink]="storyLink(story)" [attr.aria-label]="'Open ' + story.title">
              <div class="story-preview-card__cover" [style.background-image]="coverBackground(story)"></div>
            </a>
            <div class="story-preview-card__body">
              <span class="story-preview-card__type">{{ storyTypeLabel(story) }}</span>
              <h4><a class="story-preview-card__title-link" [routerLink]="storyLink(story)">{{ story.title }}</a></h4>
              <p>{{ story.description || 'No description available.' }}</p>
            </div>
          </article>
        </div>

        <p class="no-stories" *ngIf="!stories.length">No stories published</p>
      </div>
    </div>
  `,
  styleUrl: './user-card.component.scss'
})
export class UserCardComponent {
  @Input({ required: true }) user!: User;
  @Input() stories: Story[] = [];

  storiesExpanded = false;

  get displayRole(): 'Admin' | 'Writer' | 'Reader' {
    if (this.user.role === 'admin') {
      return 'Admin';
    }
    return this.stories.length > 0 ? 'Writer' : 'Reader';
  }

  get photoUrl(): string {
    const photo = this.user.photo || '';
    if (!photo) {
      return '';
    }
    return photo.startsWith('http') ? photo : `${environment.fileUrl}${photo}`;
  }

  get initials(): string {
    return this.user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('') || 'U';
  }

  get storyCount(): number {
    return this.stories.length;
  }

  get authorLink(): string[] {
    return ['/authors', this.user.name];
  }

  toggleStories(): void {
    this.storiesExpanded = !this.storiesExpanded;
  }

  storyLink(story: Story): string[] {
    return ['/stories', story._id];
  }

  storyTypeLabel(story: Story): string {
    if (story.type === 'audio') return 'Audio';
    if (story.type === 'chat') return 'Chat Story';
    return 'Novel';
  }

  coverBackground(story: Story): string {
    const cover = this.coverUrl(story);
    const fallback = this.fallbackCover(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (!cover) return wrap(fallback);
    return `${wrap(cover)}, ${wrap(fallback)}`;
  }

  private coverUrl(story: Story): string {
    const raw = (story.coverImage || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') return '';
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  private fallbackCover(story: Story): string {
    const seed = story.title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return `/assets/covers/cover-${(seed % 8) + 1}.svg`;
  }
}
