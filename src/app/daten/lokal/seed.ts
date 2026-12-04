import type {
  Ausbildung,
  BadgeDefinition,
  BadgeVergabe,
  Benutzer,
  Bestaetigungsanfrage,
  BestaetigungsStufe,
  DatenbestandJson,
  Kompetenz,
  KompetenzAbhaengigkeit,
  Lehrberuf,
  Leistungsziel,
  MeilensteinEreignis,
  Stufe,
  Stufenereignis,
  Stufenmodell,
  Vorlage,
  VorlageImport,
  Zuordnung,
} from '@skilltree/vertraege';
import { ABSCHLUSS_STUFE, stufenmodellFuer } from '@skilltree/vertraege';
import {
  aktiveBestaetigungen,
  berechneBadgeVergaben,
  erstelleBadgeDefinitionen,
  indexierePlan,
  punktwert,
  type PlanIndex,
} from '@skilltree/regeln';
import { TEXTVERWEISE } from './verweise';

const TAG = 86_400_000;

/**
 * Bump when the deterministic demo data changes in a way that existing browsers must pick up.
 * `DatenbestandSpeicherAdapter` compares it with the value stored in the `meta` store and reseeds
 * when they differ (D-023). Version 1 introduced the PiBS learner and the binary stage model;
 * version 2 introduces the reduced badge set (D-025); version 3 aligns every learner account to the
 * same training year and the same progress share (D-032); version 4 introduces the realistic stage
 * mix and stage-appropriate comments (D-033); version 5 adds the Entwickler/in digitales Business
 * EFZ plan with the same training status as the other professions (D-036).
 */
export const SEED_VERSION = 5;

/**
 * D-032: every learner account uses the same training start, target progress and demo pattern so
 * test participants see the same status regardless of the account they log in with. Only the
 * profession's plan data differs.
 */
const LEHRBEGINN_JAHR_OFFSET = -1;
const ZIEL_FORTSCHRITT_PROZENT = 45;

/** Deterministic PRNG (mulberry32) so the demo data is stable per person. */
function zufall(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let wert = 2166136261;
  for (let i = 0; i < text.length; i++) {
    wert ^= text.charCodeAt(i);
    wert = Math.imul(wert, 16777619);
  }
  return wert >>> 0;
}

function id(...teile: string[]): string {
  return teile.join('-');
}

function iso(datum: Date): string {
  return datum.toISOString();
}

function inTagen(jetzt: Date, tage: number): Date {
  return new Date(jetzt.getTime() - tage * TAG);
}

function zufaelligerZeitpunkt(random: () => number, von: Date, bis: Date): Date {
  if (bis.getTime() <= von.getTime()) {
    return new Date(von.getTime() + 60_000);
  }
  let zeit = von.getTime() + Math.floor(random() * (bis.getTime() - von.getTime()));
  const datum = new Date(zeit);
  const wochentag = datum.getUTCDay();
  if (wochentag === 6) {
    zeit += 2 * TAG;
  } else if (wochentag === 0) {
    zeit += TAG;
  }
  const zeitpunkt = new Date(Math.min(zeit, bis.getTime()));
  zeitpunkt.setUTCHours(6 + Math.floor(random() * 9), Math.floor(random() * 60), 0, 0);
  return zeitpunkt;
}

/**
 * D-033: comments fit the confirmed level, so a «geübt» confirmation never says «selbständig».
 * The evaluation task T6 asks for the feedback of a confirmation; contradictory copy would make
 * the answer ambiguous.
 */
const KOMMENTARE: Readonly<Record<BestaetigungsStufe, readonly string[]>> = {
  1: [
    'Im Team erklärt und gemeinsam geprüft.',
    'Mit zwei Fachpersonen besprochen und dokumentiert.',
  ],
  2: [
    'Nach Anleitung geübt und die Ergebnisse festgehalten.',
    'Im Testlabor erfolgreich angewendet.',
    'Sorgfältig und nachvollziehbar ausgeführt.',
  ],
  3: [
    'Selbständig im Projekt «Ferienplaner» umgesetzt.',
    'Nach der ersten Rückmeldung überarbeitet.',
    'Mit zwei Fachpersonen besprochen und dokumentiert.',
  ],
};

/** Optional comment for a confirmation; 30 % of the seeded events carry one (SPEC 9). */
function kommentarFuer(stufe: BestaetigungsStufe, random: () => number): string | undefined {
  if (random() >= 0.3) {
    return undefined;
  }
  const auswahl = KOMMENTARE[stufe];
  return auswahl[Math.floor(random() * auswahl.length)];
}

interface Lernpfad {
  login: string;
  benutzerId: string;
  ausbildung: Ausbildung;
  index: PlanIndex;
  vorlageId: string;
  templateCode: string;
  stufenmodell: Stufenmodell;
  ziel: number;
  von: Date;
  bis: Date;
  zuordnungen: Zuordnung[];
  akteurFallback: string;
}

