# ReadWave — App Overview

## What is ReadWave?

ReadWave is a full-stack interactive reading platform supporting three story formats:
- **Novel** — chapter-based text reading with adjustable font size
- **Chat Story** — WhatsApp-style message thread fiction
- **Audiobook** — episode-based audio player with speed control

---

## Tech Stack

| Layer      | Technology                              |
|------------|-----------------------------------------|
| Frontend   | Angular 19 (standalone components)      |
| Backend    | Node.js + Express                       |
| Database   | MongoDB + Mongoose                      |
| Auth       | JWT (Bearer token via HttpClient interceptor) |
| Uploads    | Multer (cover images + audio files)     |
| Styling    | SCSS — dark glassmorphism theme         |

---

## Folder Structure

```
ReadWave/
├── client/                  Angular frontend
│   └── src/app/
│       ├── core/
│       │   ├── guards/      auth.guard, admin.guard
│       │   ├── interceptors/ auth.interceptor (attaches JWT)
│       │   ├── models/      types.ts (User, Story, Chapter, etc.)
│       │   └── services/    auth, story, user, toast, loading
│       ├── features/
│       │   ├── landing/     Public home page
│       │   ├── auth/        Login + Register
│       │   ├── dashboard/   Discover page (search, trending, recommendations)
│       │   ├── story-detail/ Story info + comments + like/bookmark
│       │   ├── novel-reader/ Chapter reader with font size control
│       │   ├── chat-reader/ Chat-style story reader
│       │   ├── audio-player/ Audio episode player
│       │   ├── profile/     User profile + edit + bookmarks
│       │   ├── admin/       Creator Studio + Admin panel
│       │   └── not-found/   404 page
│       └── shared/
│           └── components/  navbar, modal, toast, spinner, skeleton
│
└── server/                  Express backend
    └── src/
        ├── config/          db.js (MongoDB connection)
        ├── controllers/     auth, story, user, comment
        ├── middleware/       authMiddleware, uploadMiddleware, errorHandler
        ├── models/          User, Story, Comment
        ├── routes/          authRoutes, storyRoutes, userRoutes, commentRoutes
        └── utils/           AppError, asyncHandler, generateToken
```

---

## API Endpoints

### Auth
| Method | Route               | Access  |
|--------|---------------------|---------|
| POST   | /api/auth/register  | Public  |
| POST   | /api/auth/login     | Public  |
| POST   | /api/auth/logout    | Public  |

### Stories
| Method | Route                          | Access        |
|--------|--------------------------------|---------------|
| GET    | /api/stories                   | Public        |
| GET    | /api/stories/recommendations   | Auth required |
| GET    | /api/stories/:id               | Public        |
| POST   | /api/stories                   | Auth required |
| PUT    | /api/stories/:id               | Owner / Admin |
| DELETE | /api/stories/:id               | Owner / Admin |
| PATCH  | /api/stories/:id/like          | Auth required |
| PATCH  | /api/stories/:id/bookmark      | Auth required |
| POST   | /api/stories/:id/rate          | Auth required |
| POST   | /api/stories/progress          | Auth required |
| POST   | /api/stories/upload-audio      | Auth required |

### Users
| Method | Route           | Access     |
|--------|-----------------|------------|
| GET    | /api/users/me   | Auth       |
| PUT    | /api/users/me   | Auth       |
| DELETE | /api/users/me   | Auth       |
| GET    | /api/users      | Admin only |

### Comments
| Method | Route                        | Access |
|--------|------------------------------|--------|
| GET    | /api/comments/:storyId       | Public |
| POST   | /api/comments                | Auth   |

---

## Key Features

- JWT authentication with Bearer token interceptor
- Role-based access: `user` and `admin`
- 3 story types with dedicated readers
- Reading progress saved to localStorage + synced to backend
- Font size preference persisted across sessions
- Real genre-based recommendation engine (uses reading history + bookmarks)
- Real "Continue Reading" from user's actual reading history
- Like, bookmark, star rating, comment system
- Creator Studio: create/edit/delete stories with cover + audio upload
- Admin panel: manage all stories and view all users
- Soft-delete with undo (trash system in admin panel)
- Seed system with snapshot/restore (preserves real data across reseeds)

---

## Running Locally

```bash
# 1. Setup environment
cp server/.env.example server/.env
# Edit server/.env with your MongoDB URI and JWT_SECRET

# 2. Install dependencies
cd server && npm install
cd ../client && npm install

# 3. Seed the database (first time)
cd server && npm run seed

# 4. Start backend
cd server && npm run dev

# 5. Start frontend (new terminal)
cd client && npm start
```

Frontend: http://localhost:4200  
Backend: http://localhost:5000

**Admin login:** admin@readwave.com / admin123
