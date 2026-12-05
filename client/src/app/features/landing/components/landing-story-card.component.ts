import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Story } from '../../../core/models/types';

@Component({
  selector: 'app-landing-story-card',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './landing-story-card.component.html',
  styleUrl: './landing-story-card.component.scss'
})
export class LandingStoryCardComponent {
  @Input({ required: true }) story!: Story;
  @Input({ required: true }) cover!: string;
  @Input() tone: 'blue' | 'purple' | 'teal' | 'rose' = 'blue';
  @Input() emphasis: 'standard' | 'featured' | 'compact' = 'standard';
  @Input() destination = '/login';
  @Input() stretch = false;

  get chapterUnit(): string {
    return this.story.type === 'audio' ? 'episodes' : this.story.type === 'chat' ? 'threads' : 'chapters';
  }

  get chapterCount(): number {
    return this.story.chapters?.length || 0;
  }

  get rating(): string {
    const base = this.story.rating ?? 4.7;
    return base.toFixed(1);
  }

  get readsLabel(): string {
    const views = this.story.views || 0;
    if (views >= 1000) return `${(views / 1000).toFixed(1)}k reads`;
    return `${views} reads`;
  }

  get tagLine(): string {
    if (this.story.type === 'audio') return 'Cinematic audio drop';
    if (this.story.type === 'chat') return 'Told like a private thread';
    return 'Long-form immersive fiction';
  }
}
