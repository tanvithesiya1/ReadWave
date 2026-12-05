import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/landing/landing.component').then((m) => m.LandingComponent)
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent)
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register.component').then((m) => m.RegisterComponent)
  },
  {
    path: 'discover',
    canActivate: [authGuard],
    loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent)
  },
  {
    path: 'stories/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/story-detail/story-detail.component').then((m) => m.StoryDetailComponent)
  },
  {
    path: 'authors/:author',
    canActivate: [authGuard],
    data: { mode: 'author' },
    loadComponent: () => import('./features/browse-collection/browse-collection.component').then((m) => m.BrowseCollectionComponent)
  },
  {
    path: 'genres/:genre',
    canActivate: [authGuard],
    data: { mode: 'genre' },
    loadComponent: () => import('./features/browse-collection/browse-collection.component').then((m) => m.BrowseCollectionComponent)
  },
  {
    path: 'reader/novel/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/novel-reader/novel-reader.component').then((m) => m.NovelReaderComponent)
  },
  {
    path: 'reader/chat/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/chat-reader/chat-reader.component').then((m) => m.ChatReaderComponent)
  },
  {
    path: 'reader/audio/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/audio-player/audio-player.component').then((m) => m.AudioPlayerComponent)
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/profile.component').then((m) => m.ProfileComponent)
  },
  {
    path: 'studio',
    canActivate: [authGuard],
    loadComponent: () => import('./features/admin/admin-panel.component').then((m) => m.AdminPanelComponent)
  },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./features/admin/admin-panel.component').then((m) => m.AdminPanelComponent)
  },
  {
    path: '**',
    loadComponent: () => import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent)
  }
];
