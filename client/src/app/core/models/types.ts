export interface UnlockedChapter {
  chapterId: string;
  unlockedAt: string;
}

export interface UserListItem {
  _id: string;
  name: string;
  email: string;
  photo?: string;
  role?: 'user' | 'admin' | 'writer';
}

export interface User {
  _id: string;
  name: string;
  email: string;
  photo?: string;
  role: 'user' | 'admin' | 'writer';
  bookmarks?: Story[] | string[];
  coins?: number;
  followers?: Array<string | UserListItem>;
  following?: Array<string | UserListItem>;
  followersCount?: number;
  followingCount?: number;
  unlockedChapters?: UnlockedChapter[];
  lastDailyRewardAt?: string | null;
  isPremium?: boolean;
  readingHistory?: ReadingHistory[];
  createdAt?: string;
}

export interface ReadingHistory {
  story: string;
  lastChapter: number;
  lastRead: string;
}

export type ChapterAccessType = 'free' | 'followers' | 'paid';

export interface Chapter {
  _id?: string;
  title: string;
  content: string;
  isPremium?: boolean;
  coins?: number;
  accessType?: ChapterAccessType;
  coinCost?: number;
  isAccessible?: boolean;
  isUnlocked?: boolean;
  isFollowingAuthor?: boolean;
  lockedReason?: 'followers' | 'paid' | null;
  canUnlock?: boolean;
  audioUrl?: string;
}

export interface StoryViewerContext {
  isFollowingAuthor?: boolean;
  followersCount?: number;
}

export interface Story {
  _id: string;
  createdBy?: string;
  title: string;
  author: string;
  description: string;
  genre: string;
  coverImage?: string;
  type: 'novel' | 'chat' | 'audio';
  chapters: Chapter[];
  chatCharacters?: ChatCharacterProfile[];
  audioUrl?: string;
  likes: string[];
  views?: number;
  status?: 'ongoing' | 'completed';
  tags?: string[];
  rating?: number;
  totalRatings?: number;
  commentCount?: number;
  chapterLikeCount?: number;
  chapterBookmarkCount?: number;
  isPremium?: boolean;
  featured?: boolean;
  trending?: boolean;
  viewerContext?: StoryViewerContext;
  createdAt: string;
}

export interface ChatCharacterProfile {
  name: string;
  image?: string;
  intro?: string;
  side?: 'left' | 'right';
}

export interface CommentModel {
  _id: string;
  content: string;
  createdAt: string;
  parentComment?: string | null;
  likeCount: number;
  likedByViewer: boolean;
  isAuthorComment: boolean;
  replies: CommentModel[];
  user: { _id: string; name: string; photo?: string };
}

export interface ChapterMarks {
  chapter: number;
  liked: boolean;
  bookmarked: boolean;
  likeCount: number;
  bookmarkCount: number;
}

export interface ChapterContentResponse {
  success: boolean;
  locked: boolean;
  chapter: Chapter;
  viewer?: {
    coins: number;
    isFollowingAuthor: boolean;
  };
}

export interface UnlockChapterResult {
  alreadyUnlocked: boolean;
  chapterId: string;
  coinCost: number;
  userCoins: number;
  writerShare?: number;
  adminShare?: number;
}

export interface TransactionActivity {
  _id: string;
  type: 'spend' | 'earn';
  amount: number;
  source: 'unlock' | 'daily_login';
  createdAt: string;
  chapterId?: string | null;
  chapterTitle?: string;
  storyTitle?: string;
}

export interface CreatorChapterStat {
  chapterId: string;
  chapterTitle: string;
  storyId: string;
  storyTitle: string;
  coinCost: number;
  unlocks: number;
  coinsEarned: number;
}

export interface CreatorStats {
  totalCoinsEarned: number;
  totalUnlocks: number;
  chapterStats: CreatorChapterStat[];
}