interface SeedErgebnis {
  daten: DatenbestandJson;
  indexes: Map<string, PlanIndex>;
}

/** The trainer whose assignment covers `zeitpunkt`, else the learner's fallback trainer. */
function akteurFuer(pfad: Lernpfad, zeitpunkt: Date): string {
  const treffer = pfad.zuordnungen.find(
    (zuordnung) =>
      zuordnung.gueltigVon <= iso(zeitpunkt) &&
      (!zuordnung.gueltigBis || zuordnung.gueltigBis >= iso(zeitpunkt)),
  );
  return treffer?.praxisbildnerId ?? pfad.akteurFallback;
}

interface AnfrageVorlage {
  /** Open request for the top level («selbständig» / «abgeschlossen»). */
  offenOben: string;
  /** Second open request: «geübt» for three-stage plans, another top-level claim for PiBS. */
  offenMitte: string;
  /** Rejected request for the top level. */
  abgelehnt: string;
}

/**
 * D-032: every learner gets the same request pattern (two open, one rejected). Only the text is
 * profession-specific so the request refers to the learner's own plan.
 */
const ANFRAGE_VORLAGEN: Readonly<Record<string, AnfrageVorlage>> = {
  'INF-APP': {
    offenOben:
      'Im Projekt «Ferienplaner» habe ich die Anforderungen mit zwei Fachpersonen aufgenommen und als User Stories dokumentiert.',
    offenMitte:
      'Beim Aufbau unseres Testlabors habe ich die Netzwerkverbindungen selbständig geprüft und die Ergebnisse festgehalten.',
    abgelehnt: 'Ich habe die Datenbankmigration allein durchgeführt und alles getestet.',
  },
  'INF-PLA': {
    offenOben:
      'Für die Ablösung unseres Ticketsystems habe ich die Anforderungen der Fachbereiche aufgenommen und priorisiert.',
    offenMitte:
      'Ich habe den Arbeitsplatz nach Anleitung eingerichtet und die Verbindung getestet.',
    abgelehnt: 'Den Server habe ich ohne Absprache neu aufgesetzt und die alten Daten gelöscht.',
  },
  MED: {
    offenOben:
      'Für die Social-Media-Kampagne habe ich die Bildsprache festgelegt und die Entwürfe präsentiert.',
    offenMitte:
      'Beim Fotoshooting habe ich das Set gemäss Konzept eingerichtet und die Rohdaten gesichtet.',
    abgelehnt:
      'Die Website habe ich komplett neu gestaltet, ohne das Konzept mit der Kundin abzustimmen.',
  },
  EDB: {
    offenOben:
      'Für die Einführung unseres digitalen Bestellprozesses habe ich die Ausgangslage mit den Anspruchsgruppen geklärt und die Erfolgskriterien festgehalten.',
    offenMitte:
      'Beim Modellieren des Buchungsprozesses habe ich die Schritte selbständig aufgenommen und im Team validiert.',
    abgelehnt:
      'Die Datenauswertung habe ich ohne Absprache mit dem Team durchgeführt und direkt präsentiert.',
  },
  'INF-PIBS': {
    offenOben:
      'Für die Transferarbeit habe ich die Anforderungen selbstständig erhoben und als User Stories dokumentiert.',
    offenMitte:
      'Im Praxisunternehmen habe ich die Datenbankabfragen für die Auswertung selbst entwickelt und getestet.',
    abgelehnt:
      'Die Transferarbeit habe ich ohne Literaturrecherche geschrieben und direkt eingereicht.',
  },
};

