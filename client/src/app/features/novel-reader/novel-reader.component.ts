import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StoryService } from '../../core/services/story.service';
import { AuthService } from '../../core/services/auth.service';
import { ChapterMarks, CommentModel, Story } from '../../core/models/types';
import { ToastService } from '../../core/services/toast.service';
import { environment } from '../../../environments';
import { UserService } from '../../core/services/user.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './novel-reader.component.html',
  styleUrl: './novel-reader.component.scss'
})
export class NovelReaderComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  story: Story | null = null;
  selectedChapter = 0;
  fontSize = Number(localStorage.getItem('readwave_font_size') || '18');
  comments: CommentModel[] = [];
  commentText = '';
  replyDrafts: Record<string, string> = {};
  activeReplyId: string | null = null;
  recommended: Story[] = [];
  chapterMarks: ChapterMarks = { chapter: 0, liked: false, bookmarked: false, likeCount: 0, bookmarkCount: 0 };
  chapterMarksLoading = false;
  chapterLoading = false;
  chapterLocked = false;
  chapterText = '';
  chapterCost = 0;
  chapterLockReason: 'followers' | 'paid' | null = null;
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  constructor() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.storyService.getStoryById(id).subscribe((story) => {
      this.story = story;
      const fromQuery = Number(this.route.snapshot.queryParamMap.get('chapter'));
      const saved = localStorage.getItem(`readwave_progress_${id}`);
      const fallback = saved ? Number(saved) : 0;
      const requested = Number.isFinite(fromQuery) ? fromQuery : fallback;
      const maxIndex = Math.max((story.chapters?.length || 1) - 1, 0);
      this.selectedChapter = Math.min(Math.max(0, Math.floor(requested)), maxIndex);
      this.loadChapterMarks();
      this.loadSelectedChapter();

      this.storyService.getStories({ genre: story.genre }).subscribe((stories) => {
        this.recommended = stories.filter((entry) => entry._id !== id).slice(0, 6);
      });
    });
    this.loadComments(id);
  }

  selectChapter(index: number): void {
    this.selectedChapter = index;
    if (this.story?._id) {
      localStorage.setItem(`readwave_progress_${this.story._id}`, String(index));
      this.storyService.updateProgress(this.story._id, index).subscribe();
    }
    this.loadChapterMarks();
    this.loadSelectedChapter();
  }

  setFontSize(size: number): void {
    this.fontSize = Math.min(Math.max(14, size), 28);
    localStorage.setItem('readwave_font_size', String(this.fontSize));
  }

  get isLastChapter(): boolean {
    return !!this.story && this.selectedChapter === (this.story.chapters?.length || 0) - 1;
  }

  get canUseChapterMarks(): boolean {
    return this.auth.isLoggedIn();
  }

  get hasEnoughCoins(): boolean {
    return (this.auth.currentUser()?.coins || 0) >= this.chapterCost;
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

  isReplyingTo(commentId: string): boolean {
    return this.activeReplyId === commentId;
  }

  toggleCommentLike(comment: CommentModel): void {
    if (!this.auth.isLoggedIn()) {
      this.toast.push('Please sign in to like comments', 'error');
      return;
    }
    this.storyService.toggleCommentLike(comment._id).subscribe(() => {
      if (this.story?._id) this.loadComments(this.story._id);
    });
  }

  isStoryAuthorComment(comment: CommentModel): boolean {
    return !!comment.isAuthorComment;
  }

  coverUrl(story: Story): string {
    const raw = (story.coverImage || '').trim();
    if (!raw) return this.fallbackCover(story);
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  toggleChapterLike(): void {
    this.toggleChapterMark('like', 'Chapter reaction updated');
  }

  toggleChapterBookmark(): void {
    this.toggleChapterMark('bookmark', 'Chapter save updated');
  }

  followAuthor(): void {
    if (!this.story?.createdBy) return;

    this.userService.followUser(this.story.createdBy).subscribe({
      next: (result) => {
        this.auth.updateUser(result.currentUser);
        this.story = {
          ...this.story!,
          viewerContext: {
            ...(this.story?.viewerContext || {}),
            isFollowingAuthor: result.following,
            followersCount: result.targetUser.followersCount
          },
          chapters: this.story!.chapters.map((chapter) =>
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
        this.loadSelectedChapter();
      },
      error: (err) => this.toast.push(err?.error?.message || 'Could not follow author', 'error')
    });
  }

  unlockCurrentChapter(): void {
    const chapterId = this.story?.chapters?.[this.selectedChapter]?._id;
    if (!chapterId) return;

    this.storyService.unlockChapter(chapterId).subscribe({
      next: (result) => {
        const current = this.auth.currentUser();
        if (current) {
          this.auth.updateUser({ ...current, coins: result.userCoins });
        }

        if (this.story) {
          this.story = {
            ...this.story,
            chapters: this.story.chapters.map((chapter, index) =>
              index === this.selectedChapter
                ? { ...chapter, isAccessible: true, isUnlocked: true, lockedReason: null }
                : chapter
            )
          };
        }

        this.toast.push('Chapter unlocked', 'success');
        this.loadSelectedChapter();
      },
      error: (err) => this.toast.push(err?.error?.message || 'Could not unlock chapter', 'error')
    });
  }

  commentPhotoUrl(photo?: string): string {
    const raw = (photo || '').trim();
    if (!raw) return '';
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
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

  private loadSelectedChapter(): void {
    const fallbackChapter = this.story?.chapters?.[this.selectedChapter];
    const chapterId = fallbackChapter?._id;
    if (!chapterId && !fallbackChapter) return;

    this.chapterLoading = true;
    if (!chapterId && fallbackChapter) {
      this.chapterLoading = false;
      this.chapterLocked = false;
      this.chapterText = fallbackChapter.content || '';
      this.chapterLockReason = null;
      this.chapterCost = fallbackChapter.coinCost || 0;
      return;
    }

    this.storyService.getChapterContent(chapterId!).subscribe({
      next: (result) => {
        this.chapterLoading = false;
        this.chapterLocked = false;
        this.chapterText = result.chapter.content || '';
        this.chapterLockReason = null;
        this.chapterCost = result.chapter.coinCost || 0;
      },
      error: (err) => {
        this.chapterLoading = false;
        if (err?.status === 403 && err?.error?.locked) {
          this.chapterLocked = true;
          this.chapterText = '';
          this.chapterLockReason = err.error.chapter?.lockedReason || null;
          this.chapterCost = err.error.chapter?.coinCost || 0;
          return;
        }
        if (fallbackChapter?.content) {
          this.chapterLocked = false;
          this.chapterText = fallbackChapter.content || '';
          this.chapterLockReason = null;
          this.chapterCost = fallbackChapter.coinCost || 0;
          return;
        }
        this.toast.push('Could not load chapter', 'error');
      }
    });
  }

  private loadChapterMarks(): void {
    if (!this.story || !this.canUseChapterMarks) {
      this.chapterMarks = {
        chapter: this.selectedChapter,
        liked: false,
        bookmarked: false,
        likeCount: 0,
        bookmarkCount: 0
      };
      return;
    }

    this.chapterMarksLoading = true;
    this.storyService.getChapterMarks(this.story._id, this.selectedChapter).subscribe({
      next: (marks) => {
        this.chapterMarks = marks;
        this.chapterMarksLoading = false;
      },
      error: () => {
        this.chapterMarksLoading = false;
      }
    });
  }

  private toggleChapterMark(type: 'like' | 'bookmark', successMessage: string): void {
    if (!this.story || !this.canUseChapterMarks || this.chapterMarksLoading || this.chapterLocked) return;
    const previous = { ...this.chapterMarks };
    const next = { ...this.chapterMarks };

    if (type === 'like') {
      next.liked = !next.liked;
      next.likeCount = Math.max(0, next.likeCount + (next.liked ? 1 : -1));
    } else {
      next.bookmarked = !next.bookmarked;
      next.bookmarkCount = Math.max(0, next.bookmarkCount + (next.bookmarked ? 1 : -1));
    }

    this.chapterMarks = next;
    this.chapterMarksLoading = true;
    this.storyService.toggleChapterMark(this.story._id, this.selectedChapter, type).subscribe({
      next: (marks) => {
        this.chapterMarks = marks;
        this.chapterMarksLoading = false;
        this.toast.push(successMessage, 'success');
      },
      error: () => {
        this.chapterMarks = previous;
        this.chapterMarksLoading = false;
      }
    });
  }

  private fallbackCover(story: Story): string {
    const seed = story.title.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    return this.defaultCovers[seed % this.defaultCovers.length];
  }

  private loadComments(storyId: string): void {
    this.storyService.getComments(storyId).subscribe((comments) => (this.comments = comments));
  }
}
