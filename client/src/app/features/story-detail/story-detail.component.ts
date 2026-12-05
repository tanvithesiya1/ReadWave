import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StoryService } from '../../core/services/story.service';
import { AuthService } from '../../core/services/auth.service';
import { Story, CommentModel, Chapter } from '../../core/models/types';
import { ToastService } from '../../core/services/toast.service';
import { environment } from '../../../environments';
import { UserService } from '../../core/services/user.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ModalComponent],
  templateUrl: './story-detail.component.html',
  styleUrl: './story-detail.component.scss'
})
export class StoryDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  story: Story | null = null;
  loadError = false;
  comments: CommentModel[] = [];
  commentText = '';
  selectedRating = 0;
  hoverRating = 0;
  readonly ratingOptions = [1, 2, 3, 4, 5];
  replyDrafts: Record<string, string> = {};
  activeReplyId: string | null = null;
  showUnlockModal = false;
  pendingChapterIndex: number | null = null;
  isUnlocking = false;
  isFollowing = false;
  isSubmittingRating = false;
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  constructor() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.storyService.getStoryById(id).subscribe({
      next: (story) => {
        this.story = story;
        this.isFollowing = !!story.viewerContext?.isFollowingAuthor;
      },
      error: () => (this.loadError = true)
    });
    this.loadComments(id);
  }

  startReading(chapterIndex = 0): void {
    if (!this.story) return;

    const chapter = this.story.chapters?.[chapterIndex];
    if (!chapter) return;

    if (chapter.accessType === 'followers' && !chapter.isAccessible) {
      this.toast.push('Follow this author to unlock the chapter', 'error');
      return;
    }

    if (chapter.accessType === 'paid' && !chapter.isAccessible) {
      this.pendingChapterIndex = chapterIndex;
      this.showUnlockModal = true;
      return;
    }

    this.navigateToReader(chapterIndex);
  }

  toggleLike(): void {
    if (!this.story) return;
    this.storyService.toggleLike(this.story._id).subscribe((story) => {
      this.story = story;
      this.isFollowing = !!story.viewerContext?.isFollowingAuthor;
      this.toast.push('Reaction updated', 'success');
    });
  }

  toggleBookmark(): void {
    if (!this.story) return;
    this.storyService.toggleBookmark(this.story._id).subscribe(() => this.toast.push('Bookmark updated', 'success'));
  }

  setRatingHover(value: number): void {
    this.hoverRating = value;
  }

  clearRatingHover(): void {
    this.hoverRating = 0;
  }

  selectRating(value: number): void {
    this.selectedRating = value;
  }

  submitRating(): void {
    if (!this.story) return;
    if (!this.auth.isLoggedIn()) {
      this.toast.push('Please sign in to rate stories', 'error');
      return;
    }
    if (!this.selectedRating || this.isSubmittingRating) {
      return;
    }

    this.isSubmittingRating = true;
    this.storyService.rateStory(this.story._id, this.selectedRating).subscribe({
      next: (story) => {
        this.story = story;
        this.isFollowing = !!story.viewerContext?.isFollowingAuthor;
        this.isSubmittingRating = false;
        this.toast.push('Rating submitted', 'success');
      },
      error: (err) => {
        this.isSubmittingRating = false;
        this.toast.push(err?.error?.message || 'Could not submit rating', 'error');
      }
    });
  }

  addComment(): void {
    if (!this.story || !this.commentText.trim()) return;
    if (!this.auth.isLoggedIn()) {
      this.toast.push('Please sign in to comment', 'error');
      return;
    }

    this.storyService.addComment(this.story._id, this.commentText.trim()).subscribe(() => {
      this.commentText = '';
      this.loadComments(this.story!._id);
    });
  }

  submitReply(comment: CommentModel): void {
    const reply = (this.replyDrafts[comment._id] || '').trim();
    if (!this.story || !reply) return;
    if (!this.auth.isLoggedIn()) {
      this.toast.push('Please sign in to reply', 'error');
      return;
    }

    this.storyService.addComment(this.story._id, reply, comment._id).subscribe(() => {
      this.replyDrafts[comment._id] = '';
      this.activeReplyId = null;
      this.loadComments(this.story!._id);
    });
  }

  toggleReplyBox(commentId: string): void {
    this.activeReplyId = this.activeReplyId === commentId ? null : commentId;
  }

  toggleCommentLike(comment: CommentModel): void {
    if (!this.auth.isLoggedIn()) {
      this.toast.push('Please sign in to like comments', 'error');
      return;
    }

    this.storyService.toggleCommentLike(comment._id).subscribe(() => {
      if (this.story?._id) {
        this.loadComments(this.story._id);
      }
    });
  }

  isReplyingTo(commentId: string): boolean {
    return this.activeReplyId === commentId;
  }

  isStoryAuthorComment(comment: CommentModel): boolean {
    return !!comment.isAuthorComment;
  }

  followAuthor(): void {
    if (!this.story?.createdBy) return;

    this.userService.followUser(this.story.createdBy).subscribe({
      next: (result) => {
        this.isFollowing = result.following;
        this.auth.updateUser(result.currentUser);
        this.story = {
          ...this.story!,
          viewerContext: {
            ...(this.story?.viewerContext || {}),
            isFollowingAuthor: result.following,
            followersCount: result.targetUser.followersCount
          },
          chapters: (this.story?.chapters || []).map((chapter) =>
            chapter.accessType === 'followers'
              ? {
                  ...chapter,
                  isFollowingAuthor: result.following,
                  isAccessible: result.following,
                  isUnlocked: result.following,
                  lockedReason: result.following ? null : 'followers'
                }
              : chapter
          )
        };
        this.toast.push(result.following ? 'Author followed' : 'Author unfollowed', 'success');
      },
      error: (err) => this.toast.push(err?.error?.message || 'Could not update follow status', 'error')
    });
  }

  confirmUnlock(): void {
    if (!this.story || this.pendingChapterIndex === null) return;
    const chapter = this.story.chapters[this.pendingChapterIndex];
    if (!chapter?._id || this.isUnlocking) return;

    this.isUnlocking = true;
    this.storyService.unlockChapter(chapter._id).subscribe({
      next: (result) => {
        this.isUnlocking = false;
        this.showUnlockModal = false;
        this.story = {
          ...this.story!,
          chapters: this.story!.chapters.map((entry, index) =>
            index === this.pendingChapterIndex
              ? { ...entry, isAccessible: true, isUnlocked: true, lockedReason: null }
              : entry
          )
        };

        const currentUser = this.auth.currentUser();
        if (currentUser) {
          this.auth.updateUser({
            ...currentUser,
            coins: result.userCoins
          });
        }

        const unlockedIndex = this.pendingChapterIndex ?? 0;
        this.pendingChapterIndex = null;
        this.toast.push(result.alreadyUnlocked ? 'Chapter already unlocked' : 'Chapter Unlocked ✅', 'success');
        this.navigateToReader(unlockedIndex);
      },
      error: (err) => {
        this.isUnlocking = false;
        this.toast.push(err?.error?.message || 'Could not unlock chapter', 'error');
      }
    });
  }

  closeUnlockModal(): void {
    this.showUnlockModal = false;
    this.pendingChapterIndex = null;
    this.isUnlocking = false;
  }

  goToProfile(): void {
    this.closeUnlockModal();
    this.router.navigate(['/profile']);
  }

  get unlockPrompt(): string {
    const chapter = this.pendingChapter;
    if (!chapter) return '';
    return `Unlock this chapter for ${chapter.coinCost || 0} coins?`;
  }

  get unlockButtonLabel(): string {
    return this.isUnlocking ? 'Unlocking...' : 'Unlock Now';
  }

  get pendingChapter(): Chapter | null {
    if (!this.story || this.pendingChapterIndex === null) return null;
    return this.story.chapters[this.pendingChapterIndex] || null;
  }

  get hasEnoughCoins(): boolean {
    const cost = this.pendingChapter?.coinCost || 0;
    return (this.auth.currentUser()?.coins || 0) >= cost;
  }

  get coverStyle(): string {
    if (!this.story) return '';
    const cover = this.resolveCoverUrl(this.story.coverImage);
    return `linear-gradient(160deg, rgba(8, 14, 30, 0.15), rgba(8, 14, 30, 0.82)), url("${cover}")`;
  }

  get posterStyle(): string {
    if (!this.story) return '';
    const cover = this.resolveCoverUrl(this.story.coverImage);
    return `url("${cover}")`;
  }

  get popularityScore(): number {
    if (!this.story) return 0;
    const s = this.story;
    return (s.views ?? 0) * 1 + this.totalLikes * 2 + (s.commentCount ?? 0) * 3 + (s.totalRatings ?? 0) * 5;
  }

  get storyLikeCount(): number {
    return this.story?.likes?.length ?? 0;
  }

  get displayedRating(): number {
    return this.hoverRating || this.selectedRating;
  }

  get chapterLikeCount(): number {
    return this.story?.chapterLikeCount ?? 0;
  }

  get totalLikes(): number {
    return this.storyLikeCount + this.chapterLikeCount;
  }

  get isAdmin(): boolean {
    return this.auth.isAdmin();
  }

  authorLink(author: string): any[] {
    return ['/authors', author];
  }

  genreLink(genre: string): any[] {
    return ['/genres', genre];
  }

  chapterAccessLabel(chapter: Chapter): string {
    if (chapter.accessType === 'followers') return 'Followers';
    if (chapter.accessType === 'paid') return `💰 ${chapter.coinCost || 0}`;
    return 'Free';
  }

  chapterAccessClass(chapter: Chapter): string {
    if (chapter.accessType === 'followers') return 'badge-warning';
    if (chapter.accessType === 'paid') return 'badge-premium';
    return 'badge-free';
  }

  chapterPreview(chapter: Chapter): string {
    const rawContent = chapter.content || '';
    if (this.story?.type === 'chat') {
      const preview = this.chatChapterPreview(rawContent);
      if (preview) return preview;
    }

    const raw = rawContent.replace(/\s+/g, ' ').trim();
    if (raw) {
      return raw.slice(0, 140) + (raw.length > 140 ? '...' : '');
    }
    if (chapter.accessType === 'paid') return 'Premium chapter content becomes available after unlock.';
    if (chapter.accessType === 'followers') return 'Followers get instant access to this chapter.';
    return 'Open this chapter to keep reading.';
  }

  commentPhotoUrl(photo?: string): string {
    const raw = (photo || '').trim();
    if (!raw) return '';
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) {
      return `${environment.fileUrl}${normalized}`;
    }
    return `${environment.fileUrl}/${normalized}`;
  }

  commentInitial(name?: string): string {
    return name?.trim()?.charAt(0)?.toUpperCase() || 'U';
  }

  commentTrackBy(_index: number, comment: CommentModel): string {
    return comment._id;
  }

  nestedReplyCount(comment: CommentModel): number {
    return comment.replies?.length || 0;
  }

  private navigateToReader(chapterIndex: number): void {
    if (!this.story) return;

    const map: Record<Story['type'], string> = {
      novel: '/reader/novel',
      chat: '/reader/chat',
      audio: '/reader/audio'
    };

    const safeChapterIndex = Number.isFinite(chapterIndex) ? Math.max(0, Math.floor(chapterIndex)) : 0;
    this.router.navigate([map[this.story.type], this.story._id], {
      queryParams: { chapter: safeChapterIndex }
    });
  }

  private coverIndex(): number {
    const title = this.story?.title ?? 'ReadWave';
    const seed = title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return seed % this.defaultCovers.length;
  }

  private resolveCoverUrl(path?: string): string {
    const raw = (path || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') {
      return this.defaultCovers[this.coverIndex()];
    }
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return raw;
    }
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) {
      return `${environment.fileUrl}${normalized}`;
    }
    return `${environment.fileUrl}/${normalized}`;
  }

  private loadComments(storyId: string): void {
    this.storyService.getComments(storyId).subscribe({
      next: (comments) => (this.comments = comments),
      error: () => {}
    });
  }

  private chatChapterPreview(content: string): string {
    try {
      const parsed = JSON.parse(content || '[]');
      if (!Array.isArray(parsed)) return '';

      const lines = parsed
        .map((entry) => {
          const sender = typeof entry?.sender === 'string' ? entry.sender.trim() : '';
          const message = typeof entry?.message === 'string' ? entry.message.trim() : '';
          if (!message) return '';
          return sender && sender !== 'ASIDE' ? `${sender}: ${message}` : message;
        })
        .filter(Boolean);

      const joined = lines.join(' ');
      return joined ? joined.slice(0, 140) + (joined.length > 140 ? '...' : '') : '';
    } catch {
      return '';
    }
  }
}
