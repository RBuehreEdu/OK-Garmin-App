# OK Garmin: Trainings-Dashboard

Persönliche Webseite für Training, Körperwerte und Golf. Kein Build-Schritt, keine fremden Skripte: HTML, CSS und JavaScript-Module.

| Reiter | Inhalt |
|---|---|
| Übersicht | Fitness, Ermüdung, Form, Sportarten, Wochenbelastung, Körper heute, Training heute |
| Aktivitäten | Alle Einheiten, filtern und sortieren, Details mit Pulszonen |
| Kalender | Monat mit Vergangenem und Geplantem, Jahresübersicht |
| Körper | Schlaf, HRV, Ruhepuls, Body Battery, Stress, Gewicht, Schritte |
| Leistung | VO₂max, mögliche Laufzeiten, Pulszonen, Monatsumfang, Bestwerte |
| Golf | Wanderungen auf einem Golfplatz als Spur auf dem Platzplan |
| Training | Vorschlag für heute, Wochenplan, Prognose, Ziel und Trainingstage |

## Datenschutz

Dieses Repository ist **öffentlich**. Hier liegen nur die Webseite und erfundene Beispieldaten (`js/sample.js`, `js/sample-golf.js`).

- Echte Trainingsdaten, GPS-Spuren und Pläne von Golfplätzen gehören nur in das private Daten-Repository. Auch ein Platzplan verrät, wo jemand wohnt.
- Die Webseite lädt die Daten erst nach dem Freischalten mit einem GitHub-Schlüssel, der nur dieses eine Repository lesen darf. Er bleibt im Browser und geht nur an `api.github.com`. Die Content-Security-Policy in `index.html` sperrt alle anderen Ziele.
- Der Garmin-Schlüssel hat auf dieser Webseite nichts verloren. Er gehört als Secret in das Daten-Repository.

## Entwickeln

```
npm start    # http://localhost:8080
npm test
```

Das Datenformat steht in [docs/datenformat.md](docs/datenformat.md).
