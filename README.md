# OK Garmin: Trainings-Dashboard

Persönliche Webseite für Training, Körperwerte und Golf. Kein Build-Schritt: HTML, CSS und JavaScript-Module. Einzige fremde Bibliothek ist MediaPipe für die Schwunganalyse, sie liegt in `vendor/mediapipe`.

| Reiter | Inhalt |
|---|---|
| Übersicht | Fitness, Ermüdung, Form, Sportarten, Wochenbelastung, Körper heute, Training heute |
| Aktivitäten | Alle Einheiten, filtern und sortieren, Details mit Pulszonen |
| Kalender | Monat mit Vergangenem und Geplantem, Jahresübersicht |
| Körper | Schlaf, HRV, Ruhepuls, Body Battery, Stress, Gewicht, Schritte |
| Leistung | VO₂max, mögliche Laufzeiten, Pulszonen, Monatsumfang, Bestwerte |
| Golf | Wanderungen auf einem Golfplatz als Spur auf dem Platzplan, Scorekarte mit geschätzten Schlägen, Historie je Bahn, dazu Schwunganalyse aus einem eigenen Video |
| Training | Vorschlag für heute, Wochenplan, Prognose, Ziel und Trainingstage |

## Datenschutz

Dieses Repository ist **öffentlich**. Hier liegen nur die Webseite und erfundene Beispieldaten (`js/sample.js`, `js/sample-golf.js`).

- Echte Trainingsdaten, GPS-Spuren und Pläne von Golfplätzen gehören nur in das private Daten-Repository. Auch ein Platzplan verrät, wo jemand wohnt.
- Die Webseite lädt die Daten erst nach dem Freischalten mit einem GitHub-Schlüssel, der nur für dieses eine Repository gilt. Er bleibt im Browser und geht nur an `api.github.com`. Die Content-Security-Policy in `index.html` sperrt alle anderen Ziele.
- Eigene Golfeinträge (Schläge, Mitspieler, Handicap) stehen im Browser und, wenn der Schlüssel schreiben darf, als `data/golf.json` im privaten Daten-Repository. Mit Leserecht bleiben sie nur im Browser.
- Golfvideos werden nur im Browser ausgewertet. Erst „Speichern“ legt die Einzelbilder des Schwungs (ohne Ton) und die Ergebnisse unter `data/schwuenge` im privaten Daten-Repository ab, nach einer Prüfung, dass es privat ist. Das Originalvideo wird nie übertragen. Gelöschte Schwünge bleiben in der Git-Historie des Repositorys.
- MediaPipe möchte Nutzungsdaten an `odml.pa.googleapis.com` senden. Die Content-Security-Policy verhindert das. `connect-src` darf deshalb nicht für fremde Ziele geöffnet werden.
- Der Garmin-Schlüssel hat auf dieser Webseite nichts verloren. Er gehört als Secret in das Daten-Repository.

## Schläge schätzen

`js/schlaege.js` ordnet die Spur den Bahnen zu und sucht Halte: Stellen, an denen die Uhr mindestens 12 Sekunden keine Schritte oder kaum Bewegung meldet. Schläge = Abschlag + Halte bis zum Grün + zwei Putts. Bei mehreren Spielern zählt jeder Halt weniger, Par und Handicap dafür mehr. Die Gewichte sind Annahmen und nicht an echten Scorekarten geeicht. Bestätigte Werte verschieben künftige Schätzungen nach und nach in deine Richtung. Nicht erkennbar sind Strafschläge und die Zahl der Putts.

Runden aus der eigenen Uhren-App (`uhr/`) bringen gezählte Schläge mit. Sie ersetzen die Schätzung und eichen sie für andere Runden. Eigene Einträge gehen vor.

`js/golfbuch.js` speichert und gleicht Einträge zwischen Geräten ab, `js/views/scorekarte.js` zeigt sie an.

## Aussehen

Cyberpunk-Look in Gelb und Nachtblau. Die Straße mit der Neonreklame (`img/neon.webp`, fürs Handy `img/neon-mobil.webp`) ist selbst in 3D gerendert. Farben der Oberfläche stehen in `css/style.css`, die der Sportarten in `js/format.js`.

## Schwunganalyse

`js/schwung-video.js` liest das Video Bild für Bild und erkennt die Körperpunkte: erst grob über das ganze Video, dann jedes Bild des gefundenen Schwungs. `js/schwung.js` rechnet ohne Browser und findet daraus Positionen, Messwerte und Hinweise. `js/views/schwung.js` zeigt alles an.

`vendor/mediapipe` enthält unverändert `@mediapipe/tasks-vision` 1.5.0 (ohne Verweis auf die Source-Map) und die Modelle `pose_landmarker_full` für die Suche und `pose_landmarker_heavy` für die Vermessung (float16, Version 1), alles unter Apache-2.0. Vermessen wird im Bildmodus: Der Videomodus glättet über die Zeit, Hände und Beine hinken dann hinterher.

`js/schwungarchiv.js` speichert und lädt Schwünge.

## Entwickeln

```
npm start    # http://localhost:8080
npm test
```

Das Datenformat steht in [docs/datenformat.md](docs/datenformat.md).
