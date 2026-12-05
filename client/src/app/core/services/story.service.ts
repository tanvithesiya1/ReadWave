import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments';
import {
  ChapterContentResponse,
  ChapterMarks,
  CommentModel,
  Story,
  UnlockChapterResult
} from '../models/types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class StoryService {
  private readonly apiUrl = `${environment.apiUrl}/stories`;
  private readonly chapterApiUrl = `${environment.apiUrl}/chapters`;

  constructor(private readonly http: HttpClient) {}

  getStories(filters?: { genre?: string; type?: string; search?: string; limit?: number }): Observable<Story[]> {
    let params = new HttpParams();
    if (filters?.genre) params = params.set('genre', filters.genre);
    if (filters?.type) params = params.set('type', filters.type);
    if (filters?.search) params = params.set('search', filters.search);
    params = params.set('limit', String(filters?.limit ?? 50));

    return this.http.get<ApiResponse<Story[]>>(this.apiUrl, { params }).pipe(map((res) => res.data));
  }

  getStoryById(id: string): Observable<Story> {
    return this.http.get<ApiResponse<Story>>(`${this.apiUrl}/${id}`).pipe(map((res) => res.data));
  }

  addStory(payload: FormData): Observable<Story> {
    return this.http.post<ApiResponse<Story>>(this.apiUrl, payload).pipe(map((res) => res.data));
  }

  updateStory(id: string, payload: FormData): Observable<Story> {
    return this.http
      .put<ApiResponse<Story>>(`${this.apiUrl}/${id}`, payload)
      .pipe(map((res) => res.data));
  }

  deleteStory(id: string): Observable<{ message: string }> {
    return this.http
      .delete<ApiResponse<null>>(`${this.apiUrl}/${id}`)
      .pipe(map((res) => ({ message: res.message || 'Story deleted' })));
  }

  toggleLike(id: string): Observable<Story> {
    return this.http.patch<ApiResponse<Story>>(`${this.apiUrl}/${id}/like`, {}).pipe(map((res) => res.data));
  }

  toggleBookmark(id: string): Observable<Story[]> {
    return this.http
      .patch<ApiResponse<Story[]>>(`${this.apiUrl}/${id}/bookmark`, {})
      .pipe(map((res) => res.data));
  }

  getChapterMarks(storyId: string, chapter: number): Observable<ChapterMarks> {
    return this.http
      .get<ApiResponse<ChapterMarks>>(`${this.apiUrl}/${storyId}/chapters/${chapter}/marks`)
      .pipe(map((res) => res.data));
  }

  toggleChapterMark(storyId: string, chapter: number, type: 'like' | 'bookmark'): Observable<ChapterMarks> {
    return this.http
      .patch<ApiResponse<ChapterMarks>>(`${this.apiUrl}/${storyId}/chapters/${chapter}/marks`, { type })
      .pipe(map((res) => res.data));
  }

  getComments(storyId: string): Observable<CommentModel[]> {
    return this.http.get<CommentModel[]>(`${environment.apiUrl}/comments/${storyId}`);
  }

  addComment(story: string, content: string, parentComment?: string): Observable<CommentModel> {
    return this.http.post<CommentModel>(`${environment.apiUrl}/comments`, { story, content, parentComment });
  }

  toggleCommentLike(commentId: string): Observable<CommentModel> {
    return this.http.patch<CommentModel>(`${environment.apiUrl}/comments/${commentId}/like`, {});
  }

  rateStory(id: string, rating: number): Observable<Story> {
    return this.http.post<ApiResponse<Story>>(`${this.apiUrl}/${id}/rate`, { rating }).pipe(map((res) => res.data));
  }

  updateProgress(storyId: string, chapter: number): Observable<any> {
    return this.http.post<ApiResponse<any>>(`${this.apiUrl}/progress`, { storyId, chapter }).pipe(map((res) => res.data));
  }

  getRecommendations(): Observable<Story[]> {
    return this.http.get<ApiResponse<Story[]>>(`${this.apiUrl}/recommendations`).pipe(map((res) => res.data));
  }

  getChapterContent(chapterId: string): Observable<ChapterContentResponse> {
    return this.http.get<ChapterContentResponse>(`${this.chapterApiUrl}/${chapterId}/content`);
  }

  unlockChapter(chapterId: string): Observable<UnlockChapterResult> {
    return this.http
      .post<ApiResponse<UnlockChapterResult>>(`${this.chapterApiUrl}/unlock/${chapterId}`, {})
      .pipe(map((res) => res.data));
  }

  uploadAudio(file: File): Observable<string> {
    const payload = new FormData();
    payload.append('audio', file);
    return this.http
      .post<ApiResponse<{ url: string }>>(`${this.apiUrl}/upload-audio`, payload)
      .pipe(map((res) => res.data.url));
  }
}
