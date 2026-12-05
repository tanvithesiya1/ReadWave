const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Story = require('../models/Story');
const Comment = require('../models/Comment');
const Transaction = require('../models/Transaction');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { isReadwaveEmail, normalizeEmail } = require('../utils/emailValidation');

const enrichUser = (user) => {
  if (!user) return user;
  const data = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  return {
    ...data,
    followersCount: Array.isArray(data.followers) ? data.followers.length : 0,
    followingCount: Array.isArray(data.following) ? data.following.length : 0
  };
};

const publicUserShape = (user) => {
  if (!user) return null;
  const data = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  return {
    _id: data._id?.toString?.() || data._id,
    name: data.name,
    email: data.email,
    photo: data.photo || '',
    role: data.role || 'user'
  };
};

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getMe = asyncHandler(async (req, res) => {
  const me = await User.findById(req.user._id)
    .select('-password')
    .populate('bookmarks')
    .populate('followers', 'name email photo role')
    .populate('following', 'name email photo role');
  res.json({ success: true, data: enrichUser(me) });
});

const deleteMe = asyncHandler(async (req, res) => {
  const { currentPassword } = req.body;

  if (!currentPassword) {
    return res.status(400).json({ success: false, message: 'Current password is required to delete your account' });
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const passwordMatches = await bcrypt.compare(currentPassword, user.password);
  if (!passwordMatches) {
    return res.status(400).json({ success: false, message: 'Incorrect password' });
  }

  const ownedStories = await Story.find({ createdBy: user._id }).select('_id');
  const ownedStoryIds = ownedStories.map((story) => story._id);

  await Promise.all([
    Story.deleteMany({ createdBy: user._id }),
    Story.updateMany({}, { $pull: { likes: user._id } }),
    Comment.deleteMany({
      $or: [{ user: user._id }, { story: { $in: ownedStoryIds } }]
    }),
    Transaction.deleteMany({ userId: user._id }),
    User.updateMany(
      { _id: { $ne: user._id } },
      {
        $pull: {
          bookmarks: { $in: ownedStoryIds },
          readingHistory: { story: { $in: ownedStoryIds } },
          followers: user._id,
          following: user._id
        }
      }
    )
  ]);

  await User.findByIdAndDelete(user._id);

  res.json({ success: true, message: 'Account deleted' });
});

const updateMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  let nameChanged = false;

  if (typeof req.body.name === 'string' && req.body.name.trim()) {
    const nextName = req.body.name.trim();
    if (nextName !== user.name) {
      user.name = nextName;
      nameChanged = true;
    }
  }

  if (typeof req.body.email === 'string' && req.body.email.trim()) {
    const newEmail = normalizeEmail(req.body.email);
    if (newEmail !== user.email) {
      const { currentPassword } = req.body;
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Current password required to change email' });
      }
      if (!isReadwaveEmail(newEmail)) {
        return res.status(400).json({ success: false, message: 'Email must end with @readwave.com' });
      }
      const match = await bcrypt.compare(currentPassword, user.password);
      if (!match) {
        return res.status(400).json({ success: false, message: 'Incorrect password' });
      }
      const exists = await User.findOne({ email: newEmail });
      if (exists) {
        return res.status(400).json({ success: false, message: 'Email already in use' });
      }
      user.email = newEmail;
    }
  }

  if (req.file) {
    user.photo = `/uploads/${req.file.filename}`;
  } else if (typeof req.body.photo === 'string') {
    user.photo = req.body.photo;
  }

  if (typeof req.body.password === 'string' && req.body.password.trim()) {
    const { currentPassword } = req.body;
    if (!currentPassword) {
      return res.status(400).json({ success: false, message: 'Current password required to set a new password' });
    }
    const match = await bcrypt.compare(currentPassword, user.password);
    if (!match) {
      return res.status(400).json({ success: false, message: 'Incorrect password' });
    }
    user.password = await bcrypt.hash(req.body.password.trim(), 10);
  }

  await user.save();
  if (nameChanged) {
    await Story.updateMany({ createdBy: user._id }, { $set: { author: user.name } });
  }
  const updatedUser = await User.findById(req.user._id)
    .select('-password')
    .populate('bookmarks')
    .populate('followers', 'name email photo role')
    .populate('following', 'name email photo role');
  res.json({ success: true, data: enrichUser(updatedUser) });
});

const getUsers = asyncHandler(async (_, res) => {
  const users = await User.find().select('-password').sort({ createdAt: -1 });
  res.json({ success: true, data: users.map((user) => enrichUser(user)) });
});

const getPublicUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .select('-password')
    .populate('followers', 'name email photo role')
    .populate('following', 'name email photo role');

  if (!user) {
    throw new AppError('User not found', 404);
  }

  res.json({ success: true, data: enrichUser(user) });
});

const getPublicUserByName = asyncHandler(async (req, res) => {
  const rawName = `${req.params.name || ''}`.trim();
  if (!rawName) {
    throw new AppError('User not found', 404);
  }

  const user = await User.findOne({ name: { $regex: `^${escapeRegex(rawName)}$`, $options: 'i' } })
    .select('-password')
    .populate('followers', 'name email photo role')
    .populate('following', 'name email photo role');

  if (!user) {
    throw new AppError('User not found', 404);
  }

  res.json({ success: true, data: enrichUser(user) });
});

const lookupUsers = asyncHandler(async (req, res) => {
  const rawIds = `${req.query.ids || ''}`
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  const uniqueIds = [...new Set(rawIds)].slice(0, 100);
  if (!uniqueIds.length) {
    return res.json({ success: true, data: [] });
  }

  const users = await User.find({ _id: { $in: uniqueIds } }).select('name email photo role');
  res.json({ success: true, data: users.map((user) => publicUserShape(user)) });
});

