const Story = require('../models/Story');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const {
  normalizeChapters,
  ensureChapterIds,
  sanitizeStoryForViewer
} = require('../services/chapterAccessService');

const withCurrentAuthor = (story, owner) => {
  if (!story) return story;
  const storyObject = typeof story.toObject === 'function' ? story.toObject() : { ...story };
  const ownerId = owner?._id?.toString?.();
  const ownerName = owner?.name?.trim();

  return {
    ...storyObject,
    author: ownerName || storyObject.author || '',
    createdBy: ownerId || storyObject.createdBy
  };
};

const normalizeChapterIndex = (value) => {
  const chapter = Number(value);
  return Number.isFinite(chapter) && chapter >= 0 ? Math.floor(chapter) : 0;
};

const getChapterMarkTotals = async (storyId, chapter) => {
  const [result] = await User.aggregate([
    { $match: { 'chapterInteractions.story': storyId } },
    { $unwind: '$chapterInteractions' },
    { $match: { 'chapterInteractions.story': storyId, 'chapterInteractions.chapter': chapter } },
    {
      $group: {
        _id: null,
        likeCount: { $sum: { $cond: ['$chapterInteractions.liked', 1, 0] } },
        bookmarkCount: { $sum: { $cond: ['$chapterInteractions.bookmarked', 1, 0] } }
      }
    }
  ]);

  return {
    likeCount: result?.likeCount || 0,
    bookmarkCount: result?.bookmarkCount || 0
  };
};

const getStoryChapterTotalsMap = async (storyIds) => {
  const normalizedIds = [...new Set((storyIds || []).filter(Boolean).map((id) => id.toString()))];
  if (!normalizedIds.length) {
    return {};
  }

  const objectIds = normalizedIds.map((id) => Story.db.base.Types.ObjectId.createFromHexString(id));
  const totals = await User.aggregate([
    { $match: { 'chapterInteractions.story': { $in: objectIds } } },
    { $unwind: '$chapterInteractions' },
    { $match: { 'chapterInteractions.story': { $in: objectIds } } },
    {
      $group: {
        _id: '$chapterInteractions.story',
        chapterLikeCount: { $sum: { $cond: ['$chapterInteractions.liked', 1, 0] } },
        chapterBookmarkCount: { $sum: { $cond: ['$chapterInteractions.bookmarked', 1, 0] } }
      }
    }
  ]);

  return totals.reduce((acc, item) => {
    acc[item._id.toString()] = {
      chapterLikeCount: item.chapterLikeCount || 0,
      chapterBookmarkCount: item.chapterBookmarkCount || 0
    };
    return acc;
  }, {});
};

const formatStoryForResponse = async ({ story, viewer, commentCount = 0, chapterTotals = {} }) => {
  await ensureChapterIds(story);
  const chapterSummary = chapterTotals[story._id.toString()] || {};

  return {
    ...sanitizeStoryForViewer({ story, user: viewer }),
    author: story.createdBy?.name?.trim() || story.author || '',
    createdBy: story.createdBy?._id?.toString?.() || story.createdBy,
    commentCount,
    chapterLikeCount: chapterSummary.chapterLikeCount || 0,
    chapterBookmarkCount: chapterSummary.chapterBookmarkCount || 0
  };
};

const createStory = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    createdBy: req.user._id,
    author: req.user.name,
    coverImage: req.file ? `/uploads/${req.file.filename}` : req.body.coverImage || ''
  };

  if (typeof payload.chapters === 'string') {
    payload.chapters = JSON.parse(payload.chapters || '[]');
  }
  if (typeof payload.chatCharacters === 'string') {
    payload.chatCharacters = JSON.parse(payload.chatCharacters || '[]');
  }

  payload.chapters = normalizeChapters(payload.chapters || []);

  const story = await Story.create(payload);
  res.status(201).json({ success: true, data: withCurrentAuthor(story, req.user) });
});

