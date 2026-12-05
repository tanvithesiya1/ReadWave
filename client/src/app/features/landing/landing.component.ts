import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Story, User } from '../../core/models/types';
import { StoryService } from '../../core/services/story.service';
import { UserService } from '../../core/services/user.service';
import { environment } from '../../../environments';

type Tone = 'blue' | 'purple' | 'teal' | 'rose';
type CategoryTab = 'novel' | 'chat' | 'audio';
type ShelfItem = {
  story: Story;
  cover: string;
  hasRealCover: boolean;
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss'
})
export class LandingComponent implements OnInit {
  private readonly storyService = inject(StoryService);
  private readonly userService = inject(UserService);

  readonly apiBase = environment.apiUrl.replace('/api', '');
  private readonly builtInCoverPaths: Record<string, string> = {
    'The Last Signal': '/uploads/1774443893695-download-(2).jpeg',
    'Ember Court': '/uploads/1774443879756-12.jpeg',
    'Voices in the Static': '/uploads/1774450534001-siyah-evren-_-beyza-aksoy.jpeg',
    'Ibadat': '/uploads/1774450700168-Ã°ÂŸÂŒÂº-Grace-in-Bloom-_-Watercolor-Portrait-Art-Ã°ÂŸÂŒÂº-A-soft-semi-realistic-watercolor-portrait-inspired-by.jpeg',
    'Signal Lost': '/uploads/1774444032897-download-(7).jpeg',
    'The Glass Cartographer': '/uploads/1774444153469-download-(8).jpeg',
    'Echoes of Karachi': '/uploads/1774444022948-download-(6).jpeg',
    'Desert Frequency': '/uploads/1774450566485-Wattpad-nickname_-Algoritmalar_.jpeg',
    'Midnight Texts': '/uploads/1774443983809-download-(5).jpeg',
    'Iron Meridian': '/uploads/1774450504712-download-(10).jpeg',
    'Hollow Seasons': '/uploads/1774443972278-download-(3).jpeg'
  };
  private readonly localFallbackCoverPaths: Record<string, string> = {
    Broken: 'assets/covers/cover-6.svg'
  };

  stories = signal<Story[]>([]);
  users = signal<User[]>([]);
  activeCategory = signal<CategoryTab>('novel');

  readonly heroStory = computed(() => this.pickHeroStory(this.stories()));
  readonly heroStoryCover = computed(() => {
    const story = this.heroStory();
    return story ? this.resolveStoryCover(story, 'blue').cover : this.assetFallbackCover('ReadWave');
  });

  readonly trendingItems = computed(() => this.toShelf(this.rankStories(this.stories()).slice(0, 8), 'blue'));
  readonly recommendationItems = computed(() =>
    this.toShelf(
      [...this.stories()]
        .sort((left, right) => this.storyScore(right) - this.storyScore(left))
        .slice(2, 6),
      'rose'
    )
  );

  readonly stats = computed(() => [
    { value: `${this.stories().length}+`, label: 'Stories' },
    { value: '3 Formats', label: 'Novel, chat, audio' },
    { value: '0 Ads', label: 'Distraction-free reading' },
    { value: '24/7 Access', label: 'Read anytime' }
  ]);

  readonly categoryTabs: Array<{ id: CategoryTab; label: string }> = [
    { id: 'novel', label: 'Novels' },
    { id: 'chat', label: 'Chat Stories' },
    { id: 'audio', label: 'Audiobooks' }
  ];

  readonly categoryItems = computed(() => {
    const active = this.activeCategory();
    const filtered = this.stories().filter((story) => story.type === active).slice(0, 6);
    return this.toShelf(filtered, active === 'novel' ? 'blue' : active === 'chat' ? 'purple' : 'teal');
  });

  readonly floatingHeroCards = computed(() => {
    const pool = this.rankStories(this.stories()).slice(0, 3);
    const tones: Tone[] = ['blue', 'purple', 'teal'];

    return pool.map((story, index) => ({
      label: index === 0 ? 'Reader pick' : index === 1 ? 'Chat buzz' : 'Audio queue',
      title: story.title,
      meta: `${story.genre || 'Storyworld'} - ${story.author}`,
      tone: tones[index] || 'blue'
    }));
  });

  coverUrl(path?: string): string | null {
    const raw = (path || '').trim();
    if (!raw || raw === 'undefined' || raw === 'null') return null;
    if (raw.startsWith('http')) return raw;
    if (raw.startsWith('/uploads/')) return `${this.apiBase}${raw}`;
    if (raw.startsWith('uploads/')) return `${this.apiBase}/${raw}`;
    return `${this.apiBase}/uploads/${raw.replace(/^\/+/, '')}`;
  }

  coverBackground(url: string): string {
    const safeUrl = url.replace(/"/g, '%22');
    return `url("${safeUrl}")`;
  }

  assetFallbackCover(seedText: string): string {
    const seed = seedText.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const index = (seed % 8) + 1;
    return `assets/covers/cover-${index}.svg`;
  }

  setCategory(tab: CategoryTab): void {
    this.activeCategory.set(tab);
  }

  private pickHeroStory(stories: Story[]): Story | null {
    return this.rankStories(stories)[0] || stories[0] || null;
  }

  private rankStories(stories: Story[]): Story[] {
    return [...stories].sort((left, right) => this.storyScore(right) - this.storyScore(left));
  }

  private storyScore(story: Story): number {
    return (
      (story.views || 0) * 0.4 +
      (story.likes?.length || 0) * 12 +
      (story.chapterLikeCount || 0) * 3 +
      (story.commentCount || 0) * 6 +
      (story.rating || 0) * 40 +
      (story.featured ? 1000 : 0) +
      (story.trending ? 600 : 0)
    );
  }

  private resolveStoryCover(story: Story, tone: Tone): { cover: string; hasRealCover: boolean } {
    const realCover = this.coverUrl(story.coverImage);
    if (realCover) {
      return { cover: realCover, hasRealCover: true };
    }

    const builtInCover = this.builtInCoverPaths[story.title];
    const builtInResolved = builtInCover ? this.coverUrl(builtInCover) : null;
    if (builtInResolved) {
      return { cover: builtInResolved, hasRealCover: true };
    }

    const localFallback = this.localFallbackCoverPaths[story.title];
    if (localFallback) {
      return { cover: localFallback, hasRealCover: false };
    }

    return {
      cover: this.assetFallbackCover(`${story.type}-${story.title}-${tone}`),
      hasRealCover: false
    };
  }

  private toShelf(stories: Story[], tone: Tone): ShelfItem[] {
    return stories.map((story) => ({
      story,
      ...this.resolveStoryCover(story, tone)
    }));
  }

  ngOnInit() {
    this.storyService.getStories({ limit: 20 }).subscribe((stories) => this.stories.set(stories));
    this.userService.getUsers().subscribe((users) => this.users.set(users));
  }
}
