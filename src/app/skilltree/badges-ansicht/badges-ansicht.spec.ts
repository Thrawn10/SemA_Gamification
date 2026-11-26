import { TestBed } from '@angular/core/testing';
import type { BadgeAnsicht, BadgesAnsicht } from '@skilltree/vertraege';
import { BadgesAnsichtKomponente } from './badges-ansicht';
import { erstelleUmgebung, type TestUmgebung } from '../../../testing/dienst-umgebung';

function badge(
  id: string,
  status: BadgeAnsicht['status'],
  vergebenAm = '2026-01-01T08:00:00.000Z',
): BadgeAnsicht {
  return {
    definition: {
      id,
      vorlageId: 'vorlage-1',
      code: id,
      titel: `Badge ${id}`,
      kriterium: 'Kriterium',
      regeltyp: 'KOMPETENZ_ANZAHL',
      parameter: { stufe: 3, anzahl: 5 },
      reihenfolge: 0,
    },
    vergabe:
      status === 'OFFEN'
        ? null
        : {
            id: `vergabe-${id}`,
            ausbildungId: 'az-1',
            badgeId: id,
            vergebenAm,
            inaktivSeit: status === 'INAKTIV' ? '2026-02-01T08:00:00.000Z' : undefined,
            aktiv: status === 'ERHALTEN',
            ausStartstand: false,
          },
    status,
    fortschrittText: '1 von 3',
    aktuell: 1,
    gesamt: 3,
  };
}

describe('BadgesAnsichtKomponente', () => {
  let umgebung: TestUmgebung;

  beforeEach(async () => {
    umgebung = await erstelleUmgebung();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function erstelle(badges: BadgesAnsicht, rolle: 'LERNENDE' | 'PRAXISBILDNER') {
    const fixture = TestBed.createComponent(BadgesAnsichtKomponente);
    fixture.componentRef.setInput('badges', badges);
    fixture.componentRef.setInput('rolle', rolle);
    fixture.detectChanges();
    return fixture;
  }

  it('gruppiert erhaltene, inaktive und offene Badges (S-A07)', () => {
    const fixture = erstelle(
      {
        erhalten: [badge('b1', 'ERHALTEN')],
        inaktiv: [badge('b2', 'INAKTIV')],
        offen: [badge('b3', 'OFFEN')],
        ausgeblendet: false,
      },
      'PRAXISBILDNER',
    );

    const inhalt = fixture.nativeElement as HTMLElement;
    expect(inhalt.textContent).toContain('Erhalten (1)');
    expect(inhalt.textContent).toContain('Derzeit nicht erfüllt (1)');
    expect(inhalt.textContent).toContain('Noch offen (1)');
    expect(inhalt.textContent).toContain('1 von 3 Badges erhalten');
    expect(inhalt.querySelectorAll('st-badge-karte').length).toBe(3);
    expect(inhalt.querySelector('st-badge-podium')).toBeTruthy();
    // The visibility toggle belongs to the learner view only.
    expect(inhalt.querySelector('.badges__kopf button')).toBeNull();
  });

  it('stellt die drei neuesten Badges aufs Podium und den Rest ins Raster (D-031)', () => {
    const fixture = erstelle(
      {
        erhalten: [
          badge('b1', 'ERHALTEN', '2026-01-01T08:00:00.000Z'),
          badge('b2', 'ERHALTEN', '2026-02-01T08:00:00.000Z'),
          badge('b3', 'ERHALTEN', '2026-03-01T08:00:00.000Z'),
          badge('b4', 'ERHALTEN', '2025-12-01T08:00:00.000Z'),
          badge('b5', 'ERHALTEN', '2025-11-01T08:00:00.000Z'),
        ],
        inaktiv: [],
        offen: [],
        ausgeblendet: false,
      },
      'PRAXISBILDNER',
    );

    const inhalt = fixture.nativeElement as HTMLElement;
    const podium = inhalt.querySelector('st-badge-podium');
    expect(podium?.querySelectorAll('st-badge-karte').length).toBe(3);
    // Newest first, even if the input order is different.
    expect([...podium!.querySelectorAll('h4')].map((titel) => titel.textContent?.trim())).toEqual([
      'Badge b3',
      'Badge b2',
      'Badge b1',
    ]);

    expect(inhalt.textContent).toContain('Weitere erhaltene Badges (2)');
    const weitere = inhalt.querySelectorAll('.badge-raster st-badge-karte');
    expect(weitere.length).toBe(2);
    expect([...weitere].map((karte) => karte.querySelector('h4')?.textContent?.trim())).toEqual([
      'Badge b4',
      'Badge b5',
    ]);
  });

  it('legt nicht erreichte Badges in ein zugeklapptes Panel (S-A07, D-031)', () => {
    const fixture = erstelle(
      {
        erhalten: [badge('b1', 'ERHALTEN')],
        inaktiv: [badge('b2', 'INAKTIV')],
        offen: [badge('b3', 'OFFEN')],
        ausgeblendet: false,
      },
      'LERNENDE',
    );

    const inhalt = fixture.nativeElement as HTMLElement;
    const panel = inhalt.querySelector<HTMLDetailsElement>('.badges__nicht-erreicht');
    expect(panel).toBeTruthy();
    expect(panel?.open).toBe(false);
    expect(panel?.querySelector('summary')?.textContent).toContain('Noch nicht erreicht (2)');
    expect(panel?.querySelector('summary')?.textContent).toContain('was noch fehlt');

    const gruppen = panel?.querySelectorAll('.badges__gruppe') ?? [];
    expect(gruppen.length).toBe(2);
    expect(gruppen[0].textContent).toContain('Derzeit nicht erfüllt (1)');
    expect(gruppen[1].textContent).toContain('Noch offen (1)');
  });

  it('meldet, wenn alle Badges erreicht sind', () => {
    const fixture = erstelle(
      {
        erhalten: [badge('b1', 'ERHALTEN')],
        inaktiv: [],
        offen: [],
        ausgeblendet: false,
      },
      'PRAXISBILDNER',
    );

    const inhalt = fixture.nativeElement as HTMLElement;
    expect(inhalt.textContent).toContain('Alle Badges sind erreicht.');
    expect(inhalt.querySelector('.badges__nicht-erreicht')).toBeNull();
  });

  it('blendet Badges für Lernende aus und meldet es (S-A07)', async () => {
    await umgebung.sitzung.anmelden('nora');
    const ausgeblendet = { erhalten: [], inaktiv: [], offen: [badge('b1', 'OFFEN')] };
    const fixture = erstelle({ ...ausgeblendet, ausgeblendet: false }, 'LERNENDE');
    let geaendert = 0;
    fixture.componentInstance.geaendert.subscribe(() => (geaendert += 1));

    const knopf = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.badges__kopf button',
    );
    expect(knopf?.textContent).toContain('Badges ausblenden');
    knopf?.click();
    await fixture.whenStable();

    expect(geaendert).toBe(1);
    expect(umgebung.sitzung.einstellung()?.badgesAusgeblendet).toBe(true);

    // The parent reloads the view with the stored setting.
    fixture.componentRef.setInput('badges', { ...ausgeblendet, ausgeblendet: true });
    fixture.detectChanges();

    const inhalt = fixture.nativeElement as HTMLElement;
    expect(inhalt.textContent).toContain('Badges sind für deine Ansicht ausgeblendet.');
    expect(inhalt.querySelector('.badges__kopf button')?.textContent).toContain(
      'Badges einblenden',
    );
  });
});
