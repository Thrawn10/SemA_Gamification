# Tester-Skript — Skilltree-Prototyp

Stand: 04.12.2026 · Seed-Version 5 (D-032, D-033, D-036) · Bereichsübersicht (D-034) ·
Badge-Panel (D-035)

Dieses Skript führt Testpersonen durch die Aufgaben T1–T7. **Teil A** wird vorgelesen oder
ausgehändigt. **Teil B** ist der Antwortschlüssel und darf den Testpersonen nicht gezeigt werden.

## Vorbereitung

1. `npm start` und <http://localhost:4200> öffnen.
2. Standardkonto: **Nora Frei (Applikationsentwicklerin)**. Alle fünf Lernenden-Konten haben denselben
   Gesamtstand von 45 % (D-032); nur die Bereichswerte und die Planinhalte unterscheiden sich.
3. Die violette Leiste ist die Prototyp-Steuerung und nicht Teil der App. Zwischen zwei Personen
   «Demo-Daten zurücksetzen» drücken, damit alle denselben Startstand sehen.
4. Der Baum lässt sich ziehen bzw. mit den Pfeiltasten scrollen. Ein Klick auf einen Knoten öffnet
   die Seitenleiste; ein Klick auf ein Leistungsziel klappt Details und Verlauf auf.
5. Die Aufgaben T3 und T6 verwenden bewusst gemischte Stufen (D-033). Die genannten Codes stammen
   aus dem aktuellen Seed und müssen bei einer Seed-Änderung neu geprüft werden.

## Teil A — Aufgaben für die Testperson

**T1 — Leistungsziel finden (A-01, Q-01).** Finde im Baum das Leistungsziel **b1.1**. Lies den
Text des Leistungsziels vor.

**T2 — Gesamtstand und stärkster Bereich (A-04).** Nenne den Gesamtfortschritt und den Bereich mit
dem höchsten Fortschritt.

**T3 — Stufen nennen (A-03).** Nenne für die drei Leistungsziele **a1.1**, **a1.4** und **b3.2** die
erreichte Stufe: erklärt, geübt oder selbständig?

**T4 — Als Nächstes (A-05).** Nenne zwei Ziele, die du als Nächstes angehen würdest, und begründe
kurz, warum.

**T5 — Badges (A-06).** Erkläre, wofür du ein Badge erhalten hast, und nenne ein Badge, das dir noch
fehlt.

**T6 — Bestätigung und Rückmeldung (A-08).** Nenne für das Leistungsziel **b1.1**, wer es bestätigt
hat, wann und mit welcher Rückmeldung.

**T7 — Lernort (A-10).** Nenne den vorgesehenen Lernort des Leistungsziels **a1.1**.

## Teil B — Antwortschlüssel (nur Testleitung)

### Standardkonto Nora (INF-APP)

| Aufgabe | Erwartete Antwort                                                                                                                                                                                                             | Weg in der App                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **T1**  | „Sie setzen einen Computer mit einem Betriebssystem auf.“                                                                                                                                                                     | Knoten **b1** öffnen → Leistungsziel **b1.1** in der Seitenleiste.                                                 |
| **T2**  | **45 %**; stärkster Bereich **B «Unterstützen und Beraten im ICT-Umfeld» mit 55 %**. Weitere: G 54 %, C 52 %, H 49 %, A 23 %.                                                                                                 | Gesamtstand in der Kopfzeile; die Zeile **«Bereiche»** über dem Baum zeigt alle Werte gleichzeitig.                |
| **T3**  | **a1.1 = selbständig**, **a1.4 = geübt**, **b3.2 = erklärt**.                                                                                                                                                                 | Die Stufe steht als E/G/S und als Text in der Zeile des Leistungsziels.                                            |
| **T4**  | Z. B. **a2** (17 %) und **b1** (58 %); beide tragen den gestrichelten Rahmen und das ▶-Zeichen «Als Nächstes». Begründung: erster nicht grüner Knoten im jeweiligen Bereich.                                                  | Die Markierung ist im Baum und in der Legende erklärt.                                                             |
| **T5**  | Z. B. **«5 Kompetenzen geübt»** (erhalten am 05.10.2026): mindestens fünf Kompetenzen haben alle Leistungsziele geübt. Es fehlt z. B. **«10 Kompetenzen erklärt»** (9 von 10) oder **«5 Kompetenzen selbständig»** (4 von 5). | Reiter «Badges»; erhaltene Badges oben, fehlende unter **«Noch nicht erreicht (15) – was noch fehlt»** aufklappen. |
| **T6**  | **Daniel Roth**, **29.09.2026**, Rückmeldung: **Selbständig im Projekt «Ferienplaner» umgesetzt.**                                                                                                                            | **b1.1** aufklappen → Abschnitt «Verlauf».                                                                         |
| **T7**  | **Berufsfachschule** (Module 431 und 306).                                                                                                                                                                                    | **a1.1** aufklappen → «Lernorte».                                                                                  |

