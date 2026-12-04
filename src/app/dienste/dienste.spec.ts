import { TestBed } from '@angular/core/testing';
import type { DatenbestandJson } from '@skilltree/vertraege';
import { ABSCHLUSS_STUFE } from '@skilltree/vertraege';
import { indexierePlan, meilensteinBereitschaft, meilensteinStati } from '@skilltree/regeln';
import { erstelleUmgebung, type TestUmgebung } from '../../testing/dienst-umgebung';

function benutzerMit(umgebung: TestUmgebung, login: string) {
  const person = umgebung.seed.benutzer.find((eintrag) => eintrag.login === login);
  if (!person) {
    throw new Error(`Testbenutzer ${login} fehlt im Seed.`);
  }
  return person;
}

function ausbildungVon(umgebung: TestUmgebung, login: string) {
  const person = benutzerMit(umgebung, login);
  const ausbildung = umgebung.seed.ausbildungen.find((eintrag) => eintrag.lernendeId === person.id);
  if (!ausbildung) {
    throw new Error(`Ausbildung von ${login} fehlt im Seed.`);
  }
  return ausbildung;
}

function offeneAnfrageVon(umgebung: TestUmgebung, login: string) {
  const ausbildung = ausbildungVon(umgebung, login);
  const anfrage = umgebung.seed.anfragen.find(
    (eintrag) => eintrag.ausbildungId === ausbildung.id && eintrag.status === 'OFFEN',
  );
  if (!anfrage) {
    throw new Error(`Offene Anfrage von ${login} fehlt im Seed.`);
  }
  return anfrage;
}

function ohneExportZeit(daten: DatenbestandJson): Omit<DatenbestandJson, 'exportiertAm'> {
  const { exportiertAm: _zeitpunkt, ...rest } = daten;
  return rest;
}

