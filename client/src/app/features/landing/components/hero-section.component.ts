import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Story } from '../../../core/models/types';

@Component({
  selector: 'app-hero-section',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './hero-section.component.html',
  styleUrl: './hero-section.component.scss'
})
export class HeroSectionComponent {
  @Input({ required: true }) heroStory: Story | null = null;
  @Input() heroCover: string | null = null;
  @Input() floatingCards: Array<{ label: string; title: string; meta: string; tone: 'blue' | 'purple' | 'teal' }> = [];
  @Input() collageCovers: string[] = [];
}