export function erstelleSeedDaten(importe: readonly VorlageImport[], jetzt: Date): SeedErgebnis {
  const jetztIso = iso(jetzt);
  const sj = jetzt.getUTCMonth() >= 7 ? jetzt.getUTCFullYear() : jetzt.getUTCFullYear() - 1;

  const lehrberufe: Lehrberuf[] = [];
  const vorlagen: Vorlage[] = [];
  const bereiche: DatenbestandJson['bereiche'] = [];
  const kompetenzen: Kompetenz[] = [];
  const leistungsziele: Leistungsziel[] = [];
  const abhaengigkeiten: KompetenzAbhaengigkeit[] = [];
  const badgeDefinitionen: BadgeDefinition[] = [];
  const indexes = new Map<string, PlanIndex>();

  for (const importiert of importe) {
    const code = importiert.lehrberuf.code;
    const stufenmodell = stufenmodellFuer(
      importiert.stufenmodell,
      importiert.lehrberuf.stufenmodell,
    );
    const lehrberufId = id('lb', code);
    lehrberufe.push({
      id: lehrberufId,
      code,
      name: importiert.lehrberuf.name,
      fachrichtung: importiert.lehrberuf.fachrichtung,
      lehrdauerJahre: importiert.lehrberuf.lehrdauerJahre,
      stufenmodell,
      aktiv: true,
    });

    const vorlageId = id('vorlage', code, 'v1');
    vorlagen.push({
      id: vorlageId,
      lehrberufId,
      bildungsplanJahr: importiert.bildungsplanJahr,
      version: importiert.version ?? 1,
      quelle: importiert.quelle,
      importiertAm: jetztIso,
      pruefsumme: code.toLowerCase(),
      stufenmodell,
      aktiv: true,
    });

    const struktur = {
      bereiche: [] as DatenbestandJson['bereiche'],
      kompetenzen: [] as Kompetenz[],
      leistungsziele: [] as Leistungsziel[],
      abhaengigkeiten: [] as KompetenzAbhaengigkeit[],
    };

    importiert.bereiche.forEach((bereichImport, bereichsIndex) => {
      const bereichId = id('bereich', code, bereichImport.code);
      const bereich = {
        id: bereichId,
        vorlageId,
        code: bereichImport.code.toUpperCase(),
        titel: bereichImport.titel,
        reihenfolge: bereichsIndex,
      };
      bereiche.push(bereich);
      struktur.bereiche.push(bereich);

      bereichImport.kompetenzen.forEach((kompetenzImport, kompetenzIndex) => {
        const kompetenzId = id('kompetenz', code, kompetenzImport.code);
        const kompetenz: Kompetenz = {
          id: kompetenzId,
          bereichId,
          code: kompetenzImport.code,
          titel: kompetenzImport.titel,
          beschreibung: kompetenzImport.beschreibung,
          moduleBasislehrjahr: kompetenzImport.module.basislehrjahr,
          moduleBerufsfachschule: kompetenzImport.module.berufsfachschule,
          moduleUek: kompetenzImport.module.uek,
          reihenfolge: kompetenzIndex,
        };
        kompetenzen.push(kompetenz);
        struktur.kompetenzen.push(kompetenz);

        kompetenzImport.leistungsziele.forEach((zielImport, zielIndex) => {
          const leistungsziel: Leistungsziel = {
            id: id('lz', code, zielImport.code),
            kompetenzId,
            code: zielImport.code,
            text: zielImport.text,
            taxonomie: zielImport.taxonomie,
            lernorte: zielImport.lernorte ?? null,
            reihenfolge: zielIndex,
            archiviert: false,
          };
          leistungsziele.push(leistungsziel);
          struktur.leistungsziele.push(leistungsziel);
        });
      });
    });

    // Follow edges (R-T1).
    for (const bereich of struktur.bereiche) {
      const eigene = struktur.kompetenzen
        .filter((kompetenz) => kompetenz.bereichId === bereich.id)
        .sort((a, b) => a.reihenfolge - b.reihenfolge);
      for (let i = 1; i < eigene.length; i++) {
        const abhaengigkeit: KompetenzAbhaengigkeit = {
          id: id('abh', code, eigene[i - 1].code, eigene[i].code),
          vorlageId,
          vonKompetenzId: eigene[i - 1].id,
          nachKompetenzId: eigene[i].id,
          quelle: 'REIHENFOLGE',
        };
        abhaengigkeiten.push(abhaengigkeit);
        struktur.abhaengigkeiten.push(abhaengigkeit);
      }
    }

    // Cross edges documented in R-T2.
    for (const [von, nach] of TEXTVERWEISE[code] ?? []) {
      const vonKompetenz = struktur.kompetenzen.find((kompetenz) => kompetenz.code === von);
      const nachKompetenz = struktur.kompetenzen.find((kompetenz) => kompetenz.code === nach);
      if (!vonKompetenz || !nachKompetenz) {
        throw new Error(`${code}: Querverweis ${von} → ${nach} nicht auflösbar.`);
      }
      const abhaengigkeit: KompetenzAbhaengigkeit = {
        id: id('abh', code, von, nach),
        vorlageId,
        vonKompetenzId: vonKompetenz.id,
        nachKompetenzId: nachKompetenz.id,
        quelle: 'TEXTVERWEIS',
      };
      abhaengigkeiten.push(abhaengigkeit);
      struktur.abhaengigkeiten.push(abhaengigkeit);
    }

    const index = indexierePlan(struktur);
    indexes.set(code, index);
    badgeDefinitionen.push(...erstelleBadgeDefinitionen(struktur, vorlageId, stufenmodell));
  }

  // ANNAHME: The validation build shows exactly one learner per profession (APP, PLA, MED, EdB)
  // plus one PiBS student (D-022, D-036), all at the same status (D-032). The practice-trainer
  // accounts stay in the seed as a hidden login, and the admin account stays internal (data
  // management tests only); neither is offered on the login page (D-021).
  const benutzer: Benutzer[] = [
    {
      id: 'u-nora',
      login: 'nora',
      name: 'Nora Frei (Applikationsentwicklerin)',
      rolle: 'LERNENDE',
    },
    {
      id: 'u-luca',
      login: 'luca',
      name: 'Luca Meier (Plattformentwickler)',
      rolle: 'LERNENDE',
    },
    {
      id: 'u-sara',
      login: 'sara',
      name: 'Sara Huber (Mediamatikerin)',
      rolle: 'LERNENDE',
    },
    {
      id: 'u-mia',
      login: 'mia',
      name: 'Mia Keller (PiBS-Studentin)',
      rolle: 'LERNENDE',
    },
    {
      id: 'u-lea',
      login: 'lea',
      name: 'Lea Steiner (Entwicklerin digitales Business)',
      rolle: 'LERNENDE',
    },
    { id: 'u-daniel', login: 'daniel', name: 'Daniel Roth', rolle: 'PRAXISBILDNER' },
    { id: 'u-petra', login: 'petra', name: 'Petra Lang', rolle: 'PRAXISBILDNER' },
    { id: 'u-admin', login: 'admin', name: 'Admin', rolle: 'ADMIN' },
  ];

  // D-032: all learners share the same training start (second training year) so the accounts are
  // comparable; the plan differences come from the profession, not from the training stage.
  const lehrbeginn = `${sj + LEHRBEGINN_JAHR_OFFSET}-08-01`;
  const ausbildungNora: Ausbildung = {
    id: 'az-nora',
    lernendeId: 'u-nora',
    lehrberufId: id('lb', 'INF-APP'),
    vorlageId: id('vorlage', 'INF-APP', 'v1'),
    lehrbeginn,
    aktiv: true,
  };
  const ausbildungLuca: Ausbildung = {
    id: 'az-luca',
    lernendeId: 'u-luca',
    lehrberufId: id('lb', 'INF-PLA'),
    vorlageId: id('vorlage', 'INF-PLA', 'v1'),
    lehrbeginn,
    aktiv: true,
  };
  const ausbildungSara: Ausbildung = {
    id: 'az-sara',
    lernendeId: 'u-sara',
    lehrberufId: id('lb', 'MED'),
    vorlageId: id('vorlage', 'MED', 'v1'),
    lehrbeginn,
    aktiv: true,
  };
  const ausbildungMia: Ausbildung = {
    id: 'az-mia',
    lernendeId: 'u-mia',
    lehrberufId: id('lb', 'INF-PIBS'),
    vorlageId: id('vorlage', 'INF-PIBS', 'v1'),
    lehrbeginn,
    aktiv: true,
  };
  const ausbildungLea: Ausbildung = {
    id: 'az-lea',
    lernendeId: 'u-lea',
    lehrberufId: id('lb', 'EDB'),
    vorlageId: id('vorlage', 'EDB', 'v1'),
    lehrbeginn,
    aktiv: true,
  };
  const ausbildungen = [
    ausbildungNora,
    ausbildungLuca,
    ausbildungSara,
    ausbildungMia,
    ausbildungLea,
  ];

  // D-032/D-036: the trainer split stays (Daniel: Nora, Luca, Mia, Lea; Petra: Sara) so the coach
  // view keeps two accounts. Nora's first-year assignment to Petra stays expired on purpose: TF5
  // checks that a lapsed assignment blocks confirmations.
  const zuordnungen: Zuordnung[] = [
    {
      id: 'z-nora-petra',
      ausbildungId: 'az-nora',
      praxisbildnerId: 'u-petra',
      gueltigVon: lehrbeginn,
      gueltigBis: `${sj}-07-31T23:59:59.999Z`,
    },
    {
      id: 'z-nora-daniel',
      ausbildungId: 'az-nora',
      praxisbildnerId: 'u-daniel',
      gueltigVon: `${sj}-08-01`,
      gueltigBis: null,
    },
    {
      id: 'z-luca-daniel',
      ausbildungId: 'az-luca',
      praxisbildnerId: 'u-daniel',
      gueltigVon: lehrbeginn,
      gueltigBis: null,
    },
    {
      id: 'z-sara-petra',
      ausbildungId: 'az-sara',
      praxisbildnerId: 'u-petra',
      gueltigVon: lehrbeginn,
      gueltigBis: null,
    },
    {
      id: 'z-mia-daniel',
      ausbildungId: 'az-mia',
      praxisbildnerId: 'u-daniel',
      gueltigVon: lehrbeginn,
      gueltigBis: null,
    },
    {
      id: 'z-lea-daniel',
      ausbildungId: 'az-lea',
      praxisbildnerId: 'u-daniel',
      gueltigVon: lehrbeginn,
      gueltigBis: null,
    },
  ];

  const pfade: Lernpfad[] = [
    {
      login: 'nora',
      benutzerId: 'u-nora',
      ausbildung: ausbildungNora,
      index: indexes.get('INF-APP')!,
      vorlageId: ausbildungNora.vorlageId,
      templateCode: 'INF-APP',
      stufenmodell: 'DREI_STUFEN',
      ziel: ZIEL_FORTSCHRITT_PROZENT,
      von: new Date(`${lehrbeginn}T00:00:00.000Z`),
      bis: inTagen(jetzt, 4),
      zuordnungen: zuordnungen.filter((zuordnung) => zuordnung.ausbildungId === 'az-nora'),
      akteurFallback: 'u-daniel',
    },
    {
      login: 'luca',
      benutzerId: 'u-luca',
      ausbildung: ausbildungLuca,
      index: indexes.get('INF-PLA')!,
      vorlageId: ausbildungLuca.vorlageId,
      templateCode: 'INF-PLA',
      stufenmodell: 'DREI_STUFEN',
      ziel: ZIEL_FORTSCHRITT_PROZENT,
      von: new Date(`${lehrbeginn}T00:00:00.000Z`),
      bis: inTagen(jetzt, 4),
      zuordnungen: zuordnungen.filter((zuordnung) => zuordnung.ausbildungId === 'az-luca'),
      akteurFallback: 'u-daniel',
    },
    {
      login: 'sara',
      benutzerId: 'u-sara',
      ausbildung: ausbildungSara,
      index: indexes.get('MED')!,
      vorlageId: ausbildungSara.vorlageId,
      templateCode: 'MED',
      stufenmodell: 'DREI_STUFEN',
      ziel: ZIEL_FORTSCHRITT_PROZENT,
      von: new Date(`${lehrbeginn}T00:00:00.000Z`),
      bis: inTagen(jetzt, 4),
      zuordnungen: zuordnungen.filter((zuordnung) => zuordnung.ausbildungId === 'az-sara'),
      akteurFallback: 'u-petra',
    },
    {
      login: 'mia',
      benutzerId: 'u-mia',
      ausbildung: ausbildungMia,
      index: indexes.get('INF-PIBS')!,
      vorlageId: ausbildungMia.vorlageId,
      templateCode: 'INF-PIBS',
      // D-022: the PiBS plan only knows open/completed, so `ziel` is the completed share.
      stufenmodell: 'BINAER',
      ziel: ZIEL_FORTSCHRITT_PROZENT,
      von: new Date(`${lehrbeginn}T00:00:00.000Z`),
      bis: inTagen(jetzt, 4),
      zuordnungen: zuordnungen.filter((zuordnung) => zuordnung.ausbildungId === 'az-mia'),
      akteurFallback: 'u-daniel',
    },
    {
      login: 'lea',
      benutzerId: 'u-lea',
      ausbildung: ausbildungLea,
      index: indexes.get('EDB')!,
      vorlageId: ausbildungLea.vorlageId,
      templateCode: 'EDB',
      stufenmodell: 'DREI_STUFEN',
      ziel: ZIEL_FORTSCHRITT_PROZENT,
      von: new Date(`${lehrbeginn}T00:00:00.000Z`),
      bis: inTagen(jetzt, 4),
      zuordnungen: zuordnungen.filter((zuordnung) => zuordnung.ausbildungId === 'az-lea'),
      akteurFallback: 'u-daniel',
    },
  ];

  const stufenProAusbildung = new Map<string, Map<string, Stufe>>();
  const stufenereignisse: Stufenereignis[] = [];
  /** D-032: start of the second training year; everything before it is imported as a start state. */
  const importAm = `${sj}-08-01T00:00:00.000Z`;

  for (const pfad of pfade) {
    const random = zufall(hash(pfad.login));
    const ziele: { id: string; score: number }[] = [];

    for (const bereich of pfad.index.bereiche) {
      const astFokus = random();
      const anzahlKompetenzen = bereich.kompetenzen.length;
      bereich.kompetenzen.forEach((kompetenz, kompetenzIndex) => {
        const kompetenzFokus = random();
        const astPosition = anzahlKompetenzen > 1 ? kompetenzIndex / (anzahlKompetenzen - 1) : 0;
        const anzahlZiele = kompetenz.leistungszielIds.length;
        kompetenz.leistungszielIds.forEach((zielId, zielIndex) => {
          const zielPosition = anzahlZiele > 1 ? zielIndex / (anzahlZiele - 1) : 0;
          const score =
            0.85 * (0.6 * kompetenzFokus + 0.4 * astFokus) +
            0.35 * random() -
            0.15 * zielPosition -
            0.5 * astPosition;
          ziele.push({ id: zielId, score });
        });
      });
    }

    const stufen =
      pfad.stufenmodell === 'BINAER'
        ? verteileStufenBinaer(ziele, pfad.ziel)
        : verteileStufen(
            ziele,
            Math.round((pfad.ziel / 100) * 6 * pfad.index.aktiveLeistungszielIds.length),
          );
    stufenProAusbildung.set(pfad.ausbildung.id, stufen);

    let laufendeNummer = 0;
    const zeitpunktFuer = (von: Date): Date => {
      const zeitpunkt = zufaelligerZeitpunkt(random, von, pfad.bis);
      return zeitpunkt;
    };
    const akteur = (zeitpunkt: Date): string => akteurFuer(pfad, zeitpunkt);
    const ereignisse: Stufenereignis[] = [];

    for (const [zielId, stufe] of stufen) {
      if (stufe === 0) {
        continue;
      }
      if (pfad.stufenmodell === 'BINAER') {
        // D-022: one confirmation per objective, no partial levels.
        const zeitpunkt = zeitpunktFuer(new Date(pfad.von.getTime() + 25 * TAG));
        const kommentar = kommentarFuer(ABSCHLUSS_STUFE, random);
        ereignisse.push({
          id: id('seed', pfad.login, String(laufendeNummer++)),
          ausbildungId: pfad.ausbildung.id,
          leistungszielId: zielId,
          stufe: ABSCHLUSS_STUFE,
          aktion: 'BESTAETIGT',
          akteurId: akteur(zeitpunkt),
          zeitpunkt: iso(zeitpunkt),
          ...(kommentar ? { kommentar } : {}),
        });
        continue;
      }
      const kandidaten: { stufe: 1 | 2 | 3 }[] = [];
      if (stufe === 3) {
        if (random() < 0.45) {
          kandidaten.push({ stufe: 2 });
        }
        if (random() < 0.45) {
          kandidaten.push({ stufe: 1 });
        }
        kandidaten.push({ stufe: 3 });
      } else if (stufe === 2) {
        if (random() < 0.45) {
          kandidaten.push({ stufe: 1 });
        }
        kandidaten.push({ stufe: 2 });
      } else {
        kandidaten.push({ stufe: 1 });
      }

      let von = new Date(pfad.von.getTime() + 25 * TAG);
      for (const kandidat of kandidaten) {
        const zeitpunkt = zeitpunktFuer(von);
        von = new Date(zeitpunkt.getTime() + 60_000);
        const kommentar = kommentarFuer(kandidat.stufe, random);
        ereignisse.push({
          id: id('seed', pfad.login, String(laufendeNummer++)),
          ausbildungId: pfad.ausbildung.id,
          leistungszielId: zielId,
          stufe: kandidat.stufe,
          aktion: 'BESTAETIGT',
          akteurId: akteur(zeitpunkt),
          zeitpunkt: iso(zeitpunkt),
          ...(kommentar ? { kommentar } : {}),
        });
      }
    }

    // D-032: every learner got the same platform takeover at the start of the second training
    // year. Earlier confirmations become one UEBERNOMMEN event per objective with the highest
    // active level, so the current status does not change and all accounts show the same pattern.
    const vorImport = ereignisse.filter((ereignis) => ereignis.zeitpunkt < importAm);
    const nachImport = ereignisse.filter((ereignis) => ereignis.zeitpunkt >= importAm);
    const hoechsteProZiel = new Map<string, BestaetigungsStufe>();
    for (const ereignis of aktiveBestaetigungen(vorImport)) {
      if (ereignis.stufe > (hoechsteProZiel.get(ereignis.leistungszielId) ?? 0)) {
        hoechsteProZiel.set(ereignis.leistungszielId, ereignis.stufe);
      }
    }
    const importEreignisse: Stufenereignis[] = [...hoechsteProZiel].map(([zielId, stufe]) => ({
      id: id('seed', pfad.login, 'start', zielId),
      ausbildungId: pfad.ausbildung.id,
      leistungszielId: zielId,
      stufe,
      aktion: 'UEBERNOMMEN',
      akteurId: 'u-admin',
      zeitpunkt: importAm,
      kommentar: 'Startstand aus dem Bildungsplan übernommen.',
    }));

    stufenereignisse.push(...nachImport, ...importEreignisse);

    // D-032: one reversed confirmation per learner. The candidate is not yet at its top level, so
    // the extra confirmation and its reversal leave the current status unchanged while the history
    // shows the reversal (SPEC 9 point 7).
    const ruecknahmeKandidat =
      [...stufen.entries()].find(
        ([, stufe]) => stufe === (pfad.stufenmodell === 'BINAER' ? 0 : 2),
      )?.[0] ??
      (pfad.stufenmodell === 'DREI_STUFEN'
        ? [...stufen.entries()].find(([, stufe]) => stufe === 1)?.[0]
        : undefined);
    if (ruecknahmeKandidat) {
      const aktuelleStufe = stufen.get(ruecknahmeKandidat) ?? 0;
      const stufe =
        pfad.stufenmodell === 'BINAER'
          ? ABSCHLUSS_STUFE
          : (Math.min(ABSCHLUSS_STUFE, aktuelleStufe + 1) as BestaetigungsStufe);
      const jetztMs = jetzt.getTime();
      const bestaetigtAm = new Date(
        Math.min(Math.max(jetztMs - 30 * TAG, Date.parse(importAm)), jetztMs - 2 * 60_000),
      );
      const zurueckAm = new Date(Math.min(bestaetigtAm.getTime() + TAG, jetztMs - 60_000));
      const bestaetigungId = id('seed', pfad.login, 'ruecknahme');
      stufenereignisse.push({
        id: bestaetigungId,
        ausbildungId: pfad.ausbildung.id,
        leistungszielId: ruecknahmeKandidat,
        stufe,
        aktion: 'BESTAETIGT',
        akteurId: akteur(bestaetigtAm),
        zeitpunkt: iso(bestaetigtAm),
        kommentar:
          stufe === 2
            ? 'Nach Anleitung geübt und im Projekt dokumentiert.'
            : 'Im Projekt selbständig umgesetzt.',
      });
      stufenereignisse.push({
        id: `${bestaetigungId}-r`,
        ausbildungId: pfad.ausbildung.id,
        leistungszielId: ruecknahmeKandidat,
        stufe,
        aktion: 'ZURUECKGENOMMEN',
        akteurId: akteur(zurueckAm),
        zeitpunkt: iso(zurueckAm),
        begruendung: 'Versehentlich beim falschen Leistungsziel bestätigt.',
        refEreignisId: bestaetigungId,
      });
    }
  }

  // D-032: every learner has reached the Basislehrjahr milestone at the end of the first year
  // (27.06.SJ) through their trainer at that time. Nobody has IPA or LAP yet.
  const bbcAm = `${sj}-06-27T10:00:00.000Z`;
  const meilensteinereignisse: MeilensteinEreignis[] = [];
  for (const pfad of pfade) {
    meilensteinereignisse.push({
      id: id('seed', 'ms', pfad.login, 'bbc'),
      ausbildungId: pfad.ausbildung.id,
      meilenstein: 'BBC',
      aktion: 'ERREICHT',
      akteurId: akteurFuer(pfad, new Date(bbcAm)),
      zeitpunkt: bbcAm,
      kommentar: 'Basislehrjahr erfolgreich abgeschlossen.',
    });
  }

  // Requests.
  const anfragen: Bestaetigungsanfrage[] = [];
  const belegt = new Set<string>();
  const naechstesZiel = (pfad: Lernpfad, zielstufe: 2 | 3, status: string): string | null => {
    const stufen = stufenProAusbildung.get(pfad.ausbildung.id)!;
    const frei = pfad.index.aktiveLeistungszielIds.filter(
      (zielId) => !belegt.has(`${pfad.ausbildung.id}:${zielId}`),
    );
    const zielId =
      frei.find((eintrag) => (stufen.get(eintrag) ?? 0) === zielstufe - 1) ??
      frei.find((eintrag) => (stufen.get(eintrag) ?? 0) < zielstufe) ??
      null;
    if (!zielId) {
      console.warn(`Seed: kein offenes Leistungsziel für Anfrage (${status})`);
      return null;
    }
    belegt.add(`${pfad.ausbildung.id}:${zielId}`);
    return zielId;
  };

  const anfrage = (
    nummer: string,
    pfad: Lernpfad,
    zielId: string | null,
    zielstufe: 2 | 3,
    text: string,
    tage: number,
  ): void => {
    if (!zielId) {
      return;
    }
    anfragen.push({
      id: `anfrage-${nummer}`,
      ausbildungId: pfad.ausbildung.id,
      leistungszielId: zielId,
      zielstufe,
      text,
      status: 'OFFEN',
      erstelltAm: iso(inTagen(jetzt, tage)),
    });
  };

  // D-032: identical request pattern for every learner (two open, one rejected with a reason);
  // only the text and the plan-specific target levels differ (PiBS only knows stage 3).
  for (const pfad of pfade) {
    const vorlage = ANFRAGE_VORLAGEN[pfad.templateCode];
    if (!vorlage) {
      throw new Error(`Seed: Anfrage-Vorlagen für ${pfad.templateCode} fehlen.`);
    }
    const binaer = pfad.stufenmodell === 'BINAER';
    const mittlereStufe: 2 | 3 = binaer ? 3 : 2;
    anfrage(`${pfad.login}-1`, pfad, naechstesZiel(pfad, 3, 'offen'), 3, vorlage.offenOben, 9);
    anfrage(
      `${pfad.login}-2`,
      pfad,
      naechstesZiel(pfad, mittlereStufe, 'offen'),
      mittlereStufe,
      vorlage.offenMitte,
      3,
    );
    const abgelehnt = naechstesZiel(pfad, 3, 'abgelehnt');
    if (abgelehnt) {
      anfragen.push({
        id: `anfrage-${pfad.login}-3`,
        ausbildungId: pfad.ausbildung.id,
        leistungszielId: abgelehnt,
        zielstufe: 3,
        text: vorlage.abgelehnt,
        status: 'ABGELEHNT',
        erstelltAm: iso(inTagen(jetzt, 14)),
        beantwortetAm: iso(inTagen(jetzt, 12)),
        beantwortetVon: akteurFuer(pfad, jetzt),
        antwort: 'Bitte genauer beschreiben, was du gemacht hast.',
      });
    }
  }

  // Badge allocations derive from the events (R-B5).
  const badgeVergaben: BadgeVergabe[] = [];
  for (const pfad of pfade) {
    const definitionen = badgeDefinitionen.filter(
      (definition) => definition.vorlageId === pfad.vorlageId,
    );
    const ereignisse = stufenereignisse.filter(
      (ereignis) => ereignis.ausbildungId === pfad.ausbildung.id,
    );
    const meilensteine = meilensteinereignisse.filter(
      (ereignis) => ereignis.ausbildungId === pfad.ausbildung.id,
    );
    badgeVergaben.push(
      ...berechneBadgeVergaben(
        definitionen,
        pfad.index,
        ereignisse,
        pfad.ausbildung.id,
        pfad.stufenmodell,
        meilensteine,
      ),
    );
  }

  const daten: DatenbestandJson = {
    version: 1,
    exportiertAm: jetztIso,
    lehrberufe,
    vorlagen,
    bereiche,
    kompetenzen,
    leistungsziele,
    abhaengigkeiten,
    benutzer,
    einstellungen: [],
    ausbildungen,
    zuordnungen,
    stufenereignisse,
    meilensteinereignisse,
    anfragen,
    badgeDefinitionen,
    badgeVergaben,
  };

  return { daten, indexes };
}