const getRecentActivity = asyncHandler(async (req, res) => {
  const activities = await Transaction.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(12)
    .lean();

  const chapterIds = activities.map((entry) => entry.chapterId).filter(Boolean);
  const stories = chapterIds.length ? await Story.find({ 'chapters._id': { $in: chapterIds } }).select('title chapters') : [];

  const chapterMeta = new Map();
  for (const story of stories) {
    for (const chapter of story.chapters || []) {
      if (!chapter?._id) continue;
      chapterMeta.set(chapter._id.toString(), {
        chapterTitle: chapter.title,
        storyTitle: story.title
      });
    }
  }

  res.json({
    success: true,
    data: activities.map((entry) => {
      const meta = entry.chapterId ? chapterMeta.get(entry.chapterId.toString()) : null;
      return {
        ...entry,
        chapterId: entry.chapterId?.toString?.() || null,
        chapterTitle: meta?.chapterTitle || '',
        storyTitle: meta?.storyTitle || ''
      };
    })
  });
});

const getCreatorStats = asyncHandler(async (req, res) => {
  const stories = await Story.find({ createdBy: req.user._id }).select('title chapters');
  const chapterEntries = stories.flatMap((story) =>
    (story.chapters || [])
      .filter((chapter) => chapter?._id && (chapter.coinCost || 0) > 0)
      .map((chapter) => ({
        chapterId: chapter._id.toString(),
        chapterTitle: chapter.title,
        storyId: story._id.toString(),
        storyTitle: story.title,
        coinCost: chapter.coinCost || 0
      }))
  );

  if (!chapterEntries.length) {
    return res.json({
      success: true,
      data: {
        totalCoinsEarned: 0,
        totalUnlocks: 0,
        chapterStats: []
      }
    });
  }

  const chapterIds = chapterEntries.map((entry) => entry.chapterId);
  const unlockStats = await Transaction.aggregate([
    {
      $match: {
        userId: req.user._id,
        type: 'earn',
        source: 'unlock',
        chapterId: { $in: chapterIds.map((id) => Story.db.base.Types.ObjectId.createFromHexString(id)) }
      }
    },
    {
      $group: {
        _id: '$chapterId',
        unlocks: { $sum: 1 },
        coinsEarned: { $sum: '$amount' }
      }
    }
  ]);

  const unlockMap = new Map(
    unlockStats.map((entry) => [
      entry._id.toString(),
      { unlocks: entry.unlocks || 0, coinsEarned: entry.coinsEarned || 0 }
    ])
  );

  const chapterStats = chapterEntries.map((entry) => ({
    ...entry,
    unlocks: unlockMap.get(entry.chapterId)?.unlocks || 0,
    coinsEarned: unlockMap.get(entry.chapterId)?.coinsEarned || 0
  }));

  res.json({
    success: true,
    data: {
      totalCoinsEarned: chapterStats.reduce((sum, entry) => sum + entry.coinsEarned, 0),
      totalUnlocks: chapterStats.reduce((sum, entry) => sum + entry.unlocks, 0),
      chapterStats
    }
  });
});

const toggleFollowUser = asyncHandler(async (req, res, next) => {
  if (req.user._id.toString() === req.params.id) {
    return next(new AppError('You cannot follow yourself', 400));
  }

  const [currentUser, targetUser] = await Promise.all([
    User.findById(req.user._id),
    User.findById(req.params.id)
  ]);

  if (!currentUser || !targetUser) {
    return next(new AppError('User not found', 404));
  }

  const targetId = targetUser._id.toString();
  const currentId = currentUser._id.toString();
  const isFollowing = (currentUser.following || []).some((entry) => entry.toString() === targetId);

  if (isFollowing) {
    currentUser.following = (currentUser.following || []).filter((entry) => entry.toString() !== targetId);
    targetUser.followers = (targetUser.followers || []).filter((entry) => entry.toString() !== currentId);
  } else {
    currentUser.following.push(targetUser._id);
    targetUser.followers.push(currentUser._id);
  }

  await Promise.all([currentUser.save(), targetUser.save()]);

  res.json({
    success: true,
    data: {
      following: !isFollowing,
      currentUser: enrichUser(currentUser),
      targetUser: enrichUser(targetUser)
    }
  });
});

const claimDailyLoginReward = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const now = new Date();
  const lastClaim = user.lastDailyRewardAt ? new Date(user.lastDailyRewardAt) : null;
  const alreadyClaimedToday = !!lastClaim
    && lastClaim.getFullYear() === now.getFullYear()
    && lastClaim.getMonth() === now.getMonth()
    && lastClaim.getDate() === now.getDate();

  if (alreadyClaimedToday) {
    return res.json({
      success: true,
      data: {
        claimed: false,
        coins: user.coins || 0,
        message: 'Daily reward already claimed today'
      }
    });
  }

  user.coins = (user.coins || 0) + 5;
  user.lastDailyRewardAt = now;
  await user.save();
  await Transaction.create({
    userId: user._id,
    type: 'earn',
    amount: 5,
    source: 'daily_login'
  });

  res.json({
    success: true,
    data: {
      claimed: true,
      coins: user.coins,
      reward: 5
    }
  });
});

const deleteUser = asyncHandler(async (_req, res) => {
  return res.status(403).json({
    success: false,
    message: 'User removal is disabled'
  });
});

module.exports = {
  getMe,
  updateMe,
  deleteMe,
  getUsers,
  getPublicUser,
  getPublicUserByName,
  lookupUsers,
  getRecentActivity,
  getCreatorStats,
  toggleFollowUser,
  claimDailyLoginReward,
  deleteUser
};
