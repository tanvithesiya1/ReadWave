const mongoose = require('mongoose');
const Story = require('../models/Story');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const AppError = require('../utils/AppError');

const toObjectId = (value) => {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (mongoose.Types.ObjectId.isValid(value)) return new mongoose.Types.ObjectId(value);
  return null;
};

const toEntityIdString = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value instanceof mongoose.Types.ObjectId) return value.toString();
  if (typeof value === 'object' && value._id) {
    return value._id?.toString?.() || String(value._id);
  }
  return value?.toString?.() || String(value);
};

const normalizeChapter = (chapter = {}) => {
  const legacyPaid = !!chapter.isPremium;
  const accessType = ['free', 'followers', 'paid'].includes(chapter.accessType)
    ? chapter.accessType
    : legacyPaid
      ? 'paid'
      : 'free';

  const rawCost = Number(chapter.coinCost ?? chapter.coins ?? 0);
  const coinCost = accessType === 'paid' ? Math.max(5, Number.isFinite(rawCost) ? rawCost : 5) : 0;

  return {
    ...chapter,
    accessType,
    coinCost
  };
};

const normalizeChapters = (chapters = []) => chapters.map((chapter) => normalizeChapter(chapter));

const ensureChapterIds = async (story) => {
  if (!story || !Array.isArray(story.chapters)) return story;

  // Only normalize accessType/coinCost fields, never reassign existing _id values
  let changed = false;
  story.chapters = story.chapters.map((chapter) => {
    const raw = chapter?.toObject ? chapter.toObject() : chapter;
    const normalized = normalizeChapter(raw);
    // Preserve the existing _id — never replace it
    normalized._id = raw._id;
    if (normalized.accessType !== raw.accessType || normalized.coinCost !== raw.coinCost) {
      changed = true;
    }
    return normalized;
  });

  if (changed) {
    story.markModified('chapters');
    await story.save();
  }

  return story;
};

const isFollowingAuthor = (user, authorId) => {
  const authorKey = toEntityIdString(authorId);
  return (user?.following || []).some((entry) => entry?.toString?.() === authorKey);
};

const hasUnlockedChapter = (user, chapterId) => {
  const chapterKey = chapterId?.toString?.() || String(chapterId || '');
  return (user?.unlockedChapters || []).some((entry) => entry.chapterId?.toString?.() === chapterKey);
};

const getAdminUser = async () => {
  const admin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 });
  if (!admin) {
    throw new AppError('Admin account not found', 500);
  }
  return admin;
};

const buildChapterAccessState = ({ story, chapter, user }) => {
  const authorId = toEntityIdString(story.createdBy);
  const chapterId = chapter?._id?.toString?.() || '';
  const isOwner = user?._id?.toString?.() === authorId;
  const isAdmin = user?.role === 'admin';
  const followingAuthor = isFollowingAuthor(user, authorId);
  const unlocked = hasUnlockedChapter(user, chapterId);

  let accessAllowed = isOwner || isAdmin;
  let lockedReason = null;

  if (!accessAllowed) {
    if (chapter.accessType === 'free') {
      accessAllowed = true;
    } else if (chapter.accessType === 'followers') {
      accessAllowed = followingAuthor;
      if (!accessAllowed) lockedReason = 'followers';
    } else if (chapter.accessType === 'paid') {
      accessAllowed = unlocked;
      if (!accessAllowed) lockedReason = 'paid';
    }
  }

  return {
    accessType: chapter.accessType,
    coinCost: chapter.coinCost || 0,
    isUnlocked: unlocked || accessAllowed,
    isFollowingAuthor: followingAuthor,
    isAccessible: accessAllowed,
    lockedReason,
    canUnlock: chapter.accessType === 'paid' && !accessAllowed && !isOwner && !isAdmin
  };
};

const sanitizeStoryForViewer = ({ story, user }) => {
  const storyObject = typeof story.toObject === 'function' ? story.toObject() : { ...story };
  const authorId = toEntityIdString(story.createdBy);
  const isOwner = user?._id?.toString?.() === authorId;
  const isAdmin = user?.role === 'admin';
  const viewerContext = {
    isFollowingAuthor: isFollowingAuthor(user, story.createdBy),
    followersCount: Array.isArray(story.createdBy?.followers) ? story.createdBy.followers.length : undefined
  };

  return {
    ...storyObject,
    viewerContext,
    chapters: (storyObject.chapters || []).map((chapter) => {
      const access = buildChapterAccessState({ story, chapter, user });
      return {
        _id: chapter._id,
        title: chapter.title,
        content: access.isAccessible || isOwner || isAdmin ? chapter.content || '' : '',
        accessType: access.accessType,
        coinCost: access.coinCost,
        isAccessible: access.isAccessible,
        isUnlocked: access.isUnlocked,
        isFollowingAuthor: access.isFollowingAuthor,
        lockedReason: access.lockedReason,
        canUnlock: access.canUnlock,
        audioUrl: access.isAccessible || isOwner || isAdmin ? chapter.audioUrl || '' : ''
      };
    })
  };
};

