import { Component, input } from '@angular/core';
import type { BadgeAnsicht } from '@skilltree/vertraege';
import { BadgeKarte } from '../badge-karte/badge-karte';

/**
 * The three newest earned badges on a podium, newest in the centre (S-A07, D-031).
 * The parent passes them already sorted by award date, newest first.
 */
@Component({
  selector: 'st-badge-podium',
  imports: [BadgeKarte],
  templateUrl: './badge-podium.html',
  styleUrl: './badge-podium.scss',
})
export class BadgePodium {
  readonly badges = input.required<readonly BadgeAnsicht[]>();
}
