import { Component, ElementRef, ViewChild, inject, OnInit, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { StoryService } from '../../core/services/story.service';
import { ChapterMarks, Story } from '../../core/models/types';
import { UserService } from '../../core/services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [CommonModule],
  templateUrl: './audio-player.component.html',
  styleUrl: './audio-player.component.scss'
})
export class AudioPlayerComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly zone = inject(NgZone);
  @ViewChild('audioRef') audioRef?: ElementRef<HTMLAudioElement>;

  story: Story | null = null;
  currentEpisode = 0;
  speed = 1;
  isPlaying = false;
  currentTime = 0;
  duration = 0;
  episodeUrl = '';
  audioLoading = false;
  episodeLocked = false;
  episodeLockReason: 'followers' | 'paid' | null = null;
  episodeCost = 0;
  chapterMarks: ChapterMarks = { chapter: 0, liked: false, bookmarked: false, likeCount: 0, bookmarkCount: 0 };
  chapterMarksLoading = false;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.storyService.getStoryById(id).subscribe((story) => {
      this.story = story;
      const fromQuery = Number(this.route.snapshot.queryParamMap.get('chapter'));
      const saved = localStorage.getItem(`readwave_audio_${id}`);
      const savedEpisode = saved ? (JSON.parse(saved).episode || 0) : 0;
      const requested = Number.isFinite(fromQuery) ? fromQuery : savedEpisode;
      const maxIndex = Math.max((story.chapters?.length || 1) - 1, 0);
      this.currentEpisode = Math.min(Math.max(0, Math.floor(requested)), maxIndex);
      this.loadChapterMarks();
      this.loadEpisode();
    });
  }

  selectEpisode(index: number): void {
    const audio = this.audioRef?.nativeElement;
    if (audio && !audio.paused) { audio.pause(); }
    this.isPlaying = false;
    this.currentEpisode = index;
    if (this.story?._id) {
      localStorage.setItem(`readwave_audio_${this.story._id}`, JSON.stringify({ episode: index }));
    }
    this.loadChapterMarks();
    this.loadEpisode();
  }

  toggle(): void {
    const audio = this.audioRef?.nativeElement;
    if (!audio || this.episodeLocked || this.audioLoading) return;

    if (!audio.paused) {
      audio.pause();
      this.isPlaying = false;
      return;
    }

    this.audioLoading = true;
    audio.play().then(() => {
      this.zone.run(() => { this.isPlaying = true; this.audioLoading = false; });
    }).catch(() => {
      this.zone.run(() => { this.isPlaying = false; this.audioLoading = false; });
    });
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    if (this.audioRef?.nativeElement) {
      this.audioRef.nativeElement.playbackRate = speed;
    }
  }

  onTimeUpdate(): void {
    const audio = this.audioRef?.nativeElement;
    if (audio) {
      this.currentTime = audio.currentTime;
      this.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    }
  }

  onEnded(): void {
    this.isPlaying = false;
    if (this.story && this.currentEpisode < (this.story.chapters?.length || 0) - 1) {
      this.selectEpisode(this.currentEpisode + 1);
    }
  }

  onCanPlay(): void {
    this.audioLoading = false;
    const audio = this.audioRef?.nativeElement;
    if (audio) { audio.playbackRate = this.speed; }
  }

  onError(): void {
    const audio = this.audioRef?.nativeElement;
    const src = audio?.src || '';
    if (!src || src === window.location.href) return;
    this.audioLoading = false;
    this.isPlaying = false;
    this.toast.push('Could not load audio. Check your connection.', 'error');
  }

  onLoadedMetadata(): void {
    const audio = this.audioRef?.nativeElement;
    if (!audio) return;
    this.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    this.currentTime = 0;
  }

  seek(event: MouseEvent): void {
    const audio = this.audioRef?.nativeElement;
    if (!audio || !this.duration || this.episodeLocked) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    audio.currentTime = percent * this.duration;
  }

  followAuthor(): void {
    if (!this.story?.createdBy) return;
    this.userService.followUser(this.story.createdBy).subscribe({
      next: () => this.loadEpisode(),
      error: (err) => this.toast.push(err?.error?.message || 'Could not follow author', 'error')
    });
  }

  unlockEpisode(): void {
    const chapterId = this.story?.chapters?.[this.currentEpisode]?._id;
    if (!chapterId) return;
    this.storyService.unlockChapter(chapterId).subscribe({
      next: (result) => {
        const current = this.auth.currentUser();
        if (current) { this.auth.updateUser({ ...current, coins: result.userCoins }); }
        this.toast.push('Episode unlocked', 'success');
        this.loadEpisode();
      },
      error: (err) => this.toast.push(err?.error?.message || 'Could not unlock episode', 'error')
    });
  }

  formatTime(seconds: number): string {
    if (!seconds || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  get progress(): number {
    return this.duration ? (this.currentTime / this.duration) * 100 : 0;
  }

  get hasEnoughCoins(): boolean {
    return (this.auth.currentUser()?.coins || 0) >= this.episodeCost;
  }

  get canUseChapterMarks(): boolean {
    return this.auth.isLoggedIn();
  }

  toggleChapterLike(): void {
    this.toggleChapterMark('like', 'Episode reaction updated');
  }

  toggleChapterBookmark(): void {
    this.toggleChapterMark('bookmark', 'Episode save updated');
  }

  private resolveAudioUrl(raw: string | undefined): string {
    if (!raw) return '';
    const url = raw.trim();
    if (!url || url === 'undefined' || url === 'null') return '';

    let full: string;
    if (url.startsWith('http://') || url.startsWith('https://')) {
      full = url;
    } else {
      const normalized = url.replace(/\\/g, '/');
      full = normalized.startsWith('/') ? `http://localhost:5000${normalized}` : `http://localhost:5000/${normalized}`;
    }

    // Encode only the filename part (last path segment) to handle # and other special chars
    const hashIdx = full.indexOf('#');
    if (hashIdx === -1) return full;
    // Replace # with %23 in the path (not a real fragment)
    return full.replace(/#/g, '%23');
  }

  private loadEpisode(): void {
    const chapterId = this.story?.chapters?.[this.currentEpisode]?._id;
    if (!chapterId) return;

    this.currentTime = 0;
    this.duration = 0;
    this.episodeUrl = '';
    this.audioLoading = true;

    // Clear audio src immediately
    const audio = this.audioRef?.nativeElement;
    if (audio) { audio.removeAttribute('src'); audio.load(); }

    this.storyService.getChapterContent(chapterId).subscribe({
      next: (result) => {
        this.episodeLocked = false;
        this.episodeLockReason = null;
        this.episodeCost = result.chapter.coinCost || 0;
        const raw = result.chapter.audioUrl || this.story?.audioUrl || '';
        this.episodeUrl = this.resolveAudioUrl(raw);
        if (!this.episodeUrl) {
          this.audioLoading = false;
          this.toast.push('No audio file for this episode', 'error');
          return;
        }
        // Set src imperatively so empty-string never triggers error
        const el = this.audioRef?.nativeElement;
        if (el) {
          el.src = this.episodeUrl;
          el.load();
        }
      },
      error: (err) => {
        this.audioLoading = false;
        if (err?.status === 403 && err?.error?.locked) {
          this.episodeLocked = true;
          this.episodeLockReason = err.error.chapter?.lockedReason || null;
          this.episodeCost = err.error.chapter?.coinCost || 0;
          return;
        }
        this.toast.push('Could not load episode', 'error');
      }
    });
  }

  private loadChapterMarks(): void {
    if (!this.story || !this.canUseChapterMarks) {
      this.chapterMarks = { chapter: this.currentEpisode, liked: false, bookmarked: false, likeCount: 0, bookmarkCount: 0 };
      return;
    }
    this.chapterMarksLoading = true;
    this.storyService.getChapterMarks(this.story._id, this.currentEpisode).subscribe({
      next: (marks) => { this.chapterMarks = marks; this.chapterMarksLoading = false; },
      error: () => { this.chapterMarksLoading = false; }
    });
  }

  private toggleChapterMark(type: 'like' | 'bookmark', successMessage: string): void {
    if (!this.story || !this.canUseChapterMarks || this.chapterMarksLoading || this.episodeLocked) return;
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
    this.storyService.toggleChapterMark(this.story._id, this.currentEpisode, type).subscribe({
      next: (marks) => { this.chapterMarks = marks; this.chapterMarksLoading = false; this.toast.push(successMessage, 'success'); },
      error: () => { this.chapterMarks = previous; this.chapterMarksLoading = false; }
    });
  }
}