### Andere Konten (falls die Studie ein anderes Konto verwendet)

Das EdB-Konto **Lea Steiner** folgt demselben D-032-Status (45 %, BBC, zwei offene und eine
abgelehnte Anfrage). Für T2–T7 gelten die Antworten des jeweiligen Plans; der Schlüssel unten nennt
weiterhin die drei ursprünglichen Vergleichskonten.

| Aufgabe | Sara (MED)                                                                                                   | Luca (PLA)                                                                                                         | Mia (PiBS, binär)                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **T2**  | 45 %; **E 62 %** (C 57 %, B 56 %, D 39 %, A 26 %)                                                            | 45 %; **B 81 %** (F 70 %, D 48 %, E 34 %, C 29 %, A 22 %)                                                          | 45 %; **E 100 %** (H 78 %, B 47 %, F 40 %, G 38 %, C/D 25 %, A 17 %)                                                          |
| **T3**  | **a1.1 = geübt**, **a1.2 = selbständig**, **a1.3 = erklärt** (alle in Kompetenz a1)                          | **a1.3 = geübt**, **a1.4 = selbständig**, **c1.5 = erklärt**                                                       | Nicht anwendbar: nur **offen** oder **abgeschlossen**.                                                                        |
| **T5**  | 3 erhalten, 16 offen                                                                                         | 6 erhalten, 13 offen                                                                                               | 3 erhalten, 12 offen                                                                                                          |
| **T6**  | **a1.4**: geübt bestätigt von **Petra Lang** am **26.10.2026**, «Sorgfältig und nachvollziehbar ausgeführt.» | **a3.3**: selbständig bestätigt von **Daniel Roth** am **08.10.2026**, «Nach der ersten Rückmeldung überarbeitet.» | **a1.1**: abgeschlossen bestätigt von **Daniel Roth** am **19.10.2026**, «Mit zwei Fachpersonen besprochen und dokumentiert.» |
| **T7**  | **a1.1** zeigt Basislehrjahr (Fotografie, Multimedia), Berufsfachschule (264) und ÜK (269).                  | **a1.1** zeigt Berufsfachschule (431, 306).                                                                        | **a1.1** zeigt Berufsfachschule (S1, S2).                                                                                     |

### Hinweise für die Testleitung

- **T1:** b1.1 liegt in Kompetenz b1. Wer nur den Text kennt, muss die Kompetenz über den Titel
  finden; es gibt (noch) keine Suche. Für die Studie ist der Code der schnellste Weg.
- **T2:** Noras B (55 %) und G (54 %) liegen nur einen Punkt auseinander. Die neue Zeile «Bereiche»
  macht den Vergleich trotzdem eindeutig; für einen deutlichen Abstand kann Luca (B 81 %) verwendet
  werden.
- **T3:** Nicht a1.1–a1.3 verwenden: Auf Nora sind diese drei Ziele alle selbständig. Die genannten
  Codes a1.1, a1.4 und b3.2 decken alle drei Stufen ab. Bei Sara liegen alle drei Stufen sogar in
  derselben Kompetenz a1.
- **T5:** Das Panel «Noch nicht erreicht» bleibt absichtlich zugeklappt (D-031/D-035). Die
  Testperson soll es selbst öffnen; der Summary-Text sagt jetzt «was noch fehlt».
- **T6:** Fast alle frühen Leistungsziele zeigen nur den Admin-Import vom 01.08.2026. Für eine echte
  Trainer-Rückmeldung die genannten Ziele verwenden (Nora b1.1, Sara a1.4, Luca a3.3, Mia a1.1).
- **T7:** Die Leistungsziele **b2.1–b2.4** (APP/PLA) haben keine Lernorte und zeigen «Keine Angabe».
  Nicht als Testobjekt verwenden.

## Technischer Stand

- Seed: `SEED_VERSION = 5`; alle Konten 45 %, drei Stufen gemischt (D-032, D-033, D-036).
- Stufenverteilung Nora: 64 keine, 9 erklärt, 16 geübt, 56 selbständig (145 Ziele).
- Bereichsübersicht: `src/app/skilltree/skilltree-seite/skilltree-seite.html` (D-034).
- Badge-Panel: `src/app/skilltree/badges-ansicht/badges-ansicht.html` (D-035).
