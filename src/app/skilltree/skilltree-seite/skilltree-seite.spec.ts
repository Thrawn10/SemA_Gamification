import { TestBed } from '@angular/core/testing';
import { SkilltreeSeite } from './skilltree-seite';
import {
  ausbildungVon,
  erstelleUmgebung,
  type TestUmgebung,
} from '../../../testing/dienst-umgebung';
import { element, warteBis } from '../../../testing/seiten-helfer';

describe('SkilltreeSeite', () => {
  let umgebung: TestUmgebung;

  beforeEach(async () => {
    umgebung = await erstelleUmgebung();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('zeichnet den Baum und öffnet die Seitenleiste per Klick', async () => {
    await umgebung.sitzung.anmelden('nora');
    const fixture = TestBed.createComponent(SkilltreeSeite);
    fixture.componentRef.setInput('id', ausbildungVon(umgebung, 'nora').id);
    fixture.detectChanges();

    await warteBis(fixture, () => {
      expect(element(fixture).querySelectorAll('.graph__knoten').length).toBeGreaterThan(0);
    });

    expect(element(fixture).querySelectorAll('.graph__meilenstein').length).toBe(3);

    const knoten = element(fixture).querySelector<HTMLButtonElement>('.graph__knoten');
    knoten?.click();
    fixture.detectChanges();

    expect(element(fixture).querySelector('aside.seitenleiste')).toBeTruthy();
    expect(element(fixture).querySelector('.seitenleiste__ziele')).toBeTruthy();
  });

  it('zeigt alle Bereiche mit Prozent und Ampel im Überblick (S-A02, D-034)', async () => {
    await umgebung.sitzung.anmelden('nora');
    const fixture = TestBed.createComponent(SkilltreeSeite);
    fixture.componentRef.setInput('id', ausbildungVon(umgebung, 'nora').id);
    fixture.detectChanges();

    await warteBis(fixture, () => {
      expect(element(fixture).querySelectorAll('.bereiche__eintrag').length).toBe(5);
    });

    const eintraege = [...element(fixture).querySelectorAll('.bereiche__eintrag')];
    expect(
      eintraege.map((eintrag) => eintrag.querySelector('.bereiche__code')?.textContent),
    ).toEqual(['A', 'B', 'C', 'G', 'H']);
    for (const eintrag of eintraege) {
      expect(eintrag.querySelector('.bereiche__wert')?.textContent).toMatch(/\d+ %/);
      expect(eintrag.querySelector('st-ampel')).toBeTruthy();
      expect(eintrag.textContent).toContain('rot');
    }
  });

  it('Reiter «Badges» zeigt erhaltene und offene Badges', async () => {
    await umgebung.sitzung.anmelden('nora');
    const fixture = TestBed.createComponent(SkilltreeSeite);
    fixture.componentRef.setInput('id', ausbildungVon(umgebung, 'nora').id);
    fixture.detectChanges();
    await warteBis(fixture, () => {
      expect(element(fixture).querySelectorAll('.reiter__knopf').length).toBe(2);
    });

    element(fixture).querySelectorAll<HTMLButtonElement>('.reiter__knopf')[1].click();
    fixture.detectChanges();

    expect(element(fixture).querySelector('st-badges-ansicht')).toBeTruthy();
    expect(element(fixture).querySelectorAll('.badge-karte').length).toBeGreaterThan(0);
  });

  it('lässt den Baum die Seite tragen: keine Belohnungsübersicht darunter (D-028)', async () => {
    await umgebung.sitzung.anmelden('nora');
    const fixture = TestBed.createComponent(SkilltreeSeite);
    fixture.componentRef.setInput('id', ausbildungVon(umgebung, 'nora').id);
    fixture.detectChanges();
    await warteBis(fixture, () => {
      expect(element(fixture).querySelectorAll('.graph__ast').length).toBeGreaterThan(0);
    });

    expect(element(fixture).querySelector('st-belohnungen-uebersicht')).toBeNull();
    expect(element(fixture).querySelector('.belohnungen')).toBeNull();

    element(fixture).querySelector<HTMLButtonElement>('.graph__ast')?.click();
    fixture.detectChanges();

    const dialog = element(fixture).querySelector('aside.seitenleiste');
    expect(dialog?.textContent).toContain('Belohnung für diesen Ast');
  });
});
