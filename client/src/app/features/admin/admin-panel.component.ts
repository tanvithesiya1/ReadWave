import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { StoryService } from '../../core/services/story.service';
import { UserService } from '../../core/services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { CommentModel, CreatorStats, Story, TransactionActivity, User, UserListItem } from '../../core/models/types';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ToastService } from '../../core/services/toast.service';
import { StoryCardComponent } from '../../shared/components/story-card/story-card.component';
import { UserCardComponent } from '../../shared/components/user-card/user-card.component';
import { environment } from '../../../environments';
import { ChapterCardComponent } from './components/chapter-card.component';
import { ToggleHeaderComponent, ToggleHeaderOption } from './components/toggle-header.component';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

interface ChapterEditor {
  title: string;
  content: string;
  accessType: 'free' | 'followers' | 'paid';
  coinCost: number;
  audioUrl?: string;
}

interface ChatLine {
  sender: string;
  message: string;
}

interface ChatCharacter {
  name: string;
  image?: string;
  intro?: string;
  side: 'left' | 'right';
}

interface DeletedChapterEntry {
  trashId: number;
  storyId: string;
  chapter: Story['chapters'][number];
  index: number;
  deletedAt: number;
}

interface DeletedStoryEntry {
  trashId: number;
  story: Story;
  deletedAt: number;
}

interface CharacterImageDraft {
  source: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

type InsightCategory = 'likes' | 'comments' | 'coins' | 'followers';

interface InsightFeedItem {
  title: string;
  detail: string;
  meta: string;
}

interface CoinSplitPreview {
  total: number;
  writerShare: number;
  adminShare: number;
}

type InsightSeenCounts = Record<InsightCategory, number>;
type StudioHomeView = 'studio' | 'earnings';

type StudioPanel = 'home' | 'myWorks' | 'createStory' | 'storyDetail' | 'chapterEditor' | 'users' | 'insights';
type UserRoleFilter = 'all' | 'admin' | 'writer' | 'reader';
type UserStoryTypeFilter = 'all' | Story['type'];

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, StoryCardComponent, UserCardComponent, ChapterCardComponent, ToggleHeaderComponent],
  templateUrl: './admin-panel.component.html',
  styleUrl: './admin-panel.component.scss'
})
export class AdminPanelComponent {
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly deletedChaptersStorageKey = 'rw_admin_deleted_chapters_v1';
  private readonly deletedStoriesStorageKey = 'rw_admin_deleted_stories_v1';
  private readonly insightSeenStorageKey = 'rw_admin_insight_seen_counts_v1';

  private allCharacters: Set<string> = new Set();
  characterData: Map<string, ChatCharacter> = new Map();
  showAddCharModal = false;
  showCharacterManager = false;
  newCharName = '';
  newCharIntro = '';
  newCharImage: File | null = null;
  newCharImagePreview = '';
  newCharImageZoom = 1;
  newCharImageOffsetX = 0;
  newCharImageOffsetY = 0;
  private characterNameDrafts: Record<string, string> = {};
  private characterImageDrafts: Record<string, CharacterImageDraft> = {};
  private characterDetailsOpen = new Set<string>();
  deletedChapters: DeletedChapterEntry[] = [];
  deletedStories: DeletedStoryEntry[] = [];
  private deletedChapterCounter = 0;
  private deletedStoryCounter = 0;

  stories: Story[] = [];
  users: User[] = [];
  currentProfileUser: User | null = null;
  insightUsersById: Record<string, UserListItem> = {};
  creatorStats: CreatorStats = { totalCoinsEarned: 0, totalUnlocks: 0, chapterStats: [] };
  recentActivity: TransactionActivity[] = [];
  storyComments: Record<string, CommentModel[]> = {};
  selectedInsightCategory: InsightCategory = 'likes';
  private insightSeenCounts: InsightSeenCounts = {
    likes: 0,
    comments: 0,
    coins: 0,
    followers: 0
  };
  userSearchQuery = '';
  userRoleFilter: UserRoleFilter = 'all';
  userStoryTypeFilter: UserStoryTypeFilter = 'all';
  showModal = false;
  pendingDeleteId = '';
  editingStoryId = '';
  selectedStory: Story | null = null;
  editingChapterIndex: number | null = null;
  editingChatLineIndex: number | null = 0;
  inlineEditingChatLineIndex: number | null = null;
  activePanel: StudioPanel = 'home';
  homeView: StudioHomeView = 'studio';
  panelHistory: StudioPanel[] = [];
  showStoryDetails = false;
  readonly homeViewTabs: ToggleHeaderOption[] = [
    { label: 'Studio', value: 'studio', description: 'Workspace overview' },
    { label: 'Earnings', value: 'earnings', description: 'Chapter performance' }
  ];

  form = {
    title: '',
    author: this.auth.currentUser()?.name || '',
    description: '',
    genre: 'Fantasy',
    type: 'novel' as Story['type'],
    audioUrl: '',
    status: 'ongoing' as 'ongoing' | 'completed',
    featured: false,
    trending: false,
    isPremium: false
  };

  coverFile: File | null = null;
  novelChapters: ChapterEditor[] = [this.newChapter('Chapter 1')];
  chatLines: ChatLine[] = [this.newChatLine('ASIDE')];
  chatChapterTitle = 'Chat Thread';
  chatChapterAccessType: 'free' | 'followers' | 'paid' = 'free';
  chatChapterCoinCost = 0;
  audioEpisodes: ChapterEditor[] = [this.newChapter('Episode 1')];

  constructor() {
    this.restoreInsightSeenCounts();
    this.restoreTrashState();
    this.reload();
    this.route.queryParams.subscribe(params => {
      this.applyRouteState(params);
    });
  }

  reload(): void {
    this.pruneExpiredTrash();
    this.storyService.getStories().subscribe((stories) => {
      this.stories = stories;
      this.loadInsightComments();
      this.loadInsightUserDirectory();
      this.ensureMyWorksTypeHasData();
      // Re-apply route state after stories load (important on full page refresh).
      this.applyRouteState(this.route.snapshot.queryParams);
    });
    this.userService.me().subscribe({
      next: (user) => {
        this.currentProfileUser = user;
        this.auth.updateUser(user);
        this.loadInsightUserDirectory();
      },
      error: () => {
        this.currentProfileUser = null;
      }
    });
    if (this.isAdmin) {
      this.userService.getUsers().subscribe({
        next: (users) => (this.users = users),
        error: () => {
          this.users = [];
        }
      });
    } else {
      this.users = [];
    }
    this.userService.getCreatorStats().subscribe({
      next: (stats) => (this.creatorStats = stats),
      error: () => {}
    });
    this.userService.getRecentActivity().subscribe({
      next: (activity) => (this.recentActivity = activity),
      error: () => {
        this.recentActivity = [];
      }
    });
  }

  onCover(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.coverFile = input.files?.[0] || null;
  }

  onAudioFile(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!this.audioEpisodes[index]) {
      this.audioEpisodes[index] = this.newChapter(`Episode ${index + 1}`);
    }

