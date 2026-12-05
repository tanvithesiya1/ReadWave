# ReadWave

ReadWave is an interactive reading platform demo built for college showcase work.

> College demo project - not production-ready.

## Project Overview

ReadWave supports:
- Chapter-based novel reading
- Chat-style story reading
- Audiobook playback
- Likes, comments, bookmarks
- Reading progress tracking
- Admin story and user management

## Tech Stack

- Frontend: Angular (standalone components + Router + HttpClient)
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Authentication: JWT
- Styling: SCSS dark glassmorphism theme
- Uploads: Multer

## Folder Structure

- `client/` Angular frontend
- `server/` Express backend

## Environment Setup

Create `server/.env` from `server/.env.example`:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<db_password>@cluster2.e0bmxjh.mongodb.net/readwave?retryWrites=true&w=majority&appName=Cluster2
JWT_SECRET=replace_with_secure_secret
JWT_EXPIRES_IN=7d
```

Notes:
- You can also use `MONGO_URI`; backend supports both.
- Replace `<db_password>` with URL-encoded password if it contains special characters.

## Install Dependencies

```bash
cd server
npm install

cd ../client
npm install
```

## Run Backend

```bash
cd server
npm run dev
```

## Run Frontend

```bash
cd client
npm start
```

Frontend default URL: `http://localhost:4200`

## Run Database Seed

```bash
cd server
npm run seed
```

Seed creates:
- 1 admin user
- 5 demo users
- 10 novels
- 5 chat stories
- 5 audiobooks
- sample comments and bookmarks

## Admin Credentials

- Email: `admin@readwave.com`
- Password: `admin123`
