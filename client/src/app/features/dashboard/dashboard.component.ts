import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { StoryService } from '../../core/services/story.service';
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';
import { Story, ReadingHistory } from '../../core/models/types';
import { LoadingService } from '../../core/services/loading.service';
import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { environment } from '../../../environments';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SkeletonComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent {
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  readonly auth = inject(AuthService);
  readonly loading = inject(LoadingService);

  stories: Story[] = [];
  trending: Story[] = [];
  continueReading: Story[] = [];
  recommended: Story[] = [];
  searchQuery = '';
  searchResults: Story[] = [];
  isSearching = false;
  private readingHistory: ReadingHistory[] = [];
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  constructor() {
    this.fetchStories();
  }

  fetchStories(): void {
    this.loading.show();
    this.storyService.getStories({ limit: 100 }).subscribe({
      next: (stories) => {
        const published = stories.filter((s) => (s.chapters?.length || 0) > 0);
        this.stories = published;
        this.trending = [...published]
          .sort((a, b) => {
            const score = (s: Story) =>
              (s.views ?? 0) + (s.likes?.length ?? 0) * 2 + (s.commentCount ?? 0) * 3 + (s.totalRatings ?? 0) * 5;
            return score(b) - score(a);
          })
          .slice(0, 8);
        this.loading.hide();
      },
      error: () => this.loading.hide()
    });

    this.userService.me().subscribe((user) => {
      this.readingHistory = user.readingHistory || [];
      const historyIds = this.readingHistory.map((h) => h.story);
      if (historyIds.length) {
        const inProgress = this.stories.filter((s) => historyIds.includes(s._id));
        this.continueReading = inProgress.slice(0, 6);
      }
    });

    this.storyService.getRecommendations().subscribe({
      next: (recs) => (this.recommended = recs),
      error: () => {}
    });
  }

  search(): void {
    const q = this.searchQuery.trim();
    if (!q) { this.searchResults = []; this.isSearching = false; return; }
    this.isSearching = true;
    this.storyService.getStories({ search: q, limit: 20 }).subscribe({
      next: (results) => { this.searchResults = results; this.isSearching = false; },
      error: () => { this.isSearching = false; }
    });
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.searchResults = [];
    this.isSearching = false;
  }

  readingProgress(storyId: string): number {
    const entry = this.readingHistory.find((h) => h.story === storyId);
    if (!entry) return 0;
    const story = this.stories.find((s) => s._id === storyId);
    const total = story?.chapters?.length || 1;
    return Math.round(((entry.lastChapter + 1) / total) * 100);
  }

  get novels(): Story[] { return this.stories.filter(s => s.type === 'novel'); }
  get chatStories(): Story[] { return this.stories.filter(s => s.type === 'chat'); }
  get audioStories(): Story[] { return this.stories.filter(s => s.type === 'audio'); }

  get availableGenres(): string[] {
    return Array.from(new Set(this.stories.map(s => s.genre).filter(Boolean)));
  }

  storiesByGenre(genre: string): Story[] {
    return this.stories.filter(s => s.genre === genre);
  }

  totalReads(story: Story): string {
    const views = story.views ?? 0;
    if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
    if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
    return String(views);
  }

  totalLikes(story: Story): number {
    return (story.likes?.length ?? 0) + (story.chapterLikeCount ?? 0);
  }

  storyTypeLabel(type: Story['type']): string {
    if (type === 'audio') return 'Audio';
    if (type === 'chat') return 'Chat Story';
    return 'Novel';
  }

  coverUrl(path?: string): string {
    const raw = (path || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') return '';
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  coverBackground(story: Story): string {
    const primary = this.coverUrl(story.coverImage);
    const fallback = this.fallbackCover(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (!primary) return wrap(fallback);
    return `${wrap(primary)}, ${wrap(fallback)}`;
  }

  storyCover(story: Story): string {
    const cover = this.coverUrl(story.coverImage);
    if (cover) return `linear-gradient(180deg, rgba(6, 10, 24, 0.15), rgba(6, 10, 24, 0.85)), url(${cover})`;
    return `linear-gradient(180deg, rgba(6, 10, 24, 0.15), rgba(6, 10, 24, 0.7)), url(${this.fallbackCover(story)})`;
  }

  spotlightBackground(story: Story): string {
    const cover = this.coverUrl(story.coverImage);
    if (cover) return `linear-gradient(100deg, rgba(5, 10, 22, 0.95), rgba(5, 10, 22, 0.4)), url(${cover})`;
    return `linear-gradient(100deg, rgba(5, 10, 22, 0.92), rgba(5, 10, 22, 0.45)), url(${this.fallbackCover(story)})`;
  }

  private fallbackCover(story: Story): string {
    const seed = story.title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return this.defaultCovers[seed % this.defaultCovers.length];
  }
}