    this.storyService.uploadAudio(file).subscribe({
      next: (audioUrl) => {
        this.audioEpisodes[index].audioUrl = audioUrl;
        this.toast.push('Audio file uploaded', 'success');
      },
      error: (err) => {
        this.toast.push(err.error?.message || 'Audio upload failed', 'error');
      }
    });
  }

  setType(type: Story['type']): void {
    this.form.type = type;
    // Don't change panel or reset - just update type
  }

  addNovelChapter(): void {
    this.novelChapters = [...this.novelChapters, this.newChapter(`Chapter ${this.novelChapters.length + 1}`)];
  }

  removeNovelChapter(index: number): void {
    if (this.novelChapters.length === 1) return;
    this.novelChapters = this.novelChapters.filter((_, i) => i !== index);
  }

  addChatLine(): void {
    const currentLineIndex = this.editingChatLineIndex ?? 0;
    if (!this.chatLines[currentLineIndex]?.message?.trim()) {
      return;
    }
    const sender = this.chatLines[currentLineIndex]?.sender?.trim()
      ? this.chatLines[currentLineIndex].sender
      : (this.chatCharacters.length ? this.chatCharacters[0] : 'ASIDE');
    this.chatLines = [...this.chatLines, this.newChatLine(sender)];
    this.syncCharactersFromLines();
    this.editingChatLineIndex = this.chatLines.length - 1;
  }

  removeChatLine(index: number): void {
    if (this.chatLines.length === 1) return;
    this.chatLines = this.chatLines.filter((_, i) => i !== index);
    this.syncCharactersFromLines();
  }

  addAudioEpisode(): void {
    this.audioEpisodes = [...this.audioEpisodes, this.newChapter(`Episode ${this.audioEpisodes.length + 1}`)];
  }

  removeAudioEpisode(index: number): void {
    if (this.audioEpisodes.length === 1) return;
    this.audioEpisodes = this.audioEpisodes.filter((_, i) => i !== index);
  }

  coinSplitPreview(coinCost: number | string | null | undefined): CoinSplitPreview {
    const normalizedCost = Math.max(5, Number(coinCost || 0));
    const total = Number.isFinite(normalizedCost) ? normalizedCost : 5;
    const adminShare = Math.floor(total * 0.2);
    const writerShare = total - adminShare;

    return {
      total,
      writerShare,
      adminShare
    };
  }

  submitStory(): void {
    if (!this.form.title.trim() || !this.form.author.trim() || !this.form.description.trim()) {
      this.toast.push('Title, author and description are required', 'error');
      return;
    }

    const chapters = this.buildChaptersPayload();
    if (!chapters.length) {
      this.toast.push('Please add content before saving', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('title', this.form.title.trim());
    fd.append('author', this.form.author.trim());
    fd.append('description', this.form.description.trim());
    fd.append('genre', this.form.genre);
    fd.append('type', this.form.type);
    fd.append('audioUrl', this.form.audioUrl.trim());
    fd.append('status', this.form.status);
    fd.append('featured', String(this.form.featured));
    fd.append('trending', String(this.form.trending));
    fd.append('isPremium', String(this.form.isPremium));
    fd.append('chapters', JSON.stringify(chapters));
    fd.append('chatCharacters', JSON.stringify(this.form.type === 'chat' ? this.serializeChatCharacters() : []));

    if (this.coverFile) fd.append('coverImage', this.coverFile);

    const request = this.editingStoryId
      ? this.storyService.updateStory(this.editingStoryId, fd)
      : this.storyService.addStory(fd);

    request.subscribe(() => {
      this.toast.push(this.editingStoryId ? 'Story updated' : 'Story published', 'success');
      this.resetEditor();
      this.reload();
    });
  }

  editStory(story: Story): void {
    this.editingStoryId = story._id;
    this.form = {
      title: story.title,
      author: story.author,
      description: story.description,
      genre: story.genre,
      type: story.type,
      audioUrl: story.audioUrl || '',
      status: story.status || 'ongoing',
      featured: !!story.featured,
      trending: !!story.trending,
      isPremium: !!story.isPremium
    };

    if (story.type === 'chat') {
      this.hydrateCharactersFromStory(story);
      this.chatLines = this.parseChatLines(story.chapters, 0);
      this.syncCharactersFromLines();
      this.chatChapterTitle = story.chapters?.[0]?.title || 'Chat Thread';
      this.chatChapterAccessType = story.chapters?.[0]?.accessType || (story.chapters?.[0]?.isPremium ? 'paid' : 'free');
      this.chatChapterCoinCost = story.chapters?.[0]?.coinCost ?? story.chapters?.[0]?.coins ?? 0;
      this.editingChatLineIndex = 0;
    } else if (story.type === 'audio') {
      this.allCharacters.clear();
      this.characterData.clear();
      this.audioEpisodes = this.parseChapters(story.chapters, 'Episode');
    } else {
      this.allCharacters.clear();
      this.characterData.clear();
      this.novelChapters = this.parseChapters(story.chapters, 'Chapter');
    }
    this.showStoryDetails = true;
  }

  cancelEdit(): void {
    this.resetEditor();
  }

  askDelete(id: string): void {
    this.pendingDeleteId = id;
    this.showModal = true;
  }

  deleteStory(): void {
    this.storyService.deleteStory(this.pendingDeleteId).subscribe(() => {
      this.toast.push('Story deleted', 'success');
      this.showModal = false;
      this.reload();
    });
  }

  deleteUser(id: string): void {
    this.toast.push('User removal is disabled for admins', 'error');
  }

  deleteStoryWithUndo(story: Story, event?: Event): void {
    event?.stopPropagation();
    const trashEntry: DeletedStoryEntry = {
      trashId: ++this.deletedStoryCounter,
      story: { ...story, chapters: [...(story.chapters || [])], chatCharacters: [...(story.chatCharacters || [])] },
      deletedAt: Date.now()
    };
    this.deletedStories = [...this.deletedStories, trashEntry];
    this.persistDeletedStories();

    this.storyService.deleteStory(story._id).subscribe({
      next: () => {
        this.toast.push('Story deleted. Undo available for 24 hours.', 'success');
        if (this.selectedStory?._id === story._id) this.selectedStory = null;
        this.reload();
        setTimeout(() => {
          this.deletedStories = this.deletedStories.filter((d) => d.trashId !== trashEntry.trashId);
          this.persistDeletedStories();
        }, 86400000);
      },
      error: () => {
        this.deletedStories = this.deletedStories.filter((d) => d.trashId !== trashEntry.trashId);
        this.persistDeletedStories();
        this.toast.push('Failed to delete story', 'error');
      }
    });
  }

  get chatCharacters(): string[] {
    return Array.from(this.allCharacters).slice(0, 8);
  }

  setCharacter(char: string): void {
    if (this.editingChatLineIndex !== null && this.editingChatLineIndex >= 0 && this.editingChatLineIndex < this.chatLines.length) {
      this.chatLines[this.editingChatLineIndex].sender = char;
    }
  }

  addNewCharacter(): void {
    this.newCharName = '';
    this.newCharIntro = '';
    this.newCharImage = null;
    this.clearNewCharImagePreview();
    this.resetNewCharImageAdjustments();
    this.showAddCharModal = true;
  }

  closeAddCharacterModal(): void {
    this.showAddCharModal = false;
    this.newCharName = '';
    this.newCharIntro = '';
    this.newCharImage = null;
    this.clearNewCharImagePreview();
    this.resetNewCharImageAdjustments();
  }

  openCharacterManager(event?: Event): void {
    event?.stopPropagation();
    this.showCharacterManager = true;
  }

  closeCharacterManager(): void {
    this.showCharacterManager = false;
    this.characterDetailsOpen.clear();
    this.characterNameDrafts = {};
    this.characterImageDrafts = {};
  }

  toggleCharacterManager(): void {
    if (this.showCharacterManager) {
      this.closeCharacterManager();
    } else {
      this.openCharacterManager();
    }
  }

  onCharImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.newCharImage = input.files?.[0] || null;
    this.clearNewCharImagePreview();
    this.resetNewCharImageAdjustments();
    if (this.newCharImage) {
      this.newCharImagePreview = URL.createObjectURL(this.newCharImage);
    }
  }

  saveNewCharacter(): void {
    if (!this.newCharName.trim()) {
      this.toast.push('Please enter character name', 'error');
      return;
    }
    const charName = this.newCharName.trim();
    if (this.allCharacters.has(charName)) {
      this.toast.push('Character name already exists', 'error');
      return;
    }
    const completeCreate = (image?: string): void => {
      this.allCharacters.add(charName);
      this.characterData.set(charName, {
        name: charName,
        intro: this.newCharIntro.trim() || undefined,
        image,
        side: 'left'
      });
      this.chatLines.push(this.newChatLine(charName));
      this.editingChatLineIndex = this.chatLines.length - 1;
      this.closeAddCharacterModal();
    };

    if (!this.newCharImage) {
      completeCreate();
      return;
    }

    this.readFileAsDataUrl(this.newCharImage)
      .then((image) => this.renderAdjustedAvatar(image, this.newCharImageZoom, this.newCharImageOffsetX, this.newCharImageOffsetY, 'cover'))
      .then((image) => completeCreate(image))
      .catch(() => {
        this.toast.push('Image upload failed, character added without image', 'error');
        completeCreate();
      });
  }

  private clearNewCharImagePreview(): void {
    if (this.newCharImagePreview?.startsWith('blob:')) {
      URL.revokeObjectURL(this.newCharImagePreview);
    }
    this.newCharImagePreview = '';
  }

  get newCharPreviewTransform(): string {
    return `translate(${this.newCharImageOffsetX}%, ${this.newCharImageOffsetY}%) scale(${this.newCharImageZoom})`;
  }

  onNewCharAdjustChange(): void {
    // Intentionally no clamping: writers should be able to adjust freely.
  }

  private resetNewCharImageAdjustments(): void {
    this.newCharImageZoom = 1;
    this.newCharImageOffsetX = 0;
    this.newCharImageOffsetY = 0;
  }

  private async renderAdjustedAvatar(
    sourceDataUrl: string,
    zoom: number,
    offsetX: number,
    offsetY: number,
    fit: 'cover' | 'contain'
  ): Promise<string> {
    const img = await this.loadImage(sourceDataUrl);
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return sourceDataUrl;

    const baseScale = fit === 'cover'
      ? Math.max(size / img.width, size / img.height)
      : Math.min(size / img.width, size / img.height);
    const scale = baseScale * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const centerX = size / 2 + (offsetX / 100) * (size / 2);
    const centerY = size / 2 + (offsetY / 100) * (size / 2);
    const drawX = centerX - drawW / 2;
    const drawY = centerY - drawH / 2;

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    return canvas.toDataURL('image/png');
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = src;
    });
  }

  get allCharacterCards(): ChatCharacter[] {
    return this.chatCharacters.map((name) => {
      const data = this.characterData.get(name);
      return {
        name,
        intro: data?.intro,
        image: data?.image,
        side: data?.side || 'left'
      };
    });
  }

  trackByCharacterName(_: number, character: ChatCharacter): string {
    return character.name;
  }

  renameCharacter(oldName: string, nextNameRaw: string): void {
    const newName = nextNameRaw.trim();
    if (!newName || newName === oldName) return;

    if (this.allCharacters.has(newName)) {
      this.toast.push('Character name already exists', 'error');
      return;
    }

    const existing = this.characterData.get(oldName);
    this.characterData.delete(oldName);
    this.characterData.set(newName, {
      name: newName,
      intro: existing?.intro,
      image: existing?.image,
      side: existing?.side || 'left'
    });

    this.allCharacters.delete(oldName);
    this.allCharacters.add(newName);

    this.chatLines = this.chatLines.map((line) =>
      line.sender === oldName ? { ...line, sender: newName } : line
    );
    this.syncCharactersFromLines();

    if (this.characterDetailsOpen.has(oldName)) {
      this.characterDetailsOpen.delete(oldName);
      this.characterDetailsOpen.add(newName);
    }
  }

  characterNameValue(name: string): string {
    return this.characterNameDrafts[name] ?? name;
  }

  onCharacterNameInput(name: string, value: string): void {
    this.characterNameDrafts[name] = value;
  }

  commitCharacterName(oldName: string): void {
    const draft = (this.characterNameDrafts[oldName] ?? oldName).trim();
    delete this.characterNameDrafts[oldName];
    this.renameCharacter(oldName, draft);
  }

  updateCharacterImage(name: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.readFileAsDataUrl(file)
      .then((source) => {
        this.characterImageDrafts[name] = {
          source,
          zoom: 1,
          offsetX: 0,
          offsetY: 0
        };
        this.characterDetailsOpen.add(name);
      })
      .catch(() => {
        this.toast.push('Could not read image file', 'error');
      });
  }

  hasCharacterImageDraft(name: string): boolean {
    return !!this.characterImageDrafts[name];
  }

  characterImageDraftSrc(name: string): string {
    return this.characterImageDrafts[name]?.source || '';
  }

  characterImageDraftTransform(name: string): string {
    const draft = this.characterImageDrafts[name];
    if (!draft) return 'translate(0%, 0%) scale(1)';
    return `translate(${draft.offsetX}%, ${draft.offsetY}%) scale(${draft.zoom})`;
  }

  characterImageDraftZoom(name: string): number {
    return this.characterImageDrafts[name]?.zoom ?? 1;
  }

  characterImageDraftOffsetX(name: string): number {
    return this.characterImageDrafts[name]?.offsetX ?? 0;
  }

  characterImageDraftOffsetY(name: string): number {
    return this.characterImageDrafts[name]?.offsetY ?? 0;
  }

  updateCharacterImageDraft(name: string, patch: Partial<CharacterImageDraft>): void {
    const current = this.characterImageDrafts[name];
    if (!current) return;
    this.characterImageDrafts[name] = { ...current, ...patch };
  }

  applyCharacterImageDraft(name: string): void {
    const draft = this.characterImageDrafts[name];
    if (!draft?.source) return;
    this.renderAdjustedAvatar(draft.source, draft.zoom, draft.offsetX, draft.offsetY, 'contain')
      .then((image) => {
        const existing = this.characterData.get(name);
        this.characterData.set(name, {
          name,
          intro: existing?.intro,
          side: existing?.side || 'left',
          image
        });
        delete this.characterImageDrafts[name];
      })
      .catch(() => this.toast.push('Could not apply image changes', 'error'));
  }

  cancelCharacterImageDraft(name: string): void {
    delete this.characterImageDrafts[name];
  }

  onCharacterImageError(name: string): void {
    const existing = this.characterData.get(name);
    if (!existing?.image) return;
    this.characterData.set(name, {
      ...existing,
      image: undefined
    });
  }

  setCharacterSideValue(name: string, side: 'left' | 'right'): void {
    const existing = this.characterData.get(name);
    this.characterData.set(name, {
      name,
      intro: existing?.intro,
      image: existing?.image,
      side
    });
  }

  startEditChatLine(index: number, event?: Event): void {
    event?.stopPropagation();
    this.editingChatLineIndex = index;
    this.inlineEditingChatLineIndex = index;
  }

  stopInlineEdit(event?: Event): void {
    event?.stopPropagation();
    this.inlineEditingChatLineIndex = null;
  }

  setLineSide(index: number, side: 'left' | 'right', event?: Event): void {
    event?.stopPropagation();
    const sender = this.chatLines[index]?.sender;
    if (!sender || sender === 'ASIDE') return;
    this.setCharacterSideValue(sender, side);
  }

  toggleCharacterDetails(name: string): void {
    if (this.characterDetailsOpen.has(name)) {
      this.characterDetailsOpen.delete(name);
      return;
    }
    this.characterDetailsOpen.add(name);
  }

  isCharacterDetailsOpen(name: string): boolean {
    return this.characterDetailsOpen.has(name);
  }

  updateCharacterIntro(name: string, introRaw: string): void {
    const intro = introRaw.trim();
    const existing = this.characterData.get(name);
    this.characterData.set(name, {
      name,
      side: existing?.side || 'left',
      image: existing?.image,
      intro: intro || undefined
    });
  }

  removeCharacter(name: string): void {
    this.allCharacters.delete(name);
    this.characterData.delete(name);
    delete this.characterImageDrafts[name];
    this.chatLines = this.chatLines.map((line) => {
      if (line.sender === name) {
        return { ...line, sender: 'ASIDE' };
      }
      return line;
    });
    this.syncCharactersFromLines();
    this.toast.push('Character removed', 'success');
  }

  toggleCharacterSide(char: string): void {
    const charData = this.characterData.get(char);
    if (charData) {
      charData.side = charData.side === 'left' ? 'right' : 'left';
    }
  }

  isCharacterOnRight(sender: string): boolean {
    return this.characterData.get(sender)?.side === 'right';
  }

  avatarInitial(name: string): string {
    return (name?.trim()?.charAt(0) || 'A').toUpperCase();
  }

  userInitials(name?: string): string {
    if (!name) return 'RW';
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || 'RW';
  }

  userPhotoUrl(user: User): string {
    const raw = (user.photo || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') return '';
    if (raw.startsWith('data:image/')) return raw;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) return `${environment.fileUrl}${normalized}`;
    return `${environment.fileUrl}/${normalized}`;
  }

  userRoleLabel(user: User): string {
    if (user.role === 'admin') return 'Admin';
    return this.storiesForUser(user._id).length > 0 ? 'Writer' : 'Reader';
  }

  setUserRoleFilter(filter: UserRoleFilter): void {
    this.userRoleFilter = filter;
  }

  setUserStoryTypeFilter(filter: UserStoryTypeFilter): void {
    this.userStoryTypeFilter = filter;
  }

  setUserSearchQuery(value: string): void {
    this.userSearchQuery = value;
  }

  userCountByRole(filter: Exclude<UserRoleFilter, 'all'>): number {
    return this.users.filter((user) => this.userRoleLabel(user).toLowerCase() === filter).length;
  }

  userCountByStoryType(filter: Exclude<UserStoryTypeFilter, 'all'>): number {
    return this.users.filter((user) => this.storiesForUser(user._id).some((story) => story.type === filter)).length;
  }

  get analyticsStories(): Story[] {
    return this.isAdmin ? this.stories : this.myStories;
  }

  storyTotalLikes(story: Story): number {
    return (story.likes?.length || 0) + (story.chapterLikeCount || 0);
  }

  get totalStoryLikes(): number {
    return this.analyticsStories.reduce((sum, story) => sum + (story.likes?.length || 0), 0);
  }

  get totalChapterLikes(): number {
    return this.analyticsStories.reduce((sum, story) => sum + (story.chapterLikeCount || 0), 0);
  }

  get totalEngagementLikes(): number {
    return this.analyticsStories.reduce((sum, story) => sum + this.storyTotalLikes(story), 0);
  }

  get totalComments(): number {
    return this.analyticsStories.reduce((sum, story) => sum + (story.commentCount || 0), 0);
  }

  get totalCoinsTracked(): number {
    if (this.users.length) {
      return this.users.reduce((sum, user) => sum + (user.coins || 0), 0);
    }
    return this.creatorStats.totalCoinsEarned;
  }

  get totalFollowersTracked(): number {
    return this.users.reduce((sum, user) => sum + (user.followersCount || user.followers?.length || 0), 0);
  }

  selectInsightCategory(category: InsightCategory): void {
    this.selectedInsightCategory = category;
    this.markInsightCategorySeen(category);
  }

  isInsightCategory(category: InsightCategory): boolean {
    return this.selectedInsightCategory === category;
  }

  insightCardHint(category: InsightCategory): string {
    if (category === 'likes') return 'See who liked your books and chapters';
    if (category === 'comments') return 'See who commented on your posts';
    if (category === 'coins') return 'See what you spent and what you earned';
    return 'See who followed your profile';
  }

  insightCardTitle(category: InsightCategory): string {
    if (category === 'likes') return 'Likes';
    if (category === 'comments') return 'Comments';
    if (category === 'coins') return 'Coins';
    return 'Followers';
  }

  insightCardIcon(category: InsightCategory): string {
    if (category === 'likes') return '♡';
    if (category === 'comments') return '💬';
    if (category === 'coins') return '💰';
    return '👥';
  }

  unreadInsightCount(category: InsightCategory): number {
    const total = this.totalInsightCount(category);
    const seen = this.insightSeenCounts[category] || 0;
    return Math.max(total - seen, 0);
  }

  get selectedInsightTitle(): string {
    return this.insightCardTitle(this.selectedInsightCategory);
  }

  get selectedInsightFeed(): InsightFeedItem[] {
    if (this.selectedInsightCategory === 'likes') return this.likeInsightFeed;
    if (this.selectedInsightCategory === 'comments') return this.commentInsightFeed;
    if (this.selectedInsightCategory === 'coins') return this.coinInsightFeed;
    return this.followerInsightFeed;
  }

  get likeInsightFeed(): InsightFeedItem[] {
    const items: InsightFeedItem[] = [];

    for (const story of this.myStories) {
      for (const likerId of story.likes || []) {
        items.push({
          title: `${this.userNameById(likerId)} liked your book`,
          detail: `"${story.title}" received a story like.`,
          meta: this.relativeTime(story.createdAt)
        });
      }

      if ((story.chapterLikeCount || 0) > 0) {
        items.push({
          title: `Readers liked your chapters`,
          detail: `${story.chapterLikeCount} chapter like${story.chapterLikeCount === 1 ? '' : 's'} on "${story.title}".`,
          meta: this.relativeTime(story.createdAt)
        });
      }
    }

    return items.slice(0, 12);
  }

  get commentInsightFeed(): InsightFeedItem[] {
    const items: InsightFeedItem[] = [];

    for (const story of this.myStories) {
      const comments = this.storyComments[story._id] || [];
      for (const comment of comments) {
        items.push({
          title: `${comment.user?.name || 'A reader'} commented on your post`,
          detail: comment.content ? `"${comment.content}" · ${story.title}` : `New comment on "${story.title}".`,
          meta: this.relativeTime(comment.createdAt)
        });
      }

      if (!comments.length && (story.commentCount || 0) > 0) {
        items.push({
          title: `New comments on your story`,
          detail: `"${story.title}" has ${story.commentCount} comment${story.commentCount === 1 ? '' : 's'}.`,
          meta: this.relativeTime(story.createdAt)
        });
      }
    }

    return items.slice(0, 12);
  }

  get coinInsightFeed(): InsightFeedItem[] {
    return this.recentActivity.slice(0, 12).map((activity) => ({
      title: activity.type === 'earn' ? `You got ${activity.amount} coins` : `You spent ${activity.amount} coins`,
      detail:
        activity.source === 'daily_login'
          ? 'Daily login reward was added to your wallet.'
          : activity.storyTitle
            ? `${activity.type === 'earn' ? 'From' : 'For'} ${activity.storyTitle}${activity.chapterTitle ? ` · ${activity.chapterTitle}` : ''}`
            : 'Coin activity updated.',
      meta: this.relativeTime(activity.createdAt)
    }));
  }

  get followerInsightFeed(): InsightFeedItem[] {
    const currentUser = this.currentProfileUser || this.users.find((user) => user._id === this.currentUserId) || this.auth.currentUser();
    return (currentUser?.followers || []).slice(0, 12).map((follower) => {
      const followerId = typeof follower === 'string' ? follower : follower?._id;
      return {
      title: `${this.userNameById(followerId || '')} followed you`,
      detail: 'They can now keep up with your latest stories and follower-only chapters.',
      meta: 'Recent'
    };
    });
  }

  activeUserRoleFilterLabel(): string {
    if (this.userRoleFilter === 'all') return 'All Roles';
    if (this.userRoleFilter === 'admin') return 'Admin';
    if (this.userRoleFilter === 'reader') return 'Readers';
    return 'Writers';
  }

  activeUserStoryFilterLabel(): string {
    if (this.userStoryTypeFilter === 'all') return 'All Stories';
    if (this.userStoryTypeFilter === 'novel') return 'Novel';
    if (this.userStoryTypeFilter === 'audio') return 'Audio';
    return 'Chat Story';
  }

  get filteredUsers(): User[] {
    return [...this.users]
      .filter((user) => this.matchesUserSearch(user))
      .filter((user) => this.matchesUserRoleFilter(user))
      .filter((user) => this.matchesUserStoryTypeFilter(user))
      .sort((a, b) => {
        const rankDiff = this.userSortRank(a) - this.userSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name);
      });
  }

  compactNumber(value: number): string {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
    return String(value);
  }

  coverUrl(story: Story): string {
    const raw = (story.coverImage || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') {
      return this.fallbackCoverUrl(story);
    }
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const normalized = raw.replace(/\\/g, '/');
    if (normalized.startsWith('/')) {
      return `${environment.fileUrl}${normalized}`;
    }
    return `${environment.fileUrl}/${normalized}`;
  }

  coverBackground(story: Story): string {
    const primary = this.coverUrl(story);
    const fallback = this.fallbackCoverUrl(story);
    const wrap = (url: string) => `url("${url.replace(/"/g, '\\"')}")`;
    if (primary === fallback) return wrap(fallback);
    return `${wrap(primary)}, ${wrap(fallback)}`;
  }

  private fallbackCoverUrl(story: Story): string {
    return `/assets/covers/cover-${(this.titleSeed(story.title) % 8) + 1}.svg`;
  }

  private navigateToPanel(panel: StudioPanel): void {
    this.activePanel = panel;
    const queryParams: any = { panel };

    if ((panel === 'storyDetail' || panel === 'chapterEditor') && this.selectedStory) {
      queryParams.storyId = this.selectedStory._id;
    } else {
      queryParams.storyId = null;
    }

    if (panel === 'chapterEditor' && this.editingChapterIndex !== null) {
      queryParams.chapterIndex = this.editingChapterIndex;
    } else {
      queryParams.chapterIndex = null;
    }

    this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });

    if (panel === 'home') {
      this.selectedStory = null;
      this.editingChapterIndex = null;
      this.editingChatLineIndex = 0;
    }
  }

  setPanel(panel: StudioPanel, options?: { addToHistory?: boolean }): void {
    const resolvedPanel = panel === 'users' && !this.isAdmin ? 'home' : panel;
    const addToHistory = options?.addToHistory ?? true;

    if (addToHistory && resolvedPanel !== this.activePanel) {
      this.panelHistory = [...this.panelHistory, this.activePanel];
    }

    this.navigateToPanel(resolvedPanel);
  }

  setHomeView(view: StudioHomeView): void {
    this.homeView = view;
  }

  goBack(): void {
    const previousPanel = this.panelHistory.pop();
    this.navigateToPanel(previousPanel || 'home');
  }

  goToMyWorks(type?: Story['type']): void {
    if (type) this.form.type = type;
    this.setPanel('myWorks');
  }

  viewStoryDetail(story: Story): void {
    this.selectedStory = story;
    this.form.type = story.type;
    this.setPanel('storyDetail');
  }

  storyAuthorName(storyId: string): string {
    return this.stories.find((story) => story._id === storyId)?.author || 'Unknown author';
  }

  openStoryFromStats(storyId: string): void {
    if (!storyId) return;
    this.router.navigate(['/stories', storyId]);
  }

  openAuthorFromStats(storyId: string): void {
    const story = this.stories.find((entry) => entry._id === storyId);
    if (!story?.author) return;
    this.router.navigate(['/authors', story.author]);
  }

  manageStoryFromStats(storyId: string): void {
    const story = this.stories.find((entry) => entry._id === storyId);
    if (!story) return;
    this.viewStoryDetail(story);
  }

  startNewStory(type: Story['type']): void {
    this.form.type = type;
    this.goToMyWorks(type);
  }

  saveStoryInfo(): void {
    if (!this.form.title.trim() || !this.form.author.trim() || !this.form.description.trim()) {
      this.toast.push('Please fill all required fields', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('title', this.form.title.trim());
    fd.append('author', this.form.author.trim());
    fd.append('description', this.form.description.trim());
    fd.append('genre', this.form.genre);
    fd.append('type', this.form.type);
    fd.append('audioUrl', this.form.audioUrl.trim());
    fd.append('status', this.form.status);
    fd.append('featured', String(this.form.featured));
    fd.append('trending', String(this.form.trending));
    fd.append('isPremium', String(this.form.isPremium));
    const sourceStory = this.editingStoryId
      ? this.stories.find((s) => s._id === this.editingStoryId) || this.selectedStory
      : null;
    const preservedChapters = sourceStory?.chapters || [];
    const preservedChatCharacters = this.form.type === 'chat'
      ? (sourceStory?.chatCharacters || this.serializeChatCharacters())
      : [];

    fd.append('chapters', JSON.stringify(preservedChapters));
    fd.append('chatCharacters', JSON.stringify(preservedChatCharacters));

    if (this.coverFile) fd.append('coverImage', this.coverFile);

    const request = this.editingStoryId
      ? this.storyService.updateStory(this.editingStoryId, fd)
      : this.storyService.addStory(fd);

    request.subscribe((story) => {
      this.toast.push(this.editingStoryId ? 'Story updated' : 'Story created', 'success');
      const updatedStoryId = story._id;
      this.reload();
      setTimeout(() => {
        this.selectedStory = this.stories.find((s) => s._id === updatedStoryId) || null;
        if (this.selectedStory) {
          this.setPanel('storyDetail', { addToHistory: false });
        }
      }, 500);
    });
  }

  editStoryInfo(): void {
    if (!this.selectedStory) return;
    this.editStory(this.selectedStory);
    this.setPanel('createStory');
  }

  openChapterEditor(index: number): void {
    if (!this.selectedStory) return;
    this.editStory(this.selectedStory);
    this.editingChapterIndex = index;
    if (this.form.type === 'chat') {
      this.hydrateCharactersFromStory(this.selectedStory);
      this.chatLines = this.parseChatLines(this.selectedStory.chapters, index);
      this.syncCharactersFromLines();
      this.chatChapterTitle = this.selectedStory.chapters?.[index]?.title || `Chat Thread ${index + 1}`;
      this.chatChapterAccessType = this.selectedStory.chapters?.[index]?.accessType || (this.selectedStory.chapters?.[index]?.isPremium ? 'paid' : 'free');
      this.chatChapterCoinCost = this.selectedStory.chapters?.[index]?.coinCost ?? this.selectedStory.chapters?.[index]?.coins ?? 0;
      this.editingChatLineIndex = 0;
      this.inlineEditingChatLineIndex = null;
    }
    this.setPanel('chapterEditor');
  }

  createNewChapter(): void {
    if (!this.ensureSelectedStoryContext()) {
      this.toast.push('Story context not loaded. Open the story again and retry.', 'error');
      return;
    }
    const story = this.selectedStory!;
    this.editStory(story);
    const nextIndex = story.chapters?.length || 0;
    this.editingChapterIndex = nextIndex;
    if (this.form.type === 'audio' && !this.audioEpisodes[nextIndex]) {
      this.audioEpisodes = [...this.audioEpisodes, this.newChapter(`Episode ${nextIndex + 1}`)];
    }
    if (this.form.type === 'novel' && !this.novelChapters[nextIndex]) {
      this.novelChapters = [...this.novelChapters, this.newChapter(`Chapter ${nextIndex + 1}`)];
    }
    this.showCharacterManager = false;
    this.setPanel('chapterEditor');
  }

  saveChapter(): void {
    if (!this.ensureSelectedStoryContext()) {
      this.toast.push('Story context not loaded. Open the chapter again and retry.', 'error');
      return;
    }
    const story = this.selectedStory!;
    let chapterToSave: ChapterEditor | null = null;

    if (this.form.type === 'chat') {
      const chapters = this.buildChaptersPayload();
      if (!chapters.length) {
        this.toast.push('Please add content', 'error');
        return;
      }
      chapterToSave = chapters[0];
    } else if (this.form.type === 'novel') {
      const index = this.editingChapterIndex ?? -1;
      const draft = this.novelChapters[index];
      if (!draft || !draft.title.trim() || !draft.content.trim()) {
        this.toast.push('Please add content', 'error');
        return;
      }
      chapterToSave = {
        title: draft.title.trim(),
        content: draft.content.trim(),
        accessType: draft.accessType || 'free',
        coinCost: draft.accessType === 'paid' ? Math.max(5, Number(draft.coinCost || 5)) : 0
      };
    } else {
      const index = this.editingChapterIndex ?? -1;
      const draft = this.audioEpisodes[index];
      if (!draft || !draft.title.trim()) {
        this.toast.push('Please add episode title', 'error');
        return;
      }
      if (!draft.audioUrl?.trim()) {
        this.toast.push('Please add audio URL', 'error');
        return;
      }
      chapterToSave = {
        title: draft.title.trim(),
        content: '',
        accessType: draft.accessType || 'free',
        coinCost: draft.accessType === 'paid' ? Math.max(5, Number(draft.coinCost || 5)) : 0,
        audioUrl: draft.audioUrl.trim()
      };
    }

    let allChapters = [...(story.chapters || [])];
    
    // If editing existing chapter, update it
    if (this.editingChapterIndex !== null && this.editingChapterIndex < allChapters.length) {
      allChapters[this.editingChapterIndex] = chapterToSave;
    } else {
      // Otherwise append only the new draft chapter
      allChapters = [...allChapters, chapterToSave];
    }

    const fd = new FormData();
    fd.append('title', story.title);
    fd.append('author', story.author);
    fd.append('description', story.description);
    fd.append('genre', story.genre);
    fd.append('type', story.type);
    fd.append('audioUrl', story.audioUrl || '');
    fd.append('status', story.status || 'ongoing');
    fd.append('featured', String(story.featured || false));
    fd.append('trending', String(story.trending || false));
    fd.append('isPremium', String(story.isPremium || false));
    fd.append('chapters', JSON.stringify(allChapters));
    fd.append('chatCharacters', JSON.stringify(story.type === 'chat' ? this.serializeChatCharacters() : []));

    this.storyService.updateStory(story._id, fd).subscribe({
      next: () => {
        this.toast.push('Chapter saved', 'success');
        this.reload();
        setTimeout(() => {
          this.selectedStory = this.stories.find(s => s._id === story._id) || null;
          this.goBack();
          this.novelChapters = [this.newChapter('Chapter 1')];
          this.chatLines = [this.newChatLine('ASIDE')];
          this.syncCharactersFromLines();
          this.chatChapterTitle = 'Chat Thread';
          this.editingChatLineIndex = 0;
          this.inlineEditingChatLineIndex = null;
          this.audioEpisodes = [this.newChapter('Episode 1')];
        }, 500);
      },
      error: (err) => {
        this.toast.push(err?.error?.message || 'Failed to save chapter', 'error');
      }
    });
  }

  publishStory(): void {
    if (!this.selectedStory) return;

    const fd = new FormData();
    fd.append('title', this.selectedStory.title);
    fd.append('author', this.selectedStory.author);
    fd.append('description', this.selectedStory.description);
    fd.append('genre', this.selectedStory.genre);
    fd.append('type', this.selectedStory.type);
    fd.append('audioUrl', this.selectedStory.audioUrl || '');
    fd.append('status', 'completed');
    fd.append('featured', String(this.selectedStory.featured || false));
    fd.append('trending', String(this.selectedStory.trending || false));
    fd.append('isPremium', String(this.selectedStory.isPremium || false));
    fd.append('chapters', JSON.stringify(this.selectedStory.chapters || []));
    fd.append('chatCharacters', JSON.stringify(this.selectedStory.type === 'chat' ? this.serializeChatCharacters() : []));

    this.storyService.updateStory(this.selectedStory._id, fd).subscribe(() => {
      this.toast.push('Story published', 'success');
      this.reload();
      this.setPanel('myWorks');
    });
  }

  deleteChapter(index: number): void {
    if (!this.selectedStory) return;
    
    const allChapters = [...(this.selectedStory.chapters || [])];
    const deletedChapter = allChapters[index];
    if (!deletedChapter) return;
    
    // Store in trash
    const trashEntry: DeletedChapterEntry = {
      trashId: ++this.deletedChapterCounter,
      storyId: this.selectedStory._id,
      chapter: deletedChapter,
      index: index,
      deletedAt: Date.now()
    };
    this.deletedChapters = [...this.deletedChapters, trashEntry];
    this.persistDeletedChapters();
    
    allChapters.splice(index, 1);

    const fd = new FormData();
    fd.append('title', this.selectedStory.title);
    fd.append('author', this.selectedStory.author);
    fd.append('description', this.selectedStory.description);
    fd.append('genre', this.selectedStory.genre);
    fd.append('type', this.selectedStory.type);
    fd.append('audioUrl', this.selectedStory.audioUrl || '');
    fd.append('status', this.selectedStory.status || 'ongoing');
    fd.append('featured', String(this.selectedStory.featured || false));
    fd.append('trending', String(this.selectedStory.trending || false));
    fd.append('isPremium', String(this.selectedStory.isPremium || false));
    fd.append('chapters', JSON.stringify(allChapters));
    fd.append('chatCharacters', JSON.stringify(this.selectedStory.type === 'chat' ? this.serializeChatCharacters() : []));

    this.storyService.updateStory(this.selectedStory._id, fd).subscribe(() => {
      this.toast.push('Chapter deleted. Undo available for 1 hour.', 'success');
      this.reload();
      setTimeout(() => {
        this.selectedStory = this.stories.find(s => s._id === this.selectedStory?._id) || null;
      }, 500);
      
      // Auto-remove from trash after 1 hour
      setTimeout(() => {
        this.deletedChapters = this.deletedChapters.filter((d) => d.trashId !== trashEntry.trashId);
        this.persistDeletedChapters();
      }, 3600000);
    });
  }

  undoDeleteChapter(storyId: string, trashId: number): void {
    const deleted = this.deletedChapters.find((d) => d.storyId === storyId && d.trashId === trashId);
    if (!deleted) return;
    
    const story = this.stories.find(s => s._id === storyId);
    if (!story) return;
    
    const allChapters = [...(story.chapters || [])];
    allChapters.splice(deleted.index, 0, deleted.chapter);

    const fd = new FormData();
    fd.append('title', story.title);
    fd.append('author', story.author);
    fd.append('description', story.description);
    fd.append('genre', story.genre);
    fd.append('type', story.type);
    fd.append('audioUrl', story.audioUrl || '');
    fd.append('status', story.status || 'ongoing');
    fd.append('featured', String(story.featured || false));
    fd.append('trending', String(story.trending || false));
    fd.append('isPremium', String(story.isPremium || false));
    fd.append('chapters', JSON.stringify(allChapters));
    fd.append('chatCharacters', JSON.stringify(story.type === 'chat' ? this.serializeChatCharacters() : (story.chatCharacters || [])));

    this.storyService.updateStory(story._id, fd).subscribe(() => {
      this.toast.push('Chapter restored', 'success');
      this.deletedChapters = this.deletedChapters.filter(d => d !== deleted);
      this.persistDeletedChapters();
      this.reload();
      setTimeout(() => {
        this.selectedStory = this.stories.find(s => s._id === storyId) || null;
      }, 500);
    });
  }

  permanentlyDeleteChapterFromTrash(storyId: string, trashId: number): void {
    const exists = this.deletedChapters.some((d) => d.storyId === storyId && d.trashId === trashId);
    if (!exists) return;
    this.deletedChapters = this.deletedChapters.filter((d) => !(d.storyId === storyId && d.trashId === trashId));
    this.persistDeletedChapters();
    this.toast.push('Chapter permanently removed from undo list', 'success');
  }

  undoDeleteStory(trashId: number): void {
    const deleted = this.deletedStories.find((d) => d.trashId === trashId);
    if (!deleted) return;

    const story = deleted.story;
    const fd = new FormData();
    fd.append('title', story.title);
    fd.append('author', story.author);
    fd.append('description', story.description);
    fd.append('genre', story.genre);
    fd.append('type', story.type);
    fd.append('audioUrl', story.audioUrl || '');
    fd.append('status', story.status || 'ongoing');
    fd.append('featured', String(story.featured || false));
    fd.append('trending', String(story.trending || false));
    fd.append('isPremium', String(story.isPremium || false));
    fd.append('chapters', JSON.stringify(story.chapters || []));
    fd.append('chatCharacters', JSON.stringify(story.type === 'chat' ? (story.chatCharacters || []) : []));

    this.storyService.addStory(fd).subscribe({
      next: () => {
        this.toast.push('Story restored', 'success');
        this.deletedStories = this.deletedStories.filter((d) => d.trashId !== trashId);
        this.persistDeletedStories();
        this.reload();
      },
      error: () => {
        this.toast.push('Could not restore story', 'error');
      }
    });
  }

  permanentlyDeleteStoryFromTrash(trashId: number): void {
    const exists = this.deletedStories.some((d) => d.trashId === trashId);
    if (!exists) return;
    this.deletedStories = this.deletedStories.filter((d) => d.trashId !== trashId);
    this.persistDeletedStories();
    this.toast.push('Story permanently removed from undo list', 'success');
  }

  getDeletedChaptersForStory(storyId: string): DeletedChapterEntry[] {
    const oneHourAgo = Date.now() - 3600000;
    return this.deletedChapters
      .filter((d) => d.storyId === storyId && d.deletedAt > oneHourAgo)
      .sort((a, b) => b.deletedAt - a.deletedAt);
  }

  getDeletedStoriesForCurrentType(): DeletedStoryEntry[] {
    const cutoff = Date.now() - 86400000;
    return this.deletedStories
      .filter((d) => d.deletedAt > cutoff && d.story.type === this.form.type)
      .sort((a, b) => b.deletedAt - a.deletedAt);
  }

  undoMinutesLeft(deletedAt: number): number {
    const remainingMs = deletedAt + 3600000 - Date.now();
    return Math.max(0, Math.ceil(remainingMs / 60000));
  }

  undoHoursLeft(deletedAt: number): number {
    const remainingMs = deletedAt + 86400000 - Date.now();
    return Math.max(0, Math.ceil(remainingMs / 3600000));
  }

  get Math() {
    return Math;
  }

  get Date() {
    return Date;
  }

  get myStories(): Story[] {
    const userId = this.currentUserId;
    if (!userId) return [];
    return this.stories.filter((story) => story.createdBy === userId);
  }

  get storiesByCurrentType(): Story[] {
    return this.myStories.filter(s => s.type === this.form.type);
  }

  setMyWorksType(type: Story['type']): void {
    this.form.type = type;
  }

  toggleStoryDetails(): void {
    this.showStoryDetails = !this.showStoryDetails;
  }

  storyWordCount(story: Story): number {
    if (story.type === 'chat') {
      try {
        const lines = JSON.parse(story.chapters?.[0]?.content || '[]') as ChatLine[];
        return lines.reduce((sum, line) => sum + (line.message?.trim().split(/\s+/).filter(Boolean).length || 0), 0);
      } catch {
        return 0;
      }
    }

    return (story.chapters || []).reduce(
      (sum, chapter) => sum + (chapter.content?.trim().split(/\s+/).filter(Boolean).length || 0),
      0
    );
  }

  chapterWordCount(chapter: Story['chapters'][number], type: Story['type']): number {
    if (type === 'chat') {
      try {
        const lines = JSON.parse(chapter?.content || '[]') as ChatLine[];
        return lines.reduce(
          (sum, line) => sum + (line.message?.trim().split(/\s+/).filter(Boolean).length || 0),
          0
        );
      } catch {
        return 0;
      }
    }
    return this.textWordCount(chapter?.content || '');
  }

  textWordCount(content: string): number {
    return content?.trim().split(/\s+/).filter(Boolean).length || 0;
  }

  storiesForUser(userId: string): Story[] {
    return this.stories.filter((s) => s.createdBy === userId);
  }

  visibleStoriesForUser(userId: string): Story[] {
    const stories = this.storiesForUser(userId);
    if (this.userStoryTypeFilter === 'all') {
      return stories;
    }
    return stories.filter((story) => story.type === this.userStoryTypeFilter);
  }

  private matchesUserRoleFilter(user: User): boolean {
    if (this.userRoleFilter === 'all') return true;
    return this.userRoleLabel(user).toLowerCase() === this.userRoleFilter;
  }

  private matchesUserSearch(user: User): boolean {
    const query = this.userSearchQuery.trim().toLowerCase();
    if (!query) return true;

    const haystack = [
      user.name,
      user.email,
      this.userRoleLabel(user),
      ...this.storiesForUser(user._id).map((story) => story.title)
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  }

  private matchesUserStoryTypeFilter(user: User): boolean {
    if (this.userStoryTypeFilter === 'all') return true;
    return this.storiesForUser(user._id).some((story) => story.type === this.userStoryTypeFilter);
  }

  private userSortRank(user: User): number {
    const role = this.userRoleLabel(user);
    if (role === 'Admin') return 0;
    if (role === 'Writer') return 1;
    return 2;
  }

  storiesByType(type: Story['type']): Story[] {
    return this.myStories.filter((story) => story.type === type);
  }

  totalViews(): number {
    return this.myStories.reduce((sum, story) => sum + (story.views || 0), 0);
  }

  totalLikes(): number {
    return this.myStories.reduce((sum, story) => sum + (story.likes?.length || 0), 0);
  }

  recentStories(limit = 4): Story[] {
    return [...this.myStories]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  private titleSeed(title: string): number {
    return title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  }

  private ensureSelectedStoryContext(): boolean {
    if (this.selectedStory) return true;
    const storyId = this.route.snapshot.queryParams['storyId'] as string | undefined;
    if (!storyId) return false;
    const story = this.myStories.find((s) => s._id === storyId);
    if (!story) return false;
    this.selectedStory = story;
    this.form.type = story.type;
    return true;
  }

  private applyRouteState(params: Params): void {
    const panel = params['panel'] as StudioPanel | undefined;
    const requestedPanel = panel || 'home';
    this.activePanel = requestedPanel === 'users' && !this.isAdmin ? 'home' : requestedPanel;

    const storyId = params['storyId'] as string | undefined;
    if (!storyId || !this.stories.length) return;

    const story = this.myStories.find((s) => s._id === storyId);
    if (!story) return;

    this.selectedStory = story;
    this.form.type = story.type;

    if (this.activePanel !== 'chapterEditor') return;

    const rawChapterIndex = Number(params['chapterIndex']);
    const hasChapter = Number.isFinite(rawChapterIndex);
    const chapterCount = story.chapters?.length || 0;
    const chapterIndex = hasChapter ? Math.max(rawChapterIndex, 0) : 0;
    const isCreatingNewChapter = hasChapter && chapterIndex >= chapterCount;

    this.editStory(story);

    if (isCreatingNewChapter) {
      this.editingChapterIndex = chapterCount;
      this.showCharacterManager = false;

      if (story.type === 'novel') {
        this.novelChapters = [...this.novelChapters, this.newChapter(`Chapter ${chapterCount + 1}`)];
      } else if (story.type === 'chat') {
        const defaultSender = this.chatCharacters[0] || 'ASIDE';
        this.chatLines = [this.newChatLine(defaultSender)];
        this.syncCharactersFromLines();
        this.chatChapterTitle = `Chat Thread ${chapterCount + 1}`;
        this.editingChatLineIndex = 0;
        this.inlineEditingChatLineIndex = null;
      } else if (story.type === 'audio') {
        this.audioEpisodes = [...this.audioEpisodes, this.newChapter(`Episode ${chapterCount + 1}`)];
      }
      return;
    }

    const safeIndex = Math.min(chapterIndex, Math.max(chapterCount - 1, 0));
    this.editingChapterIndex = safeIndex;

    if (story.type === 'chat') {
      this.hydrateCharactersFromStory(story);
      this.chatLines = this.parseChatLines(story.chapters, safeIndex);
      this.syncCharactersFromLines();
      this.chatChapterTitle = story.chapters?.[safeIndex]?.title || `Chat Thread ${safeIndex + 1}`;
      this.editingChatLineIndex = 0;
      this.inlineEditingChatLineIndex = null;
    }
  }

  private hydrateCharactersFromStory(story: Story): void {
    if (story.type !== 'chat') return;

    this.allCharacters.clear();
    this.characterData.clear();

    for (const char of story.chatCharacters || []) {
      const name = char.name?.trim();
      if (!name) continue;
      this.allCharacters.add(name);
      this.characterData.set(name, {
        name,
        intro: char.intro || undefined,
        image: char.image || undefined,
        side: char.side === 'right' ? 'right' : 'left'
      });
    }

    for (const chapter of story.chapters || []) {
      try {
        const lines = JSON.parse(chapter.content || '[]') as ChatLine[];
        for (const line of lines) {
          const sender = line.sender?.trim();
          if (sender && sender !== 'ASIDE') {
            this.allCharacters.add(sender);
            if (!this.characterData.has(sender)) {
              this.characterData.set(sender, { name: sender, side: 'left' });
            }
          }
        }
      } catch {
        // Ignore malformed chapter content and continue.
      }
    }
  }

  private syncCharactersFromLines(): void {
    for (const line of this.chatLines) {
      const sender = line.sender?.trim();
      if (sender && sender !== 'ASIDE') {
        this.allCharacters.add(sender);
        if (!this.characterData.has(sender)) {
          this.characterData.set(sender, { name: sender, side: 'left' });
        }
      }
    }
  }

  private serializeChatCharacters(): ChatCharacter[] {
    return this.chatCharacters.map((name) => {
      const profile = this.characterData.get(name);
      return {
        name,
        image: profile?.image || '',
        intro: profile?.intro || '',
        side: profile?.side === 'right' ? 'right' : 'left'
      };
    });
  }

  private ensureMyWorksTypeHasData(): void {
    if (!this.myStories.length) return;
    if (this.storiesByCurrentType.length) return;

    const availableType = (['novel', 'chat', 'audio'] as Story['type'][]).find((type) =>
      this.myStories.some((story) => story.type === type)
    );

    if (availableType) {
      this.form.type = availableType;
    }
  }

  private buildChaptersPayload(): ChapterEditor[] {
    if (this.form.type === 'chat') {
      const lines = this.chatLines.filter((line) => line.sender.trim() && line.message.trim());
      if (!lines.length) return [];
      return [
        {
          title: this.chatChapterTitle.trim() || 'Chat Thread',
          content: JSON.stringify(lines),
          accessType: this.chatChapterAccessType,
          coinCost: this.chatChapterAccessType === 'paid' ? Math.max(5, Number(this.chatChapterCoinCost || 5)) : 0
        }
      ];
    }

    if (this.form.type === 'audio') {
      return this.audioEpisodes
        .filter((episode) => episode.title.trim() && episode.audioUrl?.trim())
        .map((episode) => ({
          title: episode.title.trim(),
          content: '',
          accessType: episode.accessType || 'free',
          coinCost: episode.accessType === 'paid' ? Math.max(5, Number(episode.coinCost || 5)) : 0,
          audioUrl: episode.audioUrl?.trim() || ''
        }));
    }

    return this.novelChapters
      .filter((chapter) => chapter.title.trim() && chapter.content.trim())
      .map((chapter) => ({
        title: chapter.title.trim(),
        content: chapter.content.trim(),
        accessType: chapter.accessType || 'free',
        coinCost: chapter.accessType === 'paid' ? Math.max(5, Number(chapter.coinCost || 5)) : 0
      }));
  }

  private parseChapters(chapters: Story['chapters'], label: string): ChapterEditor[] {
    const parsed = chapters?.map((chapter, index) => ({
      title: chapter.title || `${label} ${index + 1}`,
      content: chapter.content || '',
      accessType: chapter.accessType || (chapter.isPremium ? 'paid' : 'free'),
      coinCost: chapter.coinCost ?? chapter.coins ?? 0,
      audioUrl: chapter.audioUrl || ''
    }));

    return parsed?.length ? parsed : [this.newChapter(`${label} 1`)];
  }

  private parseChatLines(chapters: Story['chapters'], chapterIndex = 0): ChatLine[] {
    try {
      const lines = JSON.parse(chapters?.[chapterIndex]?.content || '[]') as ChatLine[];
      const cleaned = lines.filter((line) => line.sender?.trim() && line.message?.trim());
      return cleaned.length ? cleaned : [this.newChatLine('ASIDE')];
    } catch {
      return [this.newChatLine('ASIDE')];
    }
  }

  private newChapter(title: string): ChapterEditor {
    return { title, content: '', accessType: 'free', coinCost: 0, audioUrl: '' };
  }

  private newChatLine(sender: string): ChatLine {
    return { sender, message: '' };
  }

  private restoreTrashState(): void {
    try {
      const chaptersRaw = localStorage.getItem(this.deletedChaptersStorageKey);
      const storiesRaw = localStorage.getItem(this.deletedStoriesStorageKey);
      const parsedChapters = chaptersRaw ? (JSON.parse(chaptersRaw) as DeletedChapterEntry[]) : [];
      const parsedStories = storiesRaw ? (JSON.parse(storiesRaw) as DeletedStoryEntry[]) : [];
      this.deletedChapters = Array.isArray(parsedChapters) ? parsedChapters : [];
      this.deletedStories = Array.isArray(parsedStories) ? parsedStories : [];
    } catch {
      this.deletedChapters = [];
      this.deletedStories = [];
    }

    this.deletedChapterCounter = this.deletedChapters.reduce((max, entry) => Math.max(max, entry.trashId || 0), 0);
    this.deletedStoryCounter = this.deletedStories.reduce((max, entry) => Math.max(max, entry.trashId || 0), 0);
    this.pruneExpiredTrash();
  }

  private persistDeletedChapters(): void {
    localStorage.setItem(this.deletedChaptersStorageKey, JSON.stringify(this.deletedChapters));
  }

  private persistDeletedStories(): void {
    localStorage.setItem(this.deletedStoriesStorageKey, JSON.stringify(this.deletedStories));
  }

  private pruneExpiredTrash(): void {
    const oneHourAgo = Date.now() - 3600000;
    const oneDayAgo = Date.now() - 86400000;
    const nextChapters = this.deletedChapters.filter((d) => d.deletedAt > oneHourAgo);
    const nextStories = this.deletedStories.filter((d) => d.deletedAt > oneDayAgo);

    const chaptersChanged = nextChapters.length !== this.deletedChapters.length;
    const storiesChanged = nextStories.length !== this.deletedStories.length;

    if (chaptersChanged) {
      this.deletedChapters = nextChapters;
      this.persistDeletedChapters();
    }
    if (storiesChanged) {
      this.deletedStories = nextStories;
      this.persistDeletedStories();
    }
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) {
          reject(new Error('Empty file data'));
          return;
        }
        resolve(result);
      };
      reader.onerror = () => reject(reader.error || new Error('File read failed'));
      reader.readAsDataURL(file);
    });
  }

  resetEditor(): void {
    const defaultAuthor = this.auth.currentUser()?.name || '';
    this.form = {
      title: '',
      author: defaultAuthor,
      description: '',
      genre: 'Fantasy',
      type: 'novel',
      audioUrl: '',
      status: 'ongoing',
      featured: false,
      trending: false,
      isPremium: false
    };
    this.coverFile = null;
    this.editingStoryId = '';
    this.novelChapters = [this.newChapter('Chapter 1')];
    this.chatLines = [this.newChatLine('ASIDE')];
    this.chatChapterTitle = 'Chat Thread';
    this.chatChapterAccessType = 'free';
    this.chatChapterCoinCost = 0;
    this.editingChatLineIndex = 0;
    this.inlineEditingChatLineIndex = null;
    this.audioEpisodes = [this.newChapter('Episode 1')];
    this.showStoryDetails = false;
    this.showCharacterManager = false;
    this.characterDetailsOpen.clear();
    this.allCharacters.clear();
    this.characterData.clear();
  }

  get currentCoverStyle(): string {
    if (this.coverFile) {
      return `url("${URL.createObjectURL(this.coverFile)}")`;
    }
    if (this.editingStoryId) {
      const story = this.stories.find(s => s._id === this.editingStoryId);
      if (story) return this.coverBackground(story);
    }
    return '';
  }

  get isAdmin(): boolean {
    return this.auth.isAdmin();
  }

  get currentUserId(): string {
    return this.auth.currentUser()?._id || '';
  }

  private loadInsightComments(): void {
    const targets = this.myStories.slice(0, 8);
    if (!targets.length) {
      this.storyComments = {};
      return;
    }

    const requests = targets.map((story) =>
      this.storyService.getComments(story._id).pipe(catchError(() => of([] as CommentModel[])))
    );

    forkJoin(requests).subscribe((results) => {
      this.storyComments = targets.reduce<Record<string, CommentModel[]>>((acc, story, index) => {
        acc[story._id] = results[index] || [];
        return acc;
      }, {});
    });
  }

  private userNameById(userId: string): string {
    if (userId === this.currentUserId) {
      return this.auth.currentUser()?.name || 'You';
    }
    return this.insightUsersById[userId]?.name || this.users.find((user) => user._id === userId)?.name || 'A reader';
  }

  private loadInsightUserDirectory(): void {
    const followerIds = (this.currentProfileUser?.followers || []).map((follower) =>
      typeof follower === 'string' ? follower : follower?._id
    );
    const likeIds = this.myStories.flatMap((story) => story.likes || []);
    const ids = [...followerIds, ...likeIds].filter((id): id is string => !!id);

    if (!ids.length) {
      this.insightUsersById = {};
      return;
    }

    this.userService.lookupUsers(ids).subscribe({
      next: (users) => {
        this.insightUsersById = users.reduce<Record<string, UserListItem>>((acc, user) => {
          acc[user._id] = user;
          return acc;
        }, {});
      },
      error: () => {
        this.insightUsersById = {};
      }
    });
  }

  private totalInsightCount(category: InsightCategory): number {
    if (category === 'likes') return this.likeInsightFeed.length;
    if (category === 'comments') return this.commentInsightFeed.length;
    if (category === 'coins') return this.coinInsightFeed.length;
    return this.followerInsightFeed.length;
  }

  private markInsightCategorySeen(category: InsightCategory): void {
    this.insightSeenCounts = {
      ...this.insightSeenCounts,
      [category]: this.totalInsightCount(category)
    };
    this.persistInsightSeenCounts();
  }

  private restoreInsightSeenCounts(): void {
    try {
      const raw = localStorage.getItem(this.insightSeenStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<InsightSeenCounts>;
      this.insightSeenCounts = {
        likes: parsed.likes || 0,
        comments: parsed.comments || 0,
        coins: parsed.coins || 0,
        followers: parsed.followers || 0
      };
    } catch {
      this.insightSeenCounts = {
        likes: 0,
        comments: 0,
        coins: 0,
        followers: 0
      };
    }
  }

  private persistInsightSeenCounts(): void {
    localStorage.setItem(this.insightSeenStorageKey, JSON.stringify(this.insightSeenCounts));
  }

  private relativeTime(value?: string): string {
    if (!value) return 'Recently';
    const time = new Date(value).getTime();
    if (Number.isNaN(time)) return 'Recently';

    const diffMinutes = Math.floor((Date.now() - time) / 60000);
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(value).toLocaleDateString();
  }
}
