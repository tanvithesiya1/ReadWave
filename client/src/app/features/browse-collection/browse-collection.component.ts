import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { StoryService } from '../../core/services/story.service';
import { Story, User, UserListItem } from '../../core/models/types';
import { environment } from '../../../environments';
import { UserService } from '../../core/services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { catchError, forkJoin, of } from 'rxjs';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './browse-collection.component.html',
  styleUrl: './browse-collection.component.scss'
})
export class BrowseCollectionComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  mode: 'author' | 'genre' = 'genre';
  stories: Story[] = [];
  authorProfile: User | null = null;
  title = '';
  subtitle = '';
  emptyMessage = '';
  isLoading = true;
  isUpdatingFollow = false;
  followListMode: 'followers' | 'following' | null = null;
  activeTypeFilter: Story['type'] | 'all' = 'all';
  pendingFollowIds = new Set<string>();

  constructor() {
    this.mode = this.route.snapshot.data['mode'] as 'author' | 'genre';
    const value = decodeURIComponent(this.route.snapshot.paramMap.get(this.mode) ?? '').trim();

    if (this.mode === 'author') {
      this.title = value || 'Author';
      this.subtitle = 'Browse this member profile';
      this.emptyMessage = 'No profile found.';
      this.loadAuthorView(value);
      return;
    }

    this.title = value || 'Genre';
    this.subtitle = 'Stories with the same tag across novels, chat stories, and audio';
    this.emptyMessage = 'No stories found for this genre.';
    this.storyService.getStories({ genre: value, limit: 100 }).subscribe({
      next: (stories) => {
        this.stories = stories;
        this.isLoading = false;
      },
      error: () => {
        this.stories = [];
        this.isLoading = false;
      }
    });
  }

  storyTypeLabel(type: Story['type']): string {
    if (type === 'audio') return 'Audio';
    if (type === 'chat') return 'Chat Story';
    return 'Novel';
  }

  initials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'RW';
  }

  totalViews(): number {
    return this.filteredStories.reduce((sum, story) => sum + (story.views ?? 0), 0);
  }

  storyCount(type?: Story['type']): number {
    if (!type) return this.filteredStories.length;
    return this.stories.filter((story) => story.type === type).length;
  }

  get filteredStories(): Story[] {
    if (this.activeTypeFilter === 'all') return this.stories;
    return this.stories.filter((story) => story.type === this.activeTypeFilter);
  }

  setTypeFilter(type: Story['type'] | 'all'): void {
    this.activeTypeFilter = type;
  }

  isTypeFilterActive(type: Story['type'] | 'all'): boolean {
    return this.activeTypeFilter === type;
  }

  worksHeading(): string {
    if (this.activeTypeFilter === 'chat') return 'Chat Works';
    if (this.activeTypeFilter === 'audio') return 'Audio Works';
    if (this.activeTypeFilter === 'novel') return 'Novel Works';
    return 'All Works';
  }

  get hasPublishedStories(): boolean {
    return this.stories.length > 0;
  }

  get profileKicker(): string {
    return this.hasPublishedStories ? 'Author Spotlight' : 'Member Profile';
  }

  get profileSubtitle(): string {
    return this.hasPublishedStories
      ? 'Browse every novel, chat story, and audio title published by this writer.'
      : 'View this reader profile and their community connections.';
  }

  get authorEmptyMessage(): string {
    if (this.hasPublishedStories) {
      return 'No stories found for this author.';
    }

    return this.authorProfile ? 'This reader has not published any stories yet.' : 'No profile found.';
  }

  get followerCount(): number {
    return this.authorProfile?.followersCount || this.authorProfile?.followers?.length || 0;
  }

  get followingCount(): number {
    return this.authorProfile?.followingCount || this.authorProfile?.following?.length || 0;
  }

  get isOwnAuthorProfile(): boolean {
    const currentUserId = this.auth.currentUser()?._id;
    return !!currentUserId && currentUserId === this.authorProfile?._id;
  }

  get isFollowingAuthor(): boolean {
    const currentUserId = this.auth.currentUser()?._id;
    if (!currentUserId || !this.authorProfile?.followers) return false;
    return this.authorProfile.followers.some((entry) => (typeof entry === 'string' ? entry : entry?._id) === currentUserId);
  }

  followButtonLabel(): string {
    if (this.isOwnAuthorProfile) return 'Your Profile';
    if (this.isUpdatingFollow) return this.isFollowingAuthor ? 'Updating...' : 'Following...';
    return this.isFollowingAuthor ? 'Following' : 'Follow';
  }

  toggleFollow(): void {
    if (!this.authorProfile?._id || this.isOwnAuthorProfile || this.isUpdatingFollow) return;

    this.isUpdatingFollow = true;
    this.userService.followUser(this.authorProfile._id).subscribe({
      next: (result) => {
        this.isUpdatingFollow = false;
        this.auth.updateUser(result.currentUser);
        this.refreshAuthorProfile();
        this.toast.push(result.following ? 'Author followed' : 'Author unfollowed', 'success');
      },
      error: (err) => {
        this.isUpdatingFollow = false;
        this.toast.push(err?.error?.message || 'Could not update follow status', 'error');
      }
    });
  }

  openFollowList(mode: 'followers' | 'following'): void {
    this.followListMode = mode;
  }

  closeFollowList(): void {
    this.followListMode = null;
  }

  followersList(): UserListItem[] {
    return this.normalizeFollowEntries(this.authorProfile?.followers);
  }

  followingList(): UserListItem[] {
    return this.normalizeFollowEntries(this.authorProfile?.following);
  }

  followListTitle(): string {
    return this.followListMode === 'following' ? 'Following' : 'Followers';
  }

  activeFollowList(): UserListItem[] {
    return this.followListMode === 'following' ? this.followingList() : this.followersList();
  }

  followEntryPhoto(entry: UserListItem): string {
    const photoPath = entry.photo;
    if (!photoPath) return '';
    if (photoPath.startsWith('http://') || photoPath.startsWith('https://')) return photoPath;
    return photoPath.startsWith('/') ? `${environment.fileUrl}${photoPath}` : `${environment.fileUrl}/${photoPath}`;
  }

  isOwnFollowEntry(entry: UserListItem): boolean {
    return entry._id === this.auth.currentUser()?._id;
  }

  isFollowingEntry(entry: UserListItem): boolean {
    if (this.isOwnFollowEntry(entry)) return false;
    const currentUser = this.auth.currentUser();
    return (currentUser?.following || []).some((person) => (typeof person === 'string' ? person : person?._id) === entry._id);
  }

  isFollowPending(entry: UserListItem): boolean {
    return this.pendingFollowIds.has(entry._id);
  }

  followEntryActionLabel(entry: UserListItem): string {
    if (this.isOwnFollowEntry(entry)) return 'You';
    if (this.isFollowPending(entry)) return '...';
    return this.isFollowingEntry(entry) ? 'Following' : 'Follow';
  }

  toggleFollowEntry(entry: UserListItem, event?: Event): void {
    event?.stopPropagation();
    if (this.isOwnFollowEntry(entry) || this.isFollowPending(entry)) return;

    this.pendingFollowIds.add(entry._id);
    this.userService.followUser(entry._id).subscribe({
      next: (result) => {
        this.pendingFollowIds.delete(entry._id);
        this.auth.updateUser(result.currentUser);
        this.refreshAuthorProfile();
        this.toast.push(result.following ? `You followed ${entry.name}` : `You unfollowed ${entry.name}`, 'success');
      },
      error: (err) => {
        this.pendingFollowIds.delete(entry._id);
        this.toast.push(err?.error?.message || 'Could not update follow status', 'error');
      }
    });
  }

  openUserPage(entry: UserListItem): void {
    this.closeFollowList();
    if (this.isOwnFollowEntry(entry)) {
      this.router.navigate(['/profile']);
      return;
    }

    this.router.navigate(['/authors', entry.name]);
  }

  authorPhotoUrl(): string {
    const photoPath = this.authorProfile?.photo;
    if (!photoPath) return '';
    if (photoPath.startsWith('http://') || photoPath.startsWith('https://')) return photoPath;
    return photoPath.startsWith('/') ? `${environment.fileUrl}${photoPath}` : `${environment.fileUrl}/${photoPath}`;
  }

  coverBackground(story: Story): string {
    const primary = this.coverUrl(story.coverImage);
    const fallback = this.fallbackCover(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (!primary) return wrap(fallback);
    return `${wrap(primary)}, ${wrap(fallback)}`;
  }

  private coverUrl(path?: string): string {
    const raw = (path || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') return '';
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  private fallbackCover(story: Story): string {
    const seed = story.title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return this.defaultCovers[seed % this.defaultCovers.length];
  }

  private loadAuthorView(name: string): void {
    forkJoin({
      stories: this.storyService.getStories({ limit: 100 }).pipe(
        catchError(() => of([] as Story[]))
      ),
      profile: this.userService.getPublicUserByName(name).pipe(
        catchError(() => of(null))
      )
    }).subscribe({
      next: ({ stories, profile }) => {
        this.stories = stories.filter((story) => story.author?.trim().toLowerCase() === name.toLowerCase());
        this.authorProfile = profile;
        this.title = profile?.name?.trim() || name || 'Profile';
        this.emptyMessage = this.authorEmptyMessage;

        if (!this.authorProfile) {
          const authorId = this.stories.find((story) => !!story.createdBy)?.createdBy;
          if (authorId && this.auth.isLoggedIn()) {
            this.refreshAuthorProfile(authorId);
          }
        }

        this.isLoading = false;
      },
      error: () => {
        this.stories = [];
        this.authorProfile = null;
        this.title = name || 'Profile';
        this.emptyMessage = 'No profile found.';
        this.isLoading = false;
      }
    });
  }

  private refreshAuthorProfile(authorId = this.authorProfile?._id || this.stories.find((story) => !!story.createdBy)?.createdBy): void {
    if (!authorId) {
      this.authorProfile = null;
      this.emptyMessage = this.authorEmptyMessage;
      return;
    }

    this.userService.getPublicUser(authorId).subscribe({
      next: (user) => {
        this.authorProfile = user;
        this.title = user.name || this.title;
        this.emptyMessage = this.authorEmptyMessage;
      },
      error: () => {
        this.authorProfile = null;
        this.emptyMessage = this.authorEmptyMessage;
      }
    });
  }

  private normalizeFollowEntries(entries?: Array<string | UserListItem>): UserListItem[] {
    return (entries || [])
      .map((entry) => (typeof entry === 'string' ? null : entry))
      .filter((entry): entry is UserListItem => !!entry?._id);
  }
}