const getChapterContentForUser = async ({ chapterId, userId }) => {
  const story = await Story.findOne({ 'chapters._id': toObjectId(chapterId) }).populate('createdBy', 'name followers');
  if (!story) {
    throw new AppError('Chapter not found', 404);
  }

  await ensureChapterIds(story);

  const user = userId ? await User.findById(userId) : null;

  const chapter = story.chapters.id(chapterId);
  if (!chapter) {
    throw new AppError('Chapter not found', 404);
  }

  const access = buildChapterAccessState({ story, chapter, user });
  if (!access.isAccessible) {
    return {
      success: false,
      locked: true,
      chapter: {
        _id: chapter._id,
        title: chapter.title,
        accessType: access.accessType,
        coinCost: access.coinCost,
        lockedReason: access.lockedReason,
        isUnlocked: false
      },
      viewer: {
        coins: user.coins || 0,
        isFollowingAuthor: access.isFollowingAuthor
      }
    };
  }

  return {
    success: true,
    locked: false,
    chapter: {
      _id: chapter._id,
      title: chapter.title,
      content: chapter.content || '',
      audioUrl: chapter.audioUrl || '',
      accessType: chapter.accessType,
      coinCost: chapter.coinCost || 0,
      isUnlocked: access.isUnlocked
    }
  };
};

const unlockPaidChapterForUser = async ({ chapterId, userId }) => {
  const story = await Story.findOne({ 'chapters._id': toObjectId(chapterId) }).populate('createdBy', 'name followers');
  if (!story) {
    throw new AppError('Chapter not found', 404);
  }

  await ensureChapterIds(story);

  const [reader, admin] = await Promise.all([User.findById(userId), getAdminUser()]);
  if (!reader) {
    throw new AppError('User not found', 404);
  }

  const chapter = story.chapters.id(chapterId);
  if (!chapter) {
    throw new AppError('Chapter not found', 404);
  }

  if (chapter.accessType !== 'paid') {
    throw new AppError('Only paid chapters can be unlocked with coins', 400);
  }

  const writer = await User.findById(story.createdBy);
  if (!writer) {
    throw new AppError('Story author not found', 404);
  }

  const access = buildChapterAccessState({ story, chapter, user: reader });
  if (access.isAccessible) {
    return {
      alreadyUnlocked: true,
      chapterId: chapter._id,
      coinCost: chapter.coinCost || 0,
      userCoins: reader.coins || 0
    };
  }

  const isOwner = reader._id.toString() === writer._id.toString();
  const isAdminReader = reader.role === 'admin';

  if (isOwner || isAdminReader) {
    reader.unlockedChapters.push({ chapterId: chapter._id, unlockedAt: new Date() });
    await reader.save();
    return {
      alreadyUnlocked: true,
      chapterId: chapter._id,
      coinCost: 0,
      userCoins: reader.coins || 0
    };
  }

  const coinCost = chapter.coinCost || 0;
  if ((reader.coins || 0) < coinCost) {
    throw new AppError('Not enough coins', 400);
  }

  const adminShare = Math.floor(coinCost * 0.2);
  const writerShare = coinCost - adminShare;

  reader.coins -= coinCost;
  reader.unlockedChapters.push({ chapterId: chapter._id, unlockedAt: new Date() });

  writer.coins = (writer.coins || 0) + writerShare;
  admin.coins = (admin.coins || 0) + adminShare;

  await Promise.all([
    reader.save(),
    writer.save(),
    admin.save(),
    Transaction.create([
      { userId: reader._id, type: 'spend', amount: coinCost, source: 'unlock', chapterId: chapter._id },
      { userId: writer._id, type: 'earn', amount: writerShare, source: 'unlock', chapterId: chapter._id },
      ...(adminShare > 0 ? [{ userId: admin._id, type: 'earn', amount: adminShare, source: 'unlock', chapterId: chapter._id }] : [])
    ])
  ]);

  return {
    alreadyUnlocked: false,
    chapterId: chapter._id,
    coinCost,
    userCoins: reader.coins,
    writerShare,
    adminShare
  };
};

module.exports = {
  normalizeChapter,
  normalizeChapters,
  ensureChapterIds,
  sanitizeStoryForViewer,
  buildChapterAccessState,
  getChapterContentForUser,
  unlockPaidChapterForUser,
  getAdminUser
};
