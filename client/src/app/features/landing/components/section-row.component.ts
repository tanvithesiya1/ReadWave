import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Story } from '../../../core/models/types';
import { LandingStoryCardComponent } from './landing-story-card.component';

export interface SectionRowItem {
  story: Story;
  cover: string;
  hasRealCover: boolean;
}

@Component({
  selector: 'app-section-row',
  standalone: true,
  imports: [CommonModule, RouterLink, LandingStoryCardComponent],
  templateUrl: './section-row.component.html',
  styleUrl: './section-row.component.scss'
})
export class SectionRowComponent {
  @Input({ required: true }) title = '';
  @Input() subtitle = '';
  @Input() eyebrow = '';
  @Input() viewAllLink = '/login';
  @Input() viewAllLabel = 'View All';
  @Input() items: SectionRowItem[] = [];
  @Input() tone: 'blue' | 'purple' | 'teal' | 'rose' = 'blue';
  @Input() emphasis: 'standard' | 'featured' | 'compact' = 'standard';

  get sectionCover(): string | null {
    return this.items.find((item) => item.hasRealCover)?.cover || null;
  }
}
