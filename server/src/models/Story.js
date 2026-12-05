const mongoose = require('mongoose');

const chapterSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    content: { type: String, default: '' },
    accessType: {
      type: String,
      enum: ['free', 'followers', 'paid'],
      default: 'free'
    },
    coinCost: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator(value) {
          if (this.accessType !== 'paid') {
            return value === 0;
          }
          return value >= 5;
        },
        message: 'Paid chapters must cost at least 5 coins'
      }
    },
    audioUrl: { type: String, default: '' }
  },
  { _id: true }
);

const chatCharacterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    image: { type: String, default: '' },
    intro: { type: String, default: '' },
    side: { type: String, enum: ['left', 'right'], default: 'left' }
  },
  { _id: false }
);

const storySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    author: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      required: true
    },
    genre: {
      type: String,
      required: true,
      trim: true
    },
    coverImage: {
      type: String,
      default: ''
    },
    type: {
      type: String,
      enum: ['novel', 'chat', 'audio'],
      required: true
    },
    chapters: {
      type: [chapterSchema],
      default: []
    },
    chatCharacters: {
      type: [chatCharacterSchema],
      default: []
    },
    audioUrl: {
      type: String,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    views: {
      type: Number,
      default: 0
    },
    status: {
      type: String,
      enum: ['ongoing', 'completed'],
      default: 'ongoing'
    },
    tags: [String],
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    totalRatings: {
      type: Number,
      default: 0
    },
    isPremium: {
      type: Boolean,
      default: false
    },
    featured: {
      type: Boolean,
      default: false
    },
    trending: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

storySchema.index({ genre: 1, type: 1 });
storySchema.index({ createdAt: -1 });
storySchema.index({ title: 'text' });
storySchema.index({ views: -1 });
storySchema.index({ rating: -1 });

module.exports = mongoose.model('Story', storySchema);
