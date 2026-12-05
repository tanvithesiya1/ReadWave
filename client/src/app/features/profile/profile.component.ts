import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';
import { Story, TransactionActivity, User, UserListItem } from '../../core/models/types';
import { ToastService } from '../../core/services/toast.service';
import { environment } from '../../../environments';
import { readwaveEmailValidator } from '../../core/validators/readwave-email.validator';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent {
  private readonly auth = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  user: User | null = null;
  bookmarks: Story[] = [];
  recentActivity: TransactionActivity[] = [];
  photo: File | null = null;
  photoPreview = '';
  isEditOpen = false;
  followListMode: 'followers' | 'following' | null = null;
  showDeleteConfirm = false;
  deletePassword = '';
  isDeleting = false;
  pendingFollowIds = new Set<string>();
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.email, readwaveEmailValidator()]],
    currentPassword: [''],
    password: ['', [Validators.minLength(6)]],
    confirmPassword: ['']
  });

  constructor() {
    this.userService.me().subscribe((user) => {
      this.user = user;
      this.form.patchValue({ name: user.name, email: user.email });
      this.auth.updateUser(user);
      this.bookmarks = (user.bookmarks || []) as Story[];
    });
    this.userService.getRecentActivity().subscribe({
      next: (activity) => (this.recentActivity = activity),
      error: () => {}
    });
  }

  onPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.photo = input.files?.[0] || null;
    this.photoPreview = this.photo ? URL.createObjectURL(this.photo) : '';
  }

  save(): void {
    if (this.form.invalid || !this.user) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, email, currentPassword, password, confirmPassword } = this.form.getRawValue();

    const emailChanged = email && email.trim() !== this.user.email;
    if (emailChanged && !currentPassword) {
      this.toast.push('Enter your current password to change email', 'error');
      return;
    }
    if (password && !currentPassword) {
      this.toast.push('Enter your current password to set a new password', 'error');
      return;
    }
    if (password && password !== confirmPassword) {
      this.toast.push('Password and confirm password must match', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('name', name ?? '');
    if (emailChanged) { fd.append('email', email!.trim()); }
    if (password) { fd.append('password', password); }
    if (emailChanged || password) { fd.append('currentPassword', currentPassword ?? ''); }
    if (this.photo) fd.append('photo', this.photo);

    this.userService.updateMe(fd).subscribe({
      next: (user) => {
        this.user = user;
        this.auth.updateUser(user);
        this.closeEdit();
        this.toast.push('Profile updated', 'success');
      },
      error: (err) => this.toast.push(err?.error?.message || 'Update failed', 'error')
    });
  }

  logout(): void {
    this.auth.logout();
  }

  initials(name?: string): string {
    if (!name) return 'RW';
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || 'RW';
  }

  storyTypeLabel(type: Story['type']): string {
    if (type === 'audio') return 'Audio';
    if (type === 'chat') return 'Chat Story';
    return 'Novel';
  }

  totalReads(story: Story): string {
    const views = story.views ?? 0;
    if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
    if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
    return String(Math.max(views, 120));
  }

  totalLikes(story: Story): number {
    return (story.likes?.length ?? 0) + (story.chapterLikeCount ?? 0);
  }

  readingDays(): number {
    return this.user?.readingHistory?.length ?? 0;
  }

  joinedDate(): string {
    const rawDate = (this.user as any)?.createdAt || new Date().toISOString();
    return new Date(rawDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  }

  activityText(activity: TransactionActivity): string {
    if (activity.source === 'daily_login') {
      return 'Received 5 coins from daily login';
    }

    if (activity.type === 'spend') {
      return `Spent ${activity.amount} coins on ${activity.chapterTitle || 'a premium chapter'}`;
    }

    return `Earned ${activity.amount} coins from ${activity.chapterTitle || 'your chapter'}`;
  }

  openEdit(): void {
    if (!this.user) return;
    this.form.patchValue({
      name: this.user.name,
      email: this.user.email,
      currentPassword: '',
      password: '',
      confirmPassword: ''
    });
    this.photo = null;
    this.photoPreview = '';
    this.isEditOpen = true;
  }

  closeEdit(): void {
    this.isEditOpen = false;
    this.photo = null;
    this.photoPreview = '';
    this.showDeleteConfirm = false;
    this.deletePassword = '';
    this.form.patchValue({ password: '', confirmPassword: '' });
  }

  openFollowList(mode: 'followers' | 'following'): void {
    this.followListMode = mode;
  }

  closeFollowList(): void {
    this.followListMode = null;
  }

  followersList(): UserListItem[] {
    return this.normalizeFollowEntries(this.user?.followers);
  }

  followingList(): UserListItem[] {
    return this.normalizeFollowEntries(this.user?.following);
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
    return entry._id === this.user?._id;
  }

  isFollowingEntry(entry: UserListItem): boolean {
    if (this.isOwnFollowEntry(entry)) return false;
    return this.followingList().some((person) => person._id === entry._id);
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
        this.userService.me().subscribe((user) => {
          this.user = user;
          this.bookmarks = (user.bookmarks || []) as Story[];
          this.auth.updateUser(user);
        });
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

  toggleDeleteConfirm(): void {
    this.showDeleteConfirm = !this.showDeleteConfirm;
    if (!this.showDeleteConfirm) {
      this.deletePassword = '';
    }
  }

  deleteAccount(): void {
    if (!this.deletePassword.trim()) {
      this.toast.push('Enter your current password to delete your account', 'error');
      return;
    }

    this.isDeleting = true;
    this.userService.deleteMe(this.deletePassword.trim()).subscribe({
      next: () => {
        this.auth.logout();
        this.toast.push('Your account has been deleted', 'success');
        this.router.navigate(['/login'], { replaceUrl: true });
      },
      error: (err) => {
        this.isDeleting = false;
        this.toast.push(err?.error?.message || 'Could not delete account', 'error');
      }
    });
  }

  profilePhotoUrl(): string {
    const photoPath = this.user?.photo;
    if (!photoPath) return '';
    if (photoPath.startsWith('http://') || photoPath.startsWith('https://')) return photoPath;
    return `${environment.fileUrl}${photoPath}`;
  }

  coverBackground(story: Story): string {
    const cover = this.coverUrl(story.coverImage);
    const fallback = this.fallbackCover(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (!cover) return wrap(fallback);
    return `${wrap(cover)}, ${wrap(fallback)}`;
  }

  private coverUrl(rawPath?: string | null): string {
    const raw = (rawPath || '').trim();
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

  private normalizeFollowEntries(entries?: Array<string | UserListItem>): UserListItem[] {
    return (entries || [])
      .map((entry) => (typeof entry === 'string' ? null : entry))
      .filter((entry): entry is UserListItem => !!entry?._id);
  }
}
