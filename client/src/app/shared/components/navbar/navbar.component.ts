import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { StoryService } from '../../../core/services/story.service';
import { Story } from '../../../core/models/types';
import { environment } from '../../../../environments';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss'
})
export class NavbarComponent {
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly storyService = inject(StoryService);
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  searchQuery = '';
  searchResults: Story[] = [];
  isSearchOpen = false;
  isSearching = false;

  onSearchInput(): void {
    const q = this.searchQuery.trim();
    if (!q) { this.searchResults = []; this.isSearchOpen = false; return; }
    this.isSearching = true;
    this.isSearchOpen = true;
    this.storyService.getStories({ search: q, limit: 8 }).subscribe({
      next: (results) => { this.searchResults = results; this.isSearching = false; },
      error: () => { this.isSearching = false; }
    });
  }

  goToStory(id: string): void {
    this.clearSearch();
    this.router.navigate(['/stories', id]);
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.searchResults = [];
    this.isSearchOpen = false;
  }

  coverUrl(path?: string): string {
    const raw = (path || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') return '';
    if (raw.startsWith('http')) return raw;
    return `${environment.fileUrl}${raw.startsWith('/') ? raw : '/' + raw}`;
  }

  coverBackground(story: Story): string {
    const primary = this.coverUrl(story.coverImage);
    const fallback = this.fallbackCover(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (!primary) return wrap(fallback);
    return `${wrap(primary)}, ${wrap(fallback)}`;
  }

  private fallbackCover(story: Story): string {
    const seed = story.title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return this.defaultCovers[seed % this.defaultCovers.length];
  }

  openAdminUsers(): void {
    this.router.navigate(['/admin'], { queryParams: { panel: 'users' } });
  }

  openInsights(): void {
    this.router.navigate(['/studio'], { queryParams: { panel: 'insights' } });
  }

  isAdminPanel(panel: 'users' | 'insights'): boolean {
    if (panel === 'insights') {
      return this.router.url.startsWith('/studio')
        && this.router.parseUrl(this.router.url).queryParams['panel'] === 'insights';
    }
    if (!this.router.url.startsWith('/admin')) return false;
    return this.router.parseUrl(this.router.url).queryParams['panel'] === panel;
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