/**
 * Distributes levels by rank so the point sum stays within ±3 of the target (SPEC 9) and the plan
 * shows a realistic mix. D-033: the previous greedy assignment produced almost only top level and
 * no level; the evaluation task T3 needs explained and practised objectives as well.
 *
 * 39 % of the objectives reach the top level, 10 % are practised, 6 % explained and 45 % stay
 * open. The counts are then adjusted until the point sum is close to the target; higher ranks are
 * earlier in the tree, which keeps the tree growing from bottom to top.
 */
export function verteileStufen(
  ziele: readonly { id: string; score: number }[],
  zielPunkte: number,
): Map<string, Stufe> {
  const sortiert = [...ziele].sort((a, b) => b.score - a.score);
  const anzahl = sortiert.length;
  const stufen = new Map<string, Stufe>();
  if (anzahl === 0) {
    return stufen;
  }

  let hoechste = Math.round(anzahl * 0.39);
  let mittlere = Math.round(anzahl * 0.1);
  let tiefste = Math.round(anzahl * 0.06);

  // A plan with at least three objectives must be able to show all three levels (T3).
  if (anzahl >= 3) {
    hoechste = Math.max(1, hoechste);
    mittlere = Math.max(1, mittlere);
    tiefste = Math.max(1, tiefste);
  }
  while (hoechste + mittlere + tiefste > anzahl) {
    if (hoechste > 1) {
      hoechste--;
    } else if (mittlere > 1) {
      mittlere--;
    } else if (tiefste > 1) {
      tiefste--;
    } else {
      break;
    }
  }

  const punkte = (): number =>
    hoechste * punktwert(3) + mittlere * punktwert(2) + tiefste * punktwert(1);
  let differenz = punkte() - zielPunkte;
  while (differenz > 3) {
    if (hoechste > 0) {
      hoechste--;
      mittlere++;
      differenz -= punktwert(3) - punktwert(2);
    } else if (mittlere > 0) {
      mittlere--;
      tiefste++;
      differenz -= punktwert(2) - punktwert(1);
    } else if (tiefste > 0) {
      tiefste--;
      differenz -= punktwert(1);
    } else {
      break;
    }
  }
  while (differenz < -3) {
    if (tiefste > 0) {
      tiefste--;
      mittlere++;
      differenz += punktwert(2) - punktwert(1);
    } else if (mittlere > 0) {
      mittlere--;
      hoechste++;
      differenz += punktwert(3) - punktwert(2);
    } else if (hoechste + mittlere + tiefste < anzahl) {
      tiefste++;
      differenz += punktwert(1);
    } else {
      break;
    }
  }

  sortiert.forEach((ziel, index) => {
    const stufe: Stufe =
      index < hoechste
        ? 3
        : index < hoechste + mittlere
          ? 2
          : index < hoechste + mittlere + tiefste
            ? 1
            : 0;
    stufen.set(ziel.id, stufe);
  });

  return stufen;
}

/**
 * D-022: binary plans only know open/completed. The top-ranked objectives are
 * completed until the requested share is reached; there are no partial levels.
 */
export function verteileStufenBinaer(
  ziele: readonly { id: string; score: number }[],
  anteilProzent: number,
): Map<string, Stufe> {
  const sortiert = [...ziele].sort((a, b) => b.score - a.score);
  const anzahl = Math.max(
    0,
    Math.min(sortiert.length, Math.round((anteilProzent / 100) * sortiert.length)),
  );
  const stufen = new Map<string, Stufe>();
  sortiert.forEach((ziel, index) => {
    stufen.set(ziel.id, index < anzahl ? ABSCHLUSS_STUFE : 0);
  });
  return stufen;
}