const getStories = asyncHandler(async (req, res) => {
  const { genre, type, search, page = 1, limit = 50, sort = '-createdAt', filter } = req.query;
  const query = { createdBy: { $exists: true, $ne: null } };

  if (genre) query.genre = genre;
  if (type) query.type = type;
  if (search) query.title = { $regex: search, $options: 'i' };
  if (filter === 'trending') query.trending = true;
  if (filter === 'featured') query.featured = true;
  if (filter === 'completed') query.status = 'completed';

  const skip = (page - 1) * limit;
  const total = await Story.countDocuments(query);
  const stories = await Story.find(query)
    .populate('createdBy', 'name followers')
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit, 10));

  const Comment = require('../models/Comment');
  const storyIds = stories.map((story) => story._id);
  const commentCounts = await Comment.aggregate([
    { $match: { story: { $in: storyIds } } },
    { $group: { _id: '$story', count: { $sum: 1 } } }
  ]);

  const commentMap = {};
  commentCounts.forEach((entry) => {
    commentMap[entry._id.toString()] = entry.count;
  });

  const chapterTotalsMap = await getStoryChapterTotalsMap(storyIds);
  const storiesWithComments = await Promise.all(
    stories.map((story) =>
      formatStoryForResponse({
        story,
        viewer: req.user,
        commentCount: commentMap[story._id.toString()] || 0,
        chapterTotals: chapterTotalsMap
      })
    )
  );

  res.json({
    success: true,
    data: storiesWithComments,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

const getStoryById = asyncHandler(async (req, res, next) => {
  const story = await Story.findByIdAndUpdate(
    req.params.id,
    { $inc: { views: 1 } },
    { new: true }
  ).populate('createdBy', 'name followers');

  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  const chapterTotalsMap = await getStoryChapterTotalsMap([story._id]);
  res.json({
    success: true,
    data: await formatStoryForResponse({
      story,
      viewer: req.user,
      chapterTotals: chapterTotalsMap
    })
  });
});

const updateStory = asyncHandler(async (req, res, next) => {
  const existing = await Story.findById(req.params.id);
  if (!existing) {
    return next(new AppError('Story not found', 404));
  }

  const isOwner = existing.createdBy?.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    return next(new AppError('Forbidden: only the author or admin can edit this story', 403));
  }

  const payload = { ...req.body };

  if (req.file) {
    payload.coverImage = `/uploads/${req.file.filename}`;
  }

  if (typeof payload.chapters === 'string') {
    payload.chapters = JSON.parse(payload.chapters || '[]');
  }
  if (typeof payload.chatCharacters === 'string') {
    payload.chatCharacters = JSON.parse(payload.chatCharacters || '[]');
  }
  if (Array.isArray(payload.chapters)) {
    payload.chapters = normalizeChapters(payload.chapters);
  }

  const owner = await User.findById(existing.createdBy).select('name');
  payload.author = owner?.name || existing.author;

  const story = await Story.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true
  }).populate('createdBy', 'name followers');

  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  const chapterTotalsMap = await getStoryChapterTotalsMap([story._id]);
  res.json({
    success: true,
    data: await formatStoryForResponse({
      story,
      viewer: req.user,
      chapterTotals: chapterTotalsMap
    })
  });
});

const deleteStory = asyncHandler(async (req, res, next) => {
  const existing = await Story.findById(req.params.id);
  if (!existing) {
    return next(new AppError('Story not found', 404));
  }

  const isOwner = existing.createdBy?.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    return next(new AppError('Forbidden: only the author or admin can delete this story', 403));
  }

  const story = await Story.findByIdAndDelete(req.params.id);

  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  res.json({ success: true, message: 'Story deleted' });
});

const toggleLike = asyncHandler(async (req, res, next) => {
  const story = await Story.findById(req.params.id).populate('createdBy', 'name followers');

  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  const hasLiked = story.likes.some((like) => like.toString() === req.user._id.toString());

  if (hasLiked) {
    story.likes = story.likes.filter((like) => like.toString() !== req.user._id.toString());
  } else {
    story.likes.push(req.user._id);
  }

  await story.save();
  const chapterTotalsMap = await getStoryChapterTotalsMap([story._id]);
  res.json({
    success: true,
    data: await formatStoryForResponse({
      story,
      viewer: req.user,
      chapterTotals: chapterTotalsMap
    })
  });
});

const toggleBookmark = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const id = req.params.id;

  const exists = user.bookmarks.some((bookmark) => bookmark.toString() === id);

  if (exists) {
    user.bookmarks = user.bookmarks.filter((bookmark) => bookmark.toString() !== id);
  } else {
    user.bookmarks.push(id);
  }

  await user.save();
  await user.populate('bookmarks');

  res.json({ success: true, data: user.bookmarks });
});

const getChapterMarks = asyncHandler(async (req, res, next) => {
  const story = await Story.findById(req.params.id).select('_id chapters');
  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  const chapter = normalizeChapterIndex(req.params.chapter);
  if (chapter >= (story.chapters?.length || 0)) {
    return next(new AppError('Chapter not found', 404));
  }

  const user = await User.findById(req.user._id).select('chapterInteractions');
  const current = (user.chapterInteractions || []).find(
    (entry) => entry.story?.toString() === story._id.toString() && entry.chapter === chapter
  );

  const { likeCount, bookmarkCount } = await getChapterMarkTotals(story._id, chapter);

  res.json({
    success: true,
    data: {
      chapter,
      liked: !!current?.liked,
      bookmarked: !!current?.bookmarked,
      likeCount,
      bookmarkCount
    }
  });
});

