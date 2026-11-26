import { TestBed } from '@angular/core/testing';
import type { BadgeAnsicht, BadgeDefinition } from '@skilltree/vertraege';
import { BadgePodium } from './badge-podium';

function definition(id: string, titel: string): BadgeDefinition {
  return {
    id,
    vorlageId: 'vorlage-1',
    code: id,
    titel,
    kriterium: 'Kriterium',
    regeltyp: 'KOMPETENZ_ANZAHL',
    parameter: { stufe: 3, anzahl: 5 },
    reihenfolge: 0,
  };
}

function badge(id: string, titel: string, vergebenAm: string): BadgeAnsicht {
  return {
    definition: definition(id, titel),
    vergabe: {
      id: `vergabe-${id}`,
      ausbildungId: 'az-1',
      badgeId: id,
      vergebenAm,
      aktiv: true,
      ausStartstand: false,
    },
    status: 'ERHALTEN',
    fortschrittText: '5 von 5',
    aktuell: 5,
    gesamt: 5,
  };
}

function erstelle(badges: readonly BadgeAnsicht[]) {
  const fixture = TestBed.createComponent(BadgePodium);
  fixture.componentRef.setInput('badges', badges);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('BadgePodium', () => {
  it('zeigt die neuesten drei Badges mit Platznummern (D-031)', () => {
    const inhalt = erstelle([
      badge('b1', 'Neuestes Badge', '2026-03-01T08:00:00.000Z'),
      badge('b2', 'Zweites Badge', '2026-02-01T08:00:00.000Z'),
      badge('b3', 'Drittes Badge', '2026-01-01T08:00:00.000Z'),
    ]);

    const plaetze = inhalt.querySelectorAll('.podium__platz');
    expect(plaetze.length).toBe(3);
    // DOM order is rank order; CSS moves the first card to the centre.
    expect([...plaetze].map((platz) => platz.querySelector('.podium__rang')?.textContent)).toEqual([
      'Platz 1',
      'Platz 2',
      'Platz 3',
    ]);
    expect([...plaetze].map((platz) => platz.querySelector('h4')?.textContent?.trim())).toEqual([
      'Neuestes Badge',
      'Zweites Badge',
      'Drittes Badge',
    ]);
    expect(inhalt.querySelectorAll('.badge-karte--podium').length).toBe(3);
    expect(inhalt.querySelector('ol')?.getAttribute('aria-label')).toBe(
      'Die neuesten erhaltenen Badges, neuestes zuerst',
    );
  });

  it('zeigt bei zwei Badges Platz 1 und Platz 2', () => {
    const inhalt = erstelle([
      badge('b1', 'Neuestes Badge', '2026-03-01T08:00:00.000Z'),
      badge('b2', 'Zweites Badge', '2026-02-01T08:00:00.000Z'),
    ]);

    const plaetze = inhalt.querySelectorAll('.podium__platz');
    expect(plaetze.length).toBe(2);
    expect([...plaetze].map((platz) => platz.querySelector('.podium__rang')?.textContent)).toEqual([
      'Platz 1',
      'Platz 2',
    ]);
  });

  it('formuliert die Beschriftung für ein einzelnes Badge im Singular', () => {
    const inhalt = erstelle([badge('b1', 'Einziges Badge', '2026-03-01T08:00:00.000Z')]);

    expect(inhalt.querySelectorAll('.podium__platz').length).toBe(1);
    expect(inhalt.querySelector('ol')?.getAttribute('aria-label')).toBe(
      'Das neueste erhaltene Badge',
    );
  });
});
