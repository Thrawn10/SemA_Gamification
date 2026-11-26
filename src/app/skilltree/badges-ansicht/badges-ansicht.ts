import { Component, computed, inject, input, output } from '@angular/core';
import type { BadgesAnsicht, Rolle } from '@skilltree/vertraege';
import { SitzungDienst } from '../../dienste/sitzung-dienst';
import { BadgeKarte } from '../../shared/ui/badge-karte/badge-karte';
import { BadgePodium } from '../../shared/ui/badge-podium/badge-podium';
import { AnforderungId } from '../../shared/ui/anforderung-id/anforderung-id';
import { FortschrittsAnzeige } from '../../shared/ui/fortschritts-anzeige/fortschritts-anzeige';

/** Badge tab: podium of the newest awards plus the not-yet-reached badges (S-A07, R-B7, D-031). */
@Component({
  selector: 'st-badges-ansicht',
  imports: [BadgeKarte, BadgePodium, AnforderungId, FortschrittsAnzeige],
  templateUrl: './badges-ansicht.html',
  styleUrl: './badges-ansicht.scss',
})
export class BadgesAnsichtKomponente {
  readonly badges = input.required<BadgesAnsicht>();
  readonly rolle = input.required<Rolle>();
  readonly geaendert = output<void>();

  private readonly sitzung = inject(SitzungDienst);

  protected readonly gesamt = computed(() => {
    const badges = this.badges();
    return badges.erhalten.length + badges.inaktiv.length + badges.offen.length;
  });
  protected readonly erhalten = computed(() => this.badges().erhalten.length);
  private readonly erhaltenSortiert = computed(() =>
    [...this.badges().erhalten].sort((a, b) =>
      (b.vergabe?.vergebenAm ?? '').localeCompare(a.vergabe?.vergebenAm ?? ''),
    ),
  );
  /** The three newest awards, newest first; the podium puts the newest in the centre. */
  protected readonly podium = computed(() => this.erhaltenSortiert().slice(0, 3));
  protected readonly weitereErhalten = computed(() => this.erhaltenSortiert().slice(3));
  protected readonly nichtErreicht = computed(
    () => this.badges().inaktiv.length + this.badges().offen.length,
  );
  protected readonly anteil = computed(() => {
    const gesamt = this.gesamt();
    return gesamt <= 0 ? 0 : Math.round((this.erhalten() * 100) / gesamt);
  });

  protected async umschalten(ausblenden: boolean): Promise<void> {
    await this.sitzung.badgesAusblenden(ausblenden);
    this.geaendert.emit();
  }
}
