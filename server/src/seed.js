require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const { resolveMongoUri } = require('./config/db');
const User = require('./models/User');
const Story = require('./models/Story');
const Comment = require('./models/Comment');

const shouldReset =
  process.argv.includes('--reset') ||
  String(process.env.SEED_RESET || '').toLowerCase() === 'true';

const snapshotPath = path.join(__dirname, 'seed-data.snapshot.json');

const defaultData = {
  users: [
    { name: 'ReadWave Admin', email: 'admin@readwave.com', passwordPlain: 'admin123', role: 'admin', photo: '', bookmarks: [], coins: 100, readingHistory: [], isPremium: false },
    { name: 'Aria Voss', email: 'demo1@readwave.com', passwordPlain: 'admin123', role: 'user', photo: '', bookmarks: [], coins: 100, readingHistory: [], isPremium: false },
    { name: 'Ethan Cole', email: 'demo2@readwave.com', passwordPlain: 'admin123', role: 'user', photo: '', bookmarks: [], coins: 100, readingHistory: [], isPremium: false },
    { name: 'Nadia Reem', email: 'demo3@readwave.com', passwordPlain: 'admin123', role: 'user', photo: '', bookmarks: [], coins: 100, readingHistory: [], isPremium: false },
    { name: 'Luca Ferri', email: 'demo4@readwave.com', passwordPlain: 'admin123', role: 'user', photo: '', bookmarks: [], coins: 100, readingHistory: [], isPremium: false },
    { name: 'Zara Malik', email: 'demo5@readwave.com', passwordPlain: 'admin123', role: 'user', photo: '', bookmarks: [], coins: 100, readingHistory: [], isPremium: false }
  ],
  stories: [
    {
      title: 'The Last Signal',
      authorEmail: 'admin@readwave.com',
      description: 'A lone astronaut receives a distress signal from a dead planet.',
      genre: 'Sci-Fi',
      coverImage: '/uploads/1774443893695-download-(2).jpeg',
      type: 'novel',
      chapters: [
        { title: 'Chapter 1: Static', content: 'The signal came at 0300 hours, cutting through the silence of deep space like a blade.', isPremium: false, coins: 0, audioUrl: '' },
        { title: 'Chapter 2: Origin', content: 'The coordinates pointed to a planet that had been declared lifeless for two centuries.', isPremium: false, coins: 0, audioUrl: '' }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Ember Court',
      authorEmail: 'admin@readwave.com',
      description: 'Political intrigue in a kingdom where fire is currency.',
      genre: 'Fantasy',
      coverImage: '/uploads/1774443879756-12.jpeg',
      type: 'novel',
      chapters: [
        { title: 'Chapter 1: The Throne Room', content: 'Every noble in the Ember Court carried a flame, a literal one, sealed in glass.', isPremium: false, coins: 0, audioUrl: '' },
        { title: 'Chapter 2: The Debt', content: 'Lord Caen owed three flames to the crown, and the crown had come to collect.', isPremium: false, coins: 0, audioUrl: '' }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Hollow Seasons',
      authorEmail: 'demo1@readwave.com',
      description: 'A girl who can feel the emotions of trees navigates a dying forest.',
      genre: 'Fantasy',
      coverImage: '/uploads/1774443972278-download-(3).jpeg',
      type: 'novel',
      chapters: [
        { title: 'Chapter 1: Root Memory', content: 'The oak at the edge of the village was grieving. Mira felt it the moment she touched its bark.', isPremium: false, coins: 0, audioUrl: '' },
        { title: 'Chapter 2: The Blight', content: 'Something was draining the forest from the inside, not disease, but intention.', isPremium: false, coins: 0, audioUrl: '' }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Midnight Texts',
      authorEmail: 'demo1@readwave.com',
      description: 'Two strangers connected by a wrong number unravel a city-wide mystery.',
      genre: 'Mystery',
      coverImage: '/uploads/1774443983809-download-(5).jpeg',
      type: 'chat',
      chapters: [
        {
          title: 'Thread 1',
          content: JSON.stringify([
            { sender: 'Mira', message: 'You sent me a photo of a crime scene. Who are you?' },
            { sender: 'Kai', message: 'Wrong number. Delete it. Please.' },
            { sender: 'Mira', message: 'I already saw it. What is going on?' },
            { sender: 'Kai', message: 'Meet me at the old pier. Come alone.' }
          ]),
          isPremium: false,
          coins: 0,
          audioUrl: ''
        }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Iron Meridian',
      authorEmail: 'demo2@readwave.com',
      description: 'A war veteran discovers his memories were manufactured.',
      genre: 'Sci-Fi',
      coverImage: '/uploads/1774450504712-download-(10).jpeg',
      type: 'novel',
      chapters: [
        { title: 'Chapter 1: Discharge', content: 'The war ended on a Tuesday. By Wednesday, Marcus could not remember why it started.', isPremium: false, coins: 0, audioUrl: '' },
        { title: 'Chapter 2: The Gap', content: 'Three years of service, and not a single face he could name. The doctors called it trauma.', isPremium: false, coins: 0, audioUrl: '' }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Voices in the Static',
      authorEmail: 'demo2@readwave.com',
      description: 'An audio drama about a radio host who starts receiving calls from the future.',
      genre: 'Mystery',
      coverImage: '/uploads/1774450534001-siyah-evren-_-beyza-aksoy.jpeg',
      type: 'audio',
      chapters: [
        { title: 'Episode 1: First Call', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
        { title: 'Episode 2: The Date', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
        { title: 'Episode 3: Feedback Loop', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' }
      ],
      chatCharacters: [],
      audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Ibadat',
      authorEmail: 'demo3@readwave.com',
      description: 'A spiritual journey told through late-night conversations.',
      genre: 'Romance',
      coverImage: '/uploads/1774450700168-Ã°ÂŸÂŒÂº-Grace-in-Bloom-_-Watercolor-Portrait-Art-Ã°ÂŸÂŒÂº-A-soft-semi-realistic-watercolor-portrait-inspired-by.jpeg',
      type: 'chat',
      chapters: [
        {
          title: 'Night 1',
          content: JSON.stringify([
            { sender: 'Noor', message: 'Do you ever pray for someone you have never met?' },
            { sender: 'Zain', message: 'Every night. Is that strange?' },
            { sender: 'Noor', message: 'No. I think that is the purest kind of love.' }
          ]),
          isPremium: false,
          coins: 0,
          audioUrl: ''
        }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Desert Frequency',
      authorEmail: 'demo3@readwave.com',
      description: 'A Bedouin storyteller records ancient tales before they are lost forever.',
      genre: 'Adventure',
      coverImage: '/uploads/1774450566485-Wattpad-nickname_-Algoritmalar_.jpeg',
      type: 'audio',
      chapters: [
        { title: 'Episode 1: The Oasis', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3' },
        { title: 'Episode 2: Sand and Stars', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3' },
        { title: 'Episode 3: The Last Caravan', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' }
      ],
      chatCharacters: [],
      audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'The Glass Cartographer',
      authorEmail: 'demo4@readwave.com',
      description: 'A mapmaker who draws places that do not exist until they do.',
      genre: 'Fantasy',
      coverImage: '/uploads/1774444153469-download-(8).jpeg',
      type: 'novel',
      chapters: [
        { title: 'Chapter 1: The First Map', content: 'Luca drew the city of Verano on a blank page. Three weeks later, it appeared on the coast.', isPremium: false, coins: 0, audioUrl: '' },
        { title: 'Chapter 2: Consequences', content: 'The people of Verano had no memory of not existing. That was the terrifying part.', isPremium: false, coins: 0, audioUrl: '' }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Signal Lost',
      authorEmail: 'demo5@readwave.com',
      description: 'Survivors of a blackout communicate through a dying chat app.',
      genre: 'Mystery',
      coverImage: '/uploads/1774444032897-download-(7).jpeg',
      type: 'chat',
      chapters: [
        {
          title: 'Day 1',
          content: JSON.stringify([
            { sender: 'Zara', message: 'Is anyone still connected?' },
            { sender: 'Rafi', message: 'Barely. My battery is at 4%.' },
            { sender: 'Zara', message: 'The grid has been down for 6 hours. Something is wrong.' },
            { sender: 'Rafi', message: 'I know. I saw them take the engineers.' }
          ]),
          isPremium: false,
          coins: 0,
          audioUrl: ''
        }
      ],
      chatCharacters: [],
      audioUrl: '',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    },
    {
      title: 'Echoes of Karachi',
      authorEmail: 'demo5@readwave.com',
      description: 'A sound artist captures the vanishing soundscapes of an old city.',
      genre: 'Adventure',
      coverImage: '/uploads/1774444022948-download-(6).jpeg',
      type: 'audio',
      chapters: [
        { title: 'Episode 1: The Old Market', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
        { title: 'Episode 2: Monsoon', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' },
        { title: 'Episode 3: Last Call to Prayer', content: '', isPremium: false, coins: 0, audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3' }
      ],
      chatCharacters: [],
      audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
      likes: [],
      views: 0,
      status: 'ongoing',
      tags: [],
      rating: 0,
      totalRatings: 0,
      isPremium: false,
      featured: false,
      trending: false
    }
  ],
  comments: [
    { userEmail: 'demo1@readwave.com', storyTitle: 'The Last Signal', content: 'The opening line gave me chills. Incredible start!' },
    { userEmail: 'demo2@readwave.com', storyTitle: 'Hollow Seasons', content: 'Mira is such a unique character. Love the concept.' },
    { userEmail: 'demo3@readwave.com', storyTitle: 'Iron Meridian', content: 'The memory loss angle is so well done.' },
    { userEmail: 'demo4@readwave.com', storyTitle: 'Ibadat', content: 'Ibadat touched my heart. Beautiful writing.' },
    { userEmail: 'demo5@readwave.com', storyTitle: 'The Glass Cartographer', content: 'The Glass Cartographer is pure magic.' },
    { userEmail: 'demo1@readwave.com', storyTitle: 'Ember Court', content: 'Ember Court world-building is next level.' },
    { userEmail: 'demo2@readwave.com', storyTitle: 'Signal Lost', content: 'Signal Lost kept me on edge the whole time.' }
  ]
};

function normalizeId(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return String(value);
}

function writeSnapshot(snapshot) {
  fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
}

function loadSnapshot() {
  if (!fs.existsSync(snapshotPath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
}

async function snapshotCurrentDatabase() {
  const [usersRaw, storiesRaw, commentsRaw] = await Promise.all([
    User.find().select('+password').sort({ createdAt: 1 }).lean(),
    Story.find().sort({ createdAt: 1 }).lean(),
    Comment.find().sort({ createdAt: 1 }).lean()
  ]);

  const users = usersRaw.map((user) => ({
    name: user.name,
    email: user.email,
    password: user.password,
    role: user.role,
    photo: user.photo || '',
    bookmarks: (user.bookmarks || []).map(normalizeId),
    coins: user.coins ?? 100,
    readingHistory: (user.readingHistory || []).map((entry) => ({
      story: normalizeId(entry.story),
      lastChapter: entry.lastChapter ?? 0,
      lastRead: entry.lastRead || new Date().toISOString()
    })),
    isPremium: !!user.isPremium,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  }));

  const emailByUserId = new Map(usersRaw.map((user) => [normalizeId(user._id), user.email]));
  const storyTitleById = new Map(storiesRaw.map((story) => [normalizeId(story._id), story.title]));

  const stories = storiesRaw.map((story) => ({
    title: story.title,
    author: story.author,
    authorEmail: emailByUserId.get(normalizeId(story.createdBy)) || '',
    description: story.description,
    genre: story.genre,
    coverImage: story.coverImage || '',
    type: story.type,
    chapters: (story.chapters || []).map((chapter) => ({
      title: chapter.title,
      content: chapter.content || '',
      isPremium: !!chapter.isPremium,
      coins: chapter.coins ?? 0,
      audioUrl: chapter.audioUrl || ''
    })),
    chatCharacters: (story.chatCharacters || []).map((character) => ({
      name: character.name,
      image: character.image || '',
      intro: character.intro || '',
      side: character.side === 'right' ? 'right' : 'left'
    })),
    audioUrl: story.audioUrl || '',
    likes: (story.likes || []).map((id) => emailByUserId.get(normalizeId(id))).filter(Boolean),
    views: story.views ?? 0,
    status: story.status || 'ongoing',
    tags: story.tags || [],
    rating: story.rating ?? 0,
    totalRatings: story.totalRatings ?? 0,
    isPremium: !!story.isPremium,
    featured: !!story.featured,
    trending: !!story.trending,
    createdAt: story.createdAt,
    updatedAt: story.updatedAt
  }));

  const comments = commentsRaw
    .map((comment) => ({
      userEmail: emailByUserId.get(normalizeId(comment.user)) || '',
      storyTitle: storyTitleById.get(normalizeId(comment.story)) || '',
      content: comment.content,
      createdAt: comment.createdAt
    }))
    .filter((comment) => comment.userEmail && comment.storyTitle);

  return { users, stories, comments };
}

async function insertSnapshot(snapshot) {
  const hashedUsers = [];
  for (const user of snapshot.users || []) {
    const password = user.password || await bcrypt.hash(user.passwordPlain || 'admin123', 10);
    hashedUsers.push({
      name: user.name,
      email: user.email,
      password,
      role: user.role === 'admin' ? 'admin' : 'user',
      photo: user.photo || '',
      bookmarks: [],
      coins: user.coins ?? 100,
      readingHistory: [],
      isPremium: !!user.isPremium,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    });
  }

  const insertedUsers = await User.insertMany(hashedUsers);
  const userByEmail = new Map(insertedUsers.map((user) => [user.email, user]));

  const storyDocs = (snapshot.stories || []).map((story) => {
    const author = userByEmail.get(story.authorEmail);
    return {
      title: story.title,
      author: story.author || author?.name || '',
      description: story.description,
      genre: story.genre,
      coverImage: story.coverImage || '',
      type: story.type,
      chapters: (story.chapters || []).map((chapter) => ({
        title: chapter.title,
        content: chapter.content || '',
        isPremium: !!chapter.isPremium,
        coins: chapter.coins ?? 0,
        audioUrl: chapter.audioUrl || ''
      })),
      chatCharacters: (story.chatCharacters || []).map((character) => ({
        name: character.name,
        image: character.image || '',
        intro: character.intro || '',
        side: character.side === 'right' ? 'right' : 'left'
      })),
      audioUrl: story.audioUrl || '',
      createdBy: author?._id,
      likes: (story.likes || []).map((email) => userByEmail.get(email)?._id).filter(Boolean),
      views: story.views ?? 0,
      status: story.status || 'ongoing',
      tags: story.tags || [],
      rating: story.rating ?? 0,
      totalRatings: story.totalRatings ?? 0,
      isPremium: !!story.isPremium,
      featured: !!story.featured,
      trending: !!story.trending,
      createdAt: story.createdAt,
      updatedAt: story.updatedAt
    };
  }).filter((story) => !!story.createdBy);

  const insertedStories = await Story.insertMany(storyDocs);
  const storyByTitle = new Map(insertedStories.map((story) => [story.title, story]));

  const snapshotUsersByEmail = new Map((snapshot.users || []).map((user) => [user.email, user]));
  for (const user of insertedUsers) {
    const snapshotUser = snapshotUsersByEmail.get(user.email);
    if (!snapshotUser) continue;

    user.bookmarks = (snapshotUser.bookmarks || [])
      .map((bookmarkId) => {
        const originalStory = (snapshot.stories || []).find((story) => normalizeId(story._id) === normalizeId(bookmarkId));
        return originalStory ? storyByTitle.get(originalStory.title)?._id : null;
      })
      .filter(Boolean);

    user.readingHistory = (snapshotUser.readingHistory || [])
      .map((entry) => {
        const originalStory = (snapshot.stories || []).find((story) => normalizeId(story._id) === normalizeId(entry.story));
        const restoredStory = originalStory ? storyByTitle.get(originalStory.title) : null;
        if (!restoredStory) return null;
        return {
          story: restoredStory._id,
          lastChapter: entry.lastChapter ?? 0,
          lastRead: entry.lastRead || new Date().toISOString()
        };
      })
      .filter(Boolean);

    await user.save();
  }

  const commentDocs = (snapshot.comments || [])
    .map((comment) => {
      const user = userByEmail.get(comment.userEmail);
      const story = storyByTitle.get(comment.storyTitle);
      if (!user || !story) return null;
      return {
        user: user._id,
        story: story._id,
        content: comment.content,
        createdAt: comment.createdAt
      };
    })
    .filter(Boolean);

  if (commentDocs.length) {
    await Comment.insertMany(commentDocs);
  }
}

async function databaseHasData() {
  const [users, stories, comments] = await Promise.all([
    User.countDocuments(),
    Story.countDocuments(),
    Comment.countDocuments()
  ]);
  return users > 0 || stories > 0 || comments > 0;
}

const run = async () => {
  await mongoose.connect(resolveMongoUri(), { serverSelectionTimeoutMS: 10000 });

  const hasData = await databaseHasData();
  let snapshot = loadSnapshot();

  if (hasData) {
    snapshot = await snapshotCurrentDatabase();
    writeSnapshot(snapshot);
    console.log(`Seed snapshot updated from current database: ${path.basename(snapshotPath)}`);
  }

  if (!snapshot) {
    snapshot = defaultData;
    writeSnapshot(snapshot);
    console.log(`Seed snapshot created from bundled defaults: ${path.basename(snapshotPath)}`);
  }

  if (shouldReset) {
    await Promise.all([User.deleteMany({}), Story.deleteMany({}), Comment.deleteMany({})]);
    await insertSnapshot(snapshot);
    console.log('Seed reset mode: database was rebuilt from the latest snapshot.');
  } else if (!hasData) {
    await insertSnapshot(snapshot);
    console.log('Seed preserve mode: database was empty, so snapshot data was restored.');
  } else {
    console.log('Seed preserve mode: existing database data was kept exactly as-is.');
  }

  console.log('Seed complete');
  console.log(`Mode: ${shouldReset ? 'reset' : 'preserve'}`);
  console.log(`Snapshot: ${snapshotPath}`);
  console.log('Tip: any current DB changes are captured into the snapshot when you run seed.');
  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error('Seed failed:', error);
  await mongoose.disconnect();
  process.exit(1);
});
