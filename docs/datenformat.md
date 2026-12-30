# Datenformat

Die Webseite liest eine Datei aus dem privaten Repository: `data/dashboard.json`. Fehlende Werte dürfen `null` sein oder ganz fehlen. `js/store.js` prüft alles beim Laden.

```jsonc
{
  "schema": 1,
  "generatedAt": "2026-01-31T05:00:00Z",
  "profile": { "hrMax": 188, "hrRest": 48, "zoneFloors": [94, 114, 133, 151, 170] },
  "settings": { "goal": "fit", "date": "", "days": [1, 2, 3, 5, 6] },  // 0 = Montag
  "activities": [{
    "id": "1", "date": "2026-01-30", "start": "18:05",
    "sport": "laufen",          // laufen, rad, schwimmen, golf, kraft, fussball, sonstiges
    "name": "Lockerer Lauf",
    "durationS": 2700, "distanceM": 8000, "ascentM": 60,
    "avgHr": 138, "maxHr": 155, "avgPower": null, "calories": 480,
    "load": null,               // fehlt der Wert, wird er aus Dauer und Puls berechnet
    "zones": [300, 1900, 400, 100, 0],                 // Sekunden in Zone 1 bis 5
    "track": [[55.0, 4.0, 0], [55.0001, 4.0002, 12, 104]],  // Breite, Länge, Sekunden, Schritte je Minute (freiwillig); nur für Wanderungen nötig
    "shots": [[24, 76, 3.36, 1020, 303, 79, 100, null, 80, 1.15, null, 53.3]],  // Driving Range, siehe unten (freiwillig)
    "score": { "card": [5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "marks": [[55.0, 4.0, 5, 1, 1]] }   // Golf-App der Uhr, siehe unten (freiwillig)
  }],
  "days": [{
    "date": "2026-01-30",
    "sleepS": 27000, "deepS": 4800, "lightS": 16200, "remS": 6000, "awakeS": 1500, "sleepScore": 80,
    "hrv": 62, "restHr": 49, "stress": 30, "bbHigh": 85, "bbLow": 20, "steps": 9000,
    "weight": 75.4, "bodyFat": 16, "vo2maxRun": 47, "vo2maxBike": 49
  }],
  "courses": [{
    "id": "platz", "name": "Mein Golfplatz", "source": "© OpenStreetMap-Mitwirkende",
    "outlines": [[[55.0, 4.0], [55.01, 4.0], [55.01, 4.01]]],
    "holes": [{ "ref": 1, "par": 4, "hcp": 7, "lengthM": 342, "image": "data/courses/platz/bahn-1.webp", "line": [[55.0, 4.0], [55.003, 4.001]] }],
    "fairways": [], "greens": [], "tees": [], "bunkers": [], "water": [], "woods": [], "paths": [],
    "streams": [], "waterGuess": [],
    "rough": [], "scrub": [], "hedges": [], "buildings": [], "trees": [[55.002, 4.001]]
  }]
}
```

`hcp`, `lengthM` und `image` sind freiwillig. `image` zeigt auf ein Bild im privaten Daten-Repository unterhalb von `data/courses`, das die Webseite erst beim Öffnen der Bahn lädt. `streams` sind Bäche und Gräben als Linien, `waterGuess` Teiche, deren Lage nur ungefähr stimmt. `hedges` sind Linien, `trees` einzelne Punkte. `note` ist ein kurzer Hinweis zum Plan, `website` die Seite des Clubs. Gemalt wird der Platz in `js/karte.js`, die Farbe der Spur steht als `--spur` in `css/style.css`.

## Golf-Erkennung

Eine Einheit der Sportart `sonstiges` oder `golf` gilt als Golfrunde, wenn mindestens 60 % der Spurpunkte innerhalb der Umrisse eines hinterlegten Platzes liegen. Andere Wanderungen bleiben Wanderungen.

## Driving Range

Die Uhren-App „Golf Driving Range Pro“ schreibt ihre Werte als Entwicklerfelder in die FIT-Datei von Garmin. Ein Eintrag in `shots` ist ein Schlag, fehlende Werte sind `null`:

Sekunden seit Beginn, Swing Score (0 bis 100), Tempo (Rückschwung geteilt durch Abschwung), Rückschwung in ms, Abschwung in ms, Smoothness in %, Transition in %, Arc Consistency in %, Follow-Through in ms, Acceleration, Backswing Pace (Abweichung vom eigenen Schnitt der Einheit), Wrist Release in %.

Follow-Through, Acceleration, Backswing Pace und Wrist Release werden gespeichert, aber nicht gezeigt, weil die App ihre Skala nicht erklärt.

## Golf-App der Uhr

`score` stammt aus der eigenen Uhren-App (`uhr/`). `card` sind die Schläge auf Bahn 1 bis 18, 0 heißt nicht gespielt. `marks` sind Orte einzelner Schläge: Breite, Länge, Sekunden seit Beginn, Bahn, Nummer des Schlags. Sie fehlen für nachgetragene Schläge und für Runden abseits eines Platzes. Eine Einheit mit `score` gilt immer als Golfrunde. Einträge aus `data/golf.json` gehen vor.

## Golfeinträge

`data/golf.json` schreibt die Webseite selbst. Jeder Eintrag trägt seine Uhrzeit, beim Abgleich gewinnt der neuere. `n: null` heißt gelöscht.

```jsonc
{
  "schema": 1,
  "handicap": { "2026-05-01": { "value": 28.4, "at": "2026-05-01T16:00:00.000Z" } },   // besser als Platzstandard: negativ
  "rounds": { "1": {                                                                   // id der Einheit
    "players": { "n": 2, "at": "2026-05-01T16:00:00.000Z" },
    "holes": { "10": { "n": 6, "at": "2026-05-01T16:00:00.000Z" } }                     // nur bestätigte Schläge
  } }
}
```

## Gespeicherte Schwünge

`data/schwuenge.json` schreibt die Webseite selbst, ein Eintrag je Schwung mit Vorschaubild und den wichtigsten Werten (Zeiten in Sekunden, Wege in cm, Winkel in Grad).

```jsonc
{ "schema": 1, "schwuenge": [{ "id": "20260501-abc123", "datum": "2026-05-01", "notiz": "Eisen 7", "art": "vorn", "lupe": 1,
  "bild": "data:image/jpeg;base64,…", "bytes": 3200000, "werte": { "verhaeltnis": 3.1, "rueck": 0.84, "ab": 0.27 } }] }
```

`data/schwuenge/<id>.film` enthält `OKSW1\n`, die Länge des Kopfs (4 Byte, Big Endian), den Kopf als JSON (Körperpunkte je Bild, Positionen, Einstellungen, `laengen` der Bilder) und danach alle JPEG-Bilder hintereinander.
