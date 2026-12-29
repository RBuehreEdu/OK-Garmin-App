# OK Garmin: Trainings-Dashboard

Persönliche Webseite für Training, Körperwerte und Golf. Kein Build-Schritt: HTML, CSS und JavaScript-Module. Einzige fremde Bibliothek ist MediaPipe für die Schwunganalyse, sie liegt in `vendor/mediapipe`.

| Reiter | Inhalt |
|---|---|
| Übersicht | Fitness, Ermüdung, Form, Sportarten, Wochenbelastung, Körper heute, Training heute |
| Aktivitäten | Alle Einheiten, filtern und sortieren, Details mit Pulszonen |
| Kalender | Monat mit Vergangenem und Geplantem, Jahresübersicht |
| Körper | Schlaf, HRV, Ruhepuls, Body Battery, Stress, Gewicht, Schritte |
| Leistung | VO₂max, mögliche Laufzeiten, Pulszonen, Monatsumfang, Bestwerte |
| Golf | Wanderungen auf einem Golfplatz als Spur auf dem Platzplan, dazu Schwunganalyse aus einem eigenen Video |
| Training | Vorschlag für heute, Wochenplan, Prognose, Ziel und Trainingstage |

## Datenschutz

Dieses Repository ist **öffentlich**. Hier liegen nur die Webseite und erfundene Beispieldaten (`js/sample.js`, `js/sample-golf.js`).

- Echte Trainingsdaten, GPS-Spuren und Pläne von Golfplätzen gehören nur in das private Daten-Repository. Auch ein Platzplan verrät, wo jemand wohnt.
- Die Webseite lädt die Daten erst nach dem Freischalten mit einem GitHub-Schlüssel, der nur dieses eine Repository lesen darf. Er bleibt im Browser und geht nur an `api.github.com`. Die Content-Security-Policy in `index.html` sperrt alle anderen Ziele.
- Golfvideos bleiben auf dem Gerät. Die Schwunganalyse öffnet sie nur im Browser und speichert weder Video noch Ergebnis.
- MediaPipe möchte Nutzungsdaten an `odml.pa.googleapis.com` senden. Die Content-Security-Policy verhindert das. `connect-src` darf deshalb nicht für fremde Ziele geöffnet werden.
- Der Garmin-Schlüssel hat auf dieser Webseite nichts verloren. Er gehört als Secret in das Daten-Repository.

## Schwunganalyse

`js/schwung-video.js` liest das Video Bild für Bild und erkennt die Körperpunkte: erst grob über das ganze Video, dann jedes Bild des gefundenen Schwungs. `js/schwung.js` rechnet ohne Browser und findet daraus Positionen, Messwerte und Hinweise. `js/views/schwung.js` zeigt alles an.

`vendor/mediapipe` enthält unverändert `@mediapipe/tasks-vision` 1.5.0 (ohne Verweis auf die Source-Map) und das Modell `pose_landmarker_full` (float16, Version 1), beide unter Apache-2.0.

## Entwickeln

```
npm start    # http://localhost:8080
npm test
```

Das Datenformat steht in [docs/datenformat.md](docs/datenformat.md).