describe('Anwendungsdienste und Rechte', () => {
  let umgebung: TestUmgebung;

  beforeEach(async () => {
    umgebung = await erstelleUmgebung();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('TF4: Lernende lesen keine fremde Ausbildung', async () => {
    await umgebung.sitzung.anmelden('nora');
    const fremd = ausbildungVon(umgebung, 'luca');

    await expect(umgebung.skilltree.laden(fremd.id)).rejects.toMatchObject({
      code: 'KEINE_BERECHTIGUNG',
    });
  });

  it('TF4: Praxisbildnerin ohne gültige Zuordnung liest die Ausbildung nicht', async () => {
    await umgebung.sitzung.anmelden('petra');
    const nora = ausbildungVon(umgebung, 'nora');

    await expect(umgebung.skilltree.laden(nora.id)).rejects.toMatchObject({
      code: 'KEINE_BERECHTIGUNG',
    });
  });

  it('TF5: abgelaufene Zuordnung verhindert Bestätigungen', async () => {
    await umgebung.sitzung.anmelden('petra');
    const nora = ausbildungVon(umgebung, 'nora');
    const leistungszielId = umgebung.seed.leistungsziele[0]?.id;
    expect(leistungszielId).toBeDefined();

    await expect(
      umgebung.bestaetigung.bestaetigen(nora.id, {
        leistungszielId: leistungszielId ?? '',
        stufe: 1,
      }),
    ).rejects.toMatchObject({ code: 'KEINE_BERECHTIGUNG' });
  });

  it('TF13: pro Leistungsziel ist nur eine Anfrage offen', async () => {
    await umgebung.sitzung.anmelden('nora');
    const nora = ausbildungVon(umgebung, 'nora');
    const offen = offeneAnfrageVon(umgebung, 'nora');

    await expect(
      umgebung.anfrage.stellen(nora.id, {
        leistungszielId: offen.leistungszielId,
        zielstufe: 3,
        text: 'Ich habe das im Betrieb mehrfach selbständig gemacht.',
      }),
    ).rejects.toMatchObject({ code: 'ANFRAGE_BEREITS_OFFEN' });
  });

  it('TF14: zu kurze Begründung wird abgelehnt', async () => {
    await umgebung.sitzung.anmelden('daniel');
    const offen = offeneAnfrageVon(umgebung, 'nora');

    await expect(
      umgebung.anfrage.ablehnen({ anfrageId: offen.id, antwort: 'nein' }),
    ).rejects.toMatchObject({ code: 'BEGRUENDUNG_ZU_KURZ' });
  });

  it('TF15: Lernende dürfen keine Stufe bestätigen', async () => {
    await umgebung.sitzung.anmelden('nora');
    const nora = ausbildungVon(umgebung, 'nora');

    await expect(
      umgebung.bestaetigung.bestaetigen(nora.id, {
        leistungszielId: umgebung.seed.leistungsziele[0]?.id ?? '',
        stufe: 1,
      }),
    ).rejects.toMatchObject({ code: 'KEINE_BERECHTIGUNG' });
  });

  it('TF8: Bestätigung der Zielstufe erledigt die offene Anfrage', async () => {
    await umgebung.sitzung.anmelden('daniel');
    const nora = ausbildungVon(umgebung, 'nora');
    const offen = offeneAnfrageVon(umgebung, 'nora');
    const vorher = await umgebung.skilltree.laden(nora.id);

    const ergebnis = await umgebung.bestaetigung.bestaetigen(nora.id, {
      leistungszielId: offen.leistungszielId,
      stufe: offen.zielstufe,
      kommentar: 'Im Betrieb beobachtet.',
    });

    expect(ergebnis.geaenderteAnfragen).toContain(offen.id);
    const nachher = await umgebung.skilltree.laden(nora.id);
    expect(nachher.fortschritt).toBeGreaterThanOrEqual(vorher.fortschritt);
    const ziel = nachher.bereiche
      .flatMap((bereich) => bereich.kompetenzen)
      .flatMap((kompetenz) => kompetenz.leistungsziele)
      .find((eintrag) => eintrag.leistungsziel.id === offen.leistungszielId);
    expect(ziel?.stufe).toBe(offen.zielstufe);
    expect(ziel?.offeneAnfrage).toBeNull();
  });

  it('S-L05: Ablehnung mit gültiger Begründung wird gespeichert', async () => {
    await umgebung.sitzung.anmelden('daniel');
    const offen = offeneAnfrageVon(umgebung, 'nora');

    const aktualisiert = await umgebung.anfrage.ablehnen({
      anfrageId: offen.id,
      antwort: 'Noch nicht im Betrieb beobachtet.',
    });

    expect(aktualisiert.status).toBe('ABGELEHNT');
    expect(aktualisiert.antwort).toBe('Noch nicht im Betrieb beobachtet.');
  });

  it('S-L06: Meilenstein bestätigen und mit kurzer Begründung scheitern', async () => {
    await umgebung.sitzung.anmelden('daniel');
    const nora = ausbildungVon(umgebung, 'nora');

    const ergebnis = await umgebung.meilenstein.bestaetigen(nora.id, {
      meilenstein: 'LAP',
      kommentar: 'Qualifikationsverfahren bestanden.',
    });
    expect(ergebnis.erreicht).toBe(true);
    expect(ergebnis.ereignis).not.toBeNull();
    expect(ergebnis.neueBadges.map((badge) => badge.code)).toContain('M-LAP');

    await expect(
      umgebung.meilenstein.zuruecknehmen(nora.id, {
        ereignisId: ergebnis.ereignis?.id ?? '',
        begruendung: 'zu kurz',
      }),
    ).rejects.toMatchObject({ code: 'BEGRUENDUNG_ZU_KURZ' });

    const zurueck = await umgebung.meilenstein.zuruecknehmen(nora.id, {
      ereignisId: ergebnis.ereignis?.id ?? '',
      begruendung: 'Prüfung wurde aberkannt.',
    });
    expect(zurueck.erreicht).toBe(false);
    expect(zurueck.inaktiveBadges.map((badge) => badge.code)).toContain('M-LAP');

    const ansicht = await umgebung.skilltree.laden(nora.id);
    const lap = [...ansicht.badges.erhalten, ...ansicht.badges.inaktiv].find(
      (badge) => badge.definition.code === 'M-LAP',
    );
    expect(lap?.status).toBe('INAKTIV');
  });

  it('S-L01: Übersicht zeigt nur aktuell zugeordnete Lernende', async () => {
    await umgebung.sitzung.anmelden('petra');

    const zeilen = await umgebung.uebersicht.lernende();

    expect(zeilen.map((zeile) => zeile.lernende.login)).toEqual(['sara']);
    expect(zeilen[0]?.lehrjahr).toBe(2);
    expect(zeilen[0]?.fortschritt).toBeGreaterThan(0);
  });

  it('S-A07: Badges ausblenden wirkt nur auf die eigene Ansicht', async () => {
    await umgebung.sitzung.anmelden('nora');
    const nora = ausbildungVon(umgebung, 'nora');

    await umgebung.sitzung.badgesAusblenden(true);
    const eigene = await umgebung.skilltree.laden(nora.id);
    expect(eigene.badges.ausgeblendet).toBe(true);

    await umgebung.sitzung.anmelden('daniel');
    const fremde = await umgebung.skilltree.laden(nora.id);
    expect(fremde.badges.ausgeblendet).toBe(false);
  });

  it('S-Q01: Meine Daten sind rollenabhängig', async () => {
    await umgebung.sitzung.anmelden('nora');
    const lernende = umgebung.uebersicht.meineDaten();
    expect(lernende.map((zeile) => zeile.datenart)).toContain('Badges');

    await umgebung.sitzung.anmelden('admin');
    const admin = umgebung.uebersicht.meineDaten();
    expect(admin).not.toEqual(lernende);
  });

  it('TF20: Export, Zurücksetzen und Import ergeben denselben Stand', async () => {
    await umgebung.sitzung.anmelden('admin');
    const exportiert = await umgebung.datenverwaltung.exportieren();

    await umgebung.datenverwaltung.zuruecksetzen();
    await umgebung.datenverwaltung.importieren(exportiert);
    const erneut = await umgebung.datenverwaltung.exportieren();

    expect(ohneExportZeit(erneut)).toEqual(ohneExportZeit(exportiert));
  });

  it('TF20: Import ersetzt den Bestand vollständig', async () => {
    await umgebung.sitzung.anmelden('admin');
    const exportiert = await umgebung.datenverwaltung.exportieren();
    const leer: DatenbestandJson = {
      ...exportiert,
      benutzer: [],
      ausbildungen: [],
      stufenereignisse: [],
    };

    await umgebung.datenverwaltung.importieren(leer);

    expect(await umgebung.speicher.alle('benutzer')).toHaveLength(0);
    expect(await umgebung.speicher.alle('stufenereignisse')).toHaveLength(0);
  });

  it('T-W6: nur die Administration verwaltet den Datenbestand', async () => {
    await umgebung.sitzung.anmelden('nora');

    await expect(umgebung.datenverwaltung.exportieren()).rejects.toMatchObject({
      code: 'KEINE_BERECHTIGUNG',
    });
  });

  it('D-013: die Demo-Steuerung setzt den Seed-Stand in jeder Rolle zurück', async () => {
    await umgebung.sitzung.anmelden('admin');
    const exportiert = await umgebung.datenverwaltung.exportieren();
    const seedAnzahl = (await umgebung.speicher.alle('stufenereignisse')).length;

    // A coach appends an event …
    await umgebung.sitzung.anmelden('daniel');
    const nora = ausbildungVon(umgebung, 'nora');
    const offen = offeneAnfrageVon(umgebung, 'nora');
    await umgebung.bestaetigung.bestaetigen(nora.id, {
      leistungszielId: offen.leistungszielId,
      stufe: offen.zielstufe,
    });
    expect((await umgebung.speicher.alle('stufenereignisse')).length).toBe(seedAnzahl + 1);

    // … and the demo reset removes it even for a learner.
    await umgebung.sitzung.anmelden('nora');
    await umgebung.datenverwaltung.zuruecksetzen();

    expect((await umgebung.speicher.alle('stufenereignisse')).length).toBe(seedAnzahl);
    // The reset is demo-only; importing a data set stays admin-only.
    await expect(umgebung.datenverwaltung.importieren(exportiert)).rejects.toMatchObject({
      code: 'KEINE_BERECHTIGUNG',
    });
  });
});

describe('Seed und Bildungsplan-Daten', () => {
  let umgebung: TestUmgebung;

  beforeEach(async () => {
    umgebung = await erstelleUmgebung();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('D-021/D-022/D-036: der Seed enthält eine Lernende pro Beruf plus die PiBS-Studentin', () => {
    const lernende = umgebung.seed.benutzer.filter((person) => person.rolle === 'LERNENDE');
    expect(lernende).toHaveLength(5);

    const lehrberufe = lernende.map((person) => {
      const ausbildung = umgebung.seed.ausbildungen.find(
        (eintrag) => eintrag.lernendeId === person.id,
      );
      expect(ausbildung).toBeDefined();
      expect(
        umgebung.seed.stufenereignisse.some((ereignis) => ereignis.ausbildungId === ausbildung?.id),
      ).toBe(true);
      return ausbildung?.lehrberufId;
    });

    expect(new Set(lehrberufe)).toEqual(
      new Set(['lb-INF-APP', 'lb-INF-PLA', 'lb-MED', 'lb-INF-PIBS', 'lb-EDB']),
    );
  });

  it('D-032: alle Lernenden stehen im gleichen Lehrjahr und haben denselben Status', async () => {
    const lernende = umgebung.seed.benutzer.filter((person) => person.rolle === 'LERNENDE');
    expect(lernende).toHaveLength(5);

    const ersterBeginn = ausbildungVon(umgebung, 'nora').lehrbeginn;
    const fortschritte: number[] = [];

    for (const person of lernende) {
      const ausbildung = ausbildungVon(umgebung, person.login);
      expect(ausbildung.lehrbeginn).toBe(ersterBeginn);

      await umgebung.sitzung.anmelden(person.login);
      const ansicht = await umgebung.skilltree.laden(ausbildung.id);
      fortschritte.push(ansicht.fortschritt);

      // Same demo pattern in every account: BBC reached, no IPA/LAP.
      const meilensteine = umgebung.seed.meilensteinereignisse.filter(
        (ereignis) => ereignis.ausbildungId === ausbildung.id,
      );
      expect(meilensteine.map((ereignis) => ereignis.meilenstein)).toEqual(['BBC']);

      // Two open requests plus one rejected request with a reason.
      const anfragen = umgebung.seed.anfragen.filter(
        (anfrage) => anfrage.ausbildungId === ausbildung.id,
      );
      expect(anfragen.filter((anfrage) => anfrage.status === 'OFFEN')).toHaveLength(2);
      expect(anfragen.filter((anfrage) => anfrage.status === 'ABGELEHNT')).toHaveLength(1);
    }

    // Every account shows the same progress percentage; the plan data stays profession-specific.
    expect(new Set(fortschritte).size).toBe(1);
    expect(fortschritte[0]).toBe(45);
  });

  it('D-032: jedes Konto zeigt den Startstand-Import und eine Rücknahme im Verlauf', () => {
    for (const person of umgebung.seed.benutzer.filter((eintrag) => eintrag.rolle === 'LERNENDE')) {
      const ausbildung = ausbildungVon(umgebung, person.login);
      const ereignisse = umgebung.seed.stufenereignisse.filter(
        (ereignis) => ereignis.ausbildungId === ausbildung.id,
      );
      expect(ereignisse.some((ereignis) => ereignis.aktion === 'UEBERNOMMEN')).toBe(true);
      const ruecknahme = ereignisse.find((ereignis) => ereignis.aktion === 'ZURUECKGENOMMEN');
      expect(ruecknahme).toBeDefined();
      expect(ruecknahme?.begruendung).toBe('Versehentlich beim falschen Leistungsziel bestätigt.');
    }
  });

  it('D-033: jedes Drei-Stufen-Konto zeigt erklärte und geübte Leistungsziele', async () => {
    for (const login of ['nora', 'luca', 'sara', 'lea']) {
      await umgebung.sitzung.anmelden(login);
      const ansicht = await umgebung.skilltree.laden(ausbildungVon(umgebung, login).id);
      const stufen = ansicht.bereiche.flatMap((bereich) =>
        bereich.kompetenzen.flatMap((kompetenz) =>
          kompetenz.leistungsziele.map((ziel) => ziel.stufe),
        ),
      );

      // T3/A-03: the three-stage model must be visible in every apprenticeship account.
      expect(stufen.filter((stufe) => stufe === 0).length).toBeGreaterThan(0);
      expect(stufen.filter((stufe) => stufe === 1).length).toBeGreaterThanOrEqual(3);
      expect(stufen.filter((stufe) => stufe === 2).length).toBeGreaterThanOrEqual(3);
      expect(stufen.filter((stufe) => stufe === 3).length).toBeGreaterThan(0);
      expect(ansicht.fortschritt).toBe(45);
    }
  });

  it('D-033: Rückmeldungen passen zur bestätigten Stufe', () => {
    const widerspruch = umgebung.seed.stufenereignisse.filter(
      (ereignis) =>
        ereignis.aktion === 'BESTAETIGT' &&
        ereignis.stufe === 2 &&
        ereignis.kommentar?.toLowerCase().includes('selbständig'),
    );
    expect(widerspruch).toEqual([]);
  });

  it('D-022: die PiBS-Ausbildung kennt nur abgeschlossene Leistungsziele', async () => {
    const mia = ausbildungVon(umgebung, 'mia');
    const plan = umgebung.seed.vorlagen.find((vorlage) => vorlage.id === mia.vorlageId);
    expect(plan?.stufenmodell).toBe('BINAER');

    const ereignisse = umgebung.seed.stufenereignisse.filter(
      (ereignis) => ereignis.ausbildungId === mia.id,
    );
    expect(ereignisse.length).toBeGreaterThan(0);
    expect(ereignisse.every((ereignis) => ereignis.stufe === ABSCHLUSS_STUFE)).toBe(true);
    expect(ereignisse.some((ereignis) => ereignis.aktion === 'BESTAETIGT')).toBe(true);

    await umgebung.sitzung.anmelden('mia');
    const ansicht = await umgebung.skilltree.laden(mia.id);
    expect(ansicht.stufenmodell).toBe('BINAER');
    expect(ansicht.fortschritt).toBeGreaterThan(0);
    expect(ansicht.fortschritt).toBeLessThan(100);
    const stufen = ansicht.bereiche.flatMap((bereich) =>
      bereich.kompetenzen.flatMap((kompetenz) =>
        kompetenz.leistungsziele.map((ziel) => ziel.stufe),
      ),
    );
    expect(stufen.every((stufe) => stufe === 0 || stufe === ABSCHLUSS_STUFE)).toBe(true);
  });

  it('R-M1: MED zählt 126 Leistungsziele mit Lernort Basislehrjahr', () => {
    const med = umgebung.seed.vorlagen.find((vorlage) => vorlage.lehrberufId === 'lb-MED');
    expect(med).toBeDefined();
    const bereiche = umgebung.seed.bereiche.filter((bereich) => bereich.vorlageId === med?.id);
    const bereichIds = new Set(bereiche.map((bereich) => bereich.id));
    const kompetenzen = umgebung.seed.kompetenzen.filter((kompetenz) =>
      bereichIds.has(kompetenz.bereichId),
    );
    const kompetenzIds = new Set(kompetenzen.map((kompetenz) => kompetenz.id));
    const leistungsziele = umgebung.seed.leistungsziele.filter((ziel) =>
      kompetenzIds.has(ziel.kompetenzId),
    );
    const abhaengigkeiten = umgebung.seed.abhaengigkeiten.filter(
      (abhaengigkeit) => abhaengigkeit.vorlageId === med?.id,
    );
    const index = indexierePlan({ bereiche, kompetenzen, leistungsziele, abhaengigkeiten });

    // 122 objectives name a Basislehrjahr module explicitly, 4 have no learning-location
    // record and inherit it from their competence; 32 explicitly are not taught there.
    expect(meilensteinBereitschaft('BBC', index, new Map(), meilensteinStati([]), 0)).toBe(
      '0 von 126 Leistungszielen mit Lernort Basislehrjahr mindestens erklärt.',
    );
  });

  it('D-036: EdB zählt 5 Bereiche, 28 Kompetenzen und 136 Leistungsziele', () => {
    const edb = umgebung.seed.vorlagen.find((vorlage) => vorlage.lehrberufId === 'lb-EDB');
    expect(edb).toBeDefined();
    expect(edb?.stufenmodell).toBe('DREI_STUFEN');

    const bereiche = umgebung.seed.bereiche.filter((bereich) => bereich.vorlageId === edb?.id);
    const bereichIds = new Set(bereiche.map((bereich) => bereich.id));
    const kompetenzen = umgebung.seed.kompetenzen.filter((kompetenz) =>
      bereichIds.has(kompetenz.bereichId),
    );
    const kompetenzIds = new Set(kompetenzen.map((kompetenz) => kompetenz.id));
    const leistungsziele = umgebung.seed.leistungsziele.filter((ziel) =>
      kompetenzIds.has(ziel.kompetenzId),
    );

    expect(bereiche).toHaveLength(5);
    expect(kompetenzen).toHaveLength(28);
    expect(leistungsziele).toHaveLength(136);
    expect(kompetenzen.every((kompetenz) => kompetenz.moduleBasislehrjahr.length > 0)).toBe(true);
  });

  it('TF21: die Dienst-Testsuite läuft gegen den In-Memory-Adapter', async () => {
    // Der IndexedDB-Adapter braucht eine echte IndexedDB-Umgebung; jsdom stellt
    // keine bereit. Der zweite Lauf ist als offene Frage dokumentiert.
    expect(umgebung.speicher).toBeDefined();
    await umgebung.sitzung.anmelden('nora');
    const nora = ausbildungVon(umgebung, 'nora');
    const ansicht = await umgebung.skilltree.laden(nora.id);
    expect(ansicht.bereiche.length).toBeGreaterThan(0);
  });
});
