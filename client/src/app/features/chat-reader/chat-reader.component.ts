import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { StoryService } from '../../core/services/story.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ChapterMarks, ChatCharacterProfile, CommentModel, Story } from '../../core/models/types';
import { environment } from '../../../environments';
import { UserService } from '../../core/services/user.service';

interface ChatMessage {
  sender: string;
  message: string;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './chat-reader.component.html',
  styleUrl: './chat-reader.component.scss'
})
export class ChatReaderComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  story: Story | null = null;
  title = '';
  chapterTitle = '';
  messages: ChatMessage[] = [];
  selectedChapter = 0;
  comments: CommentModel[] = [];
  commentText = '';
  replyDrafts: Record<string, string> = {};
  activeReplyId: string | null = null;
  recommended: Story[] = [];
  chapterMarks: ChapterMarks = { chapter: 0, liked: false, bookmarked: false, likeCount: 0, bookmarkCount: 0 };
  chapterMarksLoading = false;
  chapterLocked = false;
  chapterCost = 0;
  chapterLockReason: 'followers' | 'paid' | null = null;
  private readonly characterData = new Map<string, ChatCharacterProfile>();
  private readonly defaultCovers = Array.from({ length: 8 }, (_, i) => `/assets/covers/cover-${i + 1}.svg`);

  constructor() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';

    this.storyService.getStoryById(id).subscribe((story) => {
      this.story = story;
      this.title = story.title;
      const fromQuery = Number(this.route.snapshot.queryParamMap.get('chapter'));
      const maxIndex = Math.max((story.chapters?.length || 1) - 1, 0);
      this.selectedChapter = Number.isFinite(fromQuery)
        ? Math.min(Math.max(0, Math.floor(fromQuery)), maxIndex)
        : 0;
      this.chapterTitle = story.chapters?.[this.selectedChapter]?.title || `Chapter ${this.selectedChapter + 1}`;
      this.hydrateCharacters(story);
      this.loadChapterMarks();
      this.loadSelectedChapter();

      this.storyService.getStories({ genre: story.genre }).subscribe((stories) => {
        this.recommended = stories.filter((entry) => entry._id !== id).slice(0, 6);
      });
    });

    this.loadComments(id);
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
    if (!raw || raw === 'undefined' || raw === 'null') return this.fallbackCover(story);
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  coverBackground(story: Story): string {
    const primary = this.coverUrl(story);
    const fallback = this.fallbackCover(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (!primary) return wrap(fallback);
    return `${wrap(primary)}, ${wrap(fallback)}`;
  }

  isCharacterOnRight(sender: string): boolean {
    return this.characterData.get(sender)?.side === 'right';
  }

  avatarInitial(sender: string): string {
    return (sender?.trim().charAt(0) || '?').toUpperCase();
  }

  avatarImage(sender: string): string {
    const image = (this.characterData.get(sender)?.image || '').trim();
    if (!image || image === 'undefined' || image === 'null') return '';
    if (image.startsWith('data:image/')) return image;
    if (image.startsWith('http://') || image.startsWith('https://')) return image;
    const normalized = image.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  onCharacterImageError(sender: string): void {
    const existing = this.characterData.get(sender);
    if (!existing) return;
    this.characterData.set(sender, { ...existing, image: '' });
  }

  toggleChapterLike(): void {
    this.toggleChapterMark('like');
  }

  toggleChapterBookmark(): void {
    this.toggleChapterMark('bookmark');
  }

  followAuthor(): void {
    if (!this.story?.createdBy) return;

    this.userService.followUser(this.story.createdBy).subscribe({
      next: (result) => {
        this.auth.updateUser(result.currentUser);
        if (result.following) {
          this.loadSelectedChapter();
        }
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
        this.toast.push('Chapter unlocked', 'success');
        this.loadSelectedChapter();
      },
      error: (err) => this.toast.push(err?.error?.message || 'Could not unlock chapter', 'error')
    });
  }

  private loadSelectedChapter(): void {
    const chapterId = this.story?.chapters?.[this.selectedChapter]?._id;
    if (!chapterId) return;

    this.storyService.getChapterContent(chapterId).subscribe({
      next: (result) => {
        this.chapterLocked = false;
        this.chapterCost = result.chapter.coinCost || 0;
        this.chapterLockReason = null;
        this.chapterTitle = result.chapter.title || `Chapter ${this.selectedChapter + 1}`;
        this.messages = this.parseMessages(result.chapter.content);
        if (this.story) {
          this.hydrateCharacters(this.story);
        }
      },
      error: (err) => {
        if (err?.status === 403 && err?.error?.locked) {
          this.chapterLocked = true;
          this.chapterCost = err.error.chapter?.coinCost || 0;
          this.chapterLockReason = err.error.chapter?.lockedReason || null;
          this.messages = [];
          return;
        }
        this.messages = this.parseMessages(this.story?.chapters?.[this.selectedChapter]?.content);
        if (this.messages.length) {
          this.chapterLocked = false;
          this.chapterLockReason = null;
          if (this.story) {
            this.chapterTitle = this.story.chapters?.[this.selectedChapter]?.title || `Chapter ${this.selectedChapter + 1}`;
            this.hydrateCharacters(this.story);
          }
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

  private toggleChapterMark(type: 'like' | 'bookmark'): void {
    if (!this.story || !this.canUseChapterMarks || this.chapterMarksLoading || this.chapterLocked) return;
    this.chapterMarksLoading = true;
    this.storyService.toggleChapterMark(this.story._id, this.selectedChapter, type).subscribe({
      next: (marks) => {
        this.chapterMarks = marks;
        this.chapterMarksLoading = false;
      },
      error: () => {
        this.chapterMarksLoading = false;
      }
    });
  }

  private fallbackCover(story: Story): string {
    const seed = story.title.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    return this.defaultCovers[seed % this.defaultCovers.length];
  }

  commentTrackBy(_index: number, comment: CommentModel): string {
    return comment._id;
  }

  nestedReplyCount(comment: CommentModel): number {
    return comment.replies?.length || 0;
  }

  private hydrateCharacters(story: Story): void {
    this.characterData.clear();
    for (const char of story.chatCharacters || []) {
      const name = (char.name || '').trim();
      if (!name) continue;
      this.characterData.set(name, {
        name,
        image: char.image || '',
        intro: char.intro || '',
        side: char.side === 'right' ? 'right' : 'left'
      });
    }
    for (const msg of this.messages) {
      const sender = (msg.sender || '').trim();
      if (!sender || sender === 'ASIDE') continue;
      if (!this.characterData.has(sender)) {
        this.characterData.set(sender, { name: sender, side: 'left' });
      }
    }
  }

  private parseMessages(content?: string): ChatMessage[] {
    try {
      const parsed = JSON.parse(content || '[]');
      if (!Array.isArray(parsed)) return [];

      return parsed
        .map((entry) => ({
          sender: typeof entry?.sender === 'string' ? entry.sender.trim() : '',
          message: typeof entry?.message === 'string' ? entry.message.trim() : ''
        }))
        .filter((entry) => entry.sender || entry.message);
    } catch {
      return [];
    }
  }

  private loadComments(storyId: string): void {
    this.storyService.getComments(storyId).subscribe((comments) => (this.comments = comments));
  }
}
