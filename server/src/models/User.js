const mongoose = require('mongoose');
const { READWAVE_EMAIL_REGEX } = require('../utils/emailValidation');

const unlockedChapterSchema = new mongoose.Schema(
  {
    chapterId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    unlockedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [READWAVE_EMAIL_REGEX, 'Email must end with @readwave.com']
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false
    },
    photo: {
      type: String,
      default: ''
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user'
    },
    bookmarks: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Story'
      }
    ],
    coins: {
      type: Number,
      default: 100
    },
    followers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    following: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    unlockedChapters: {
      type: [unlockedChapterSchema],
      default: []
    },
    lastDailyRewardAt: {
      type: Date,
      default: null
    },
    readingHistory: [
      {
        story: { type: mongoose.Schema.Types.ObjectId, ref: 'Story' },
        lastChapter: { type: Number, default: 0 },
        lastRead: { type: Date, default: Date.now }
      }
    ],
    chapterInteractions: [
      {
        story: { type: mongoose.Schema.Types.ObjectId, ref: 'Story' },
        chapter: { type: Number, required: true },
        liked: { type: Boolean, default: false },
        bookmarked: { type: Boolean, default: false },
        updatedAt: { type: Date, default: Date.now }
      }
    ],
    isPremium: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('User', userSchema);