const toggleChapterMark = asyncHandler(async (req, res, next) => {
  const story = await Story.findById(req.params.id).select('_id chapters');
  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  const chapter = normalizeChapterIndex(req.params.chapter);
  if (chapter >= (story.chapters?.length || 0)) {
    return next(new AppError('Chapter not found', 404));
  }

  const { type } = req.body || {};
  if (!['like', 'bookmark'].includes(type)) {
    return next(new AppError('Invalid chapter mark type', 400));
  }

  const user = await User.findById(req.user._id);
  const interactions = [...(user.chapterInteractions || [])];
  const existingIndex = interactions.findIndex(
    (item) => item.story?.toString() === story._id.toString() && item.chapter === chapter
  );
  const existing = existingIndex >= 0
    ? {
        story: interactions[existingIndex].story,
        chapter: interactions[existingIndex].chapter,
        liked: !!interactions[existingIndex].liked,
        bookmarked: !!interactions[existingIndex].bookmarked,
        updatedAt: interactions[existingIndex].updatedAt || new Date()
      }
    : {
        story: story._id,
        chapter,
        liked: false,
        bookmarked: false,
        updatedAt: new Date()
      };

  if (type === 'like') {
    existing.liked = !existing.liked;
  } else {
    existing.bookmarked = !existing.bookmarked;
  }
  existing.updatedAt = new Date();

  if (existingIndex >= 0) {
    interactions.splice(existingIndex, 1);
  }
  if (existing.liked || existing.bookmarked) {
    interactions.push(existing);
  }

  user.chapterInteractions = interactions;
  user.markModified('chapterInteractions');
  await user.save();

  const { likeCount, bookmarkCount } = await getChapterMarkTotals(story._id, chapter);

  const saved = (user.chapterInteractions || []).find(
    (item) => item.story?.toString() === story._id.toString() && item.chapter === chapter
  );

  res.json({
    success: true,
    data: {
      chapter,
      liked: !!saved?.liked,
      bookmarked: !!saved?.bookmarked,
      likeCount,
      bookmarkCount
    }
  });
});

const rateStory = asyncHandler(async (req, res, next) => {
  const { rating } = req.body;
  const story = await Story.findById(req.params.id).populate('createdBy', 'name followers');

  if (!story) {
    return next(new AppError('Story not found', 404));
  }

  if (rating < 1 || rating > 5) {
    return next(new AppError('Rating must be between 1 and 5', 400));
  }

  const newTotal = story.totalRatings + 1;
  story.rating = ((story.rating * story.totalRatings) + rating) / newTotal;
  story.totalRatings = newTotal;
  await story.save();

  const chapterTotalsMap = await getStoryChapterTotalsMap([story._id]);
  res.json({
    success: true,
    data: await formatStoryForResponse({
      story,
      viewer: req.user,
      chapterTotals: chapterTotalsMap
    })
  });
});

const updateReadingProgress = asyncHandler(async (req, res) => {
  const { storyId, chapter } = req.body;
  const user = await User.findById(req.user._id);

  const existing = user.readingHistory.find((item) => item.story.toString() === storyId);

  if (existing) {
    existing.lastChapter = chapter;
    existing.lastRead = Date.now();
  } else {
    user.readingHistory.push({ story: storyId, lastChapter: chapter });
  }

  await user.save();
  res.json({ success: true, data: user.readingHistory });
});

const uploadAudioFile = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Audio file is required', 400));
  }

  res.status(201).json({
    success: true,
    data: {
      url: `/uploads/${req.file.filename}`
    }
  });
});

const getRecommendations = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('readingHistory bookmarks');
  const readIds = (user.readingHistory || []).map((entry) => entry.story.toString());
  const bookmarkIds = (user.bookmarks || []).map((id) => id.toString());
  const seenIds = [...new Set([...readIds, ...bookmarkIds])];

  const seenStories = await Story.find({ _id: { $in: seenIds } }).select('genre type');
  const genreCounts = {};
  for (const story of seenStories) {
    genreCounts[story.genre] = (genreCounts[story.genre] || 0) + 1;
  }
  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map((entry) => entry[0]);

  const query = { _id: { $nin: seenIds }, chapters: { $exists: true, $not: { $size: 0 } } };
  if (topGenres.length) query.genre = { $in: topGenres };

  const recommendations = await Story.find(query)
    .populate('createdBy', 'name followers')
    .sort({ views: -1, rating: -1 })
    .limit(8);

  if (recommendations.length < 4) {
    const fallback = await Story.find({ _id: { $nin: seenIds } })
      .populate('createdBy', 'name followers')
      .sort({ views: -1 })
      .limit(8);
    const merged = [...recommendations, ...fallback];
    const unique = merged.filter(
      (story, index, list) => list.findIndex((entry) => entry._id.toString() === story._id.toString()) === index
    );
    const limited = unique.slice(0, 8);
    const chapterTotalsMap = await getStoryChapterTotalsMap(limited.map((story) => story._id));

    return res.json({
      success: true,
      data: await Promise.all(
        limited.map((story) =>
          formatStoryForResponse({
            story,
            viewer: req.user,
            chapterTotals: chapterTotalsMap
          })
        )
      )
    });
  }

  const chapterTotalsMap = await getStoryChapterTotalsMap(recommendations.map((story) => story._id));
  res.json({
    success: true,
    data: await Promise.all(
      recommendations.map((story) =>
        formatStoryForResponse({
          story,
          viewer: req.user,
          chapterTotals: chapterTotalsMap
        })
      )
    )
  });
});

module.exports = {
  createStory,
  getStories,
  getStoryById,
  updateStory,
  deleteStory,
  toggleLike,
  toggleBookmark,
  getChapterMarks,
  toggleChapterMark,
  rateStory,
  updateReadingProgress,
  uploadAudioFile,
  getRecommendations
};
