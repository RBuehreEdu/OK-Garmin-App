# Golfrunde für die Garmin-Uhr

Eigenständige Connect-IQ-App für die Forerunner 255 (auch 255 Music, 255S, 255S Music). Sie teilt keinen Code mit der Webseite und braucht sie nicht.

Zeichnet eine Golfrunde als Aktivität „Golf“ mit GPS, Puls und Schlägen je Bahn auf. Es gibt keinen Platzplan.

Die Tasten sind belegt wie bei Garmins Laufen-Aktivität:

| Taste | Vor dem Start | Während der Runde |
|---|---|---|
| START/STOP | Runde starten | anhalten, Menü mit Speichern öffnen |
| BACK/LAP | App schließen | nächste Bahn |
| UP | Startbahn vor | Schlag zählen |
| DOWN | Startbahn zurück | letzten Schlag entfernen |
| UP lang | Menü: Schwung-Hinweis | Menü |

In der Pause setzt START fort, BACK öffnet das Menü. Über „Bahnen und Schläge“ lässt sich jede Bahn nachträglich korrigieren.

**Anzeige:** schwarz auf weiß in Feldern wie bei Garmins Laufen: Uhrzeit, Zeit, Bahn und Schläge dieser Bahn, unten Strecke und Meter seit dem letzten Schlag. Außen liegt ein schmaler Ring aus 18 Abschnitten, der sich Bahn für Bahn in matten Regenbogenfarben füllt. Offene Bahnen und Bahnen ohne Schlag bleiben grau.

**Schwung-Hinweis:** Bei einer starken Armbewegung vibriert die Uhr und fragt nach. Gezählt wird erst mit UP, weil Probeschwünge genauso aussehen. Putts und kurze Chips erkennt sie meist nicht. Die Schwellen in `SwingDetector.mc` sind Annahmen, noch nicht an echten Runden geeicht.

Wird die App während einer Runde geschlossen, speichert sie die Runde.

## Felder in der FIT-Datei

| Feld | Nachricht | Inhalt |
|---|---|---|
| `strokes_total` | record | Schläge bisher; steigt der Wert, war dort ein Schlag |
| `hole` | record | aktuelle Bahn |
| `swing_peak` | record | stärkste Beschleunigung der Sekunde in Tausendstel g |
| `lap_hole`, `lap_strokes` | lap | Bahn und Schläge beim Verlassen der Bahn |
| `strokes` | session | Schläge gesamt |
| `scorecard` | session | 18 Zahlen mit Komma, 0 = nicht gespielt |

Maßgeblich ist `scorecard`. Nachträgliche Korrekturen stehen nicht in früheren `lap`-Nachrichten, und `strokes_total` sinkt, wenn ein Schlag entfernt wird. Bei einem Schlag nach Hinweis liegt der Zeitpunkt bis zu 15 Sekunden nach dem Schwung.

## Bauen

Nötig sind das Connect-IQ-SDK, die Gerätedateien aus Garmins SDK Manager (mit Garmin-Anmeldung) und ein eigener Entwicklerschlüssel. Der Schlüssel gehört nicht in dieses Repository. Updates im Store gehen nur mit demselben Schlüssel.

```
monkeyc -f uhr/monkey.jungle -d fr255 -o golf.prg -y schluessel.der -r
monkeyc -f uhr/monkey.jungle -d fr255 -o test.prg -y schluessel.der -t   # Tests, dann: monkeydo test.prg fr255 -t
```
