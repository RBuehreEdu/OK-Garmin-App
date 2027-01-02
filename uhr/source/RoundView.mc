import Toybox.Activity;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Position;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

function str(id as ResourceId) as String {
    return WatchUi.loadResource(id) as String;
}

class RoundView extends WatchUi.View {
    private const BLACK = Graphics.COLOR_BLACK;
    private const GRAY = Graphics.COLOR_DK_GRAY;
    // Regenbogen ab oben, je drei Bahnen. Volle Farben, weil die Uhr sie blasser zeigt als der Simulator.
    private const RING = [0xFF0000, 0xFF5500, 0xFFAA00, 0x00AA00, 0x0055FF, 0xAA00AA] as Array<Number>;
    private const LEFT = Graphics.TEXT_JUSTIFY_LEFT;
    private const CENTER = Graphics.TEXT_JUSTIFY_CENTER;
    private const RIGHT = Graphics.TEXT_JUSTIFY_RIGHT;
    private const WHITE = Graphics.COLOR_WHITE;

    private var _round as Round;
    private var _timer as Timer.Timer = new Timer.Timer();

    function initialize(round as Round) {
        View.initialize();
        _round = round;
    }

    function onShow() as Void {
        _timer.start(method(:tick), 1000, true);
    }

    function onHide() as Void {
        _timer.stop();
    }

    function tick() as Void {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(BLACK, WHITE);
        dc.clear();
        dc.setAntiAlias(true);
        if (_round.state == Round.READY) {
            drawReady(dc);
        } else if (_round.state == Round.DONE) {
            drawDone(dc);
        } else {
            drawPlay(dc);
        }
    }

    //! Mittiger Text, y als Anteil der Höhe
    private function text(dc as Dc, y as Float, font as FontType, color as ColorType, s as String) as Void {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() * y, font, s,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function drawReady(dc as Dc) as Void {
        var ok = _round.gps >= Position.QUALITY_USABLE;
        text(dc, 0.16f, Graphics.FONT_XTINY, ok ? GRAY : BLACK,
            str(ok ? Rez.Strings.GpsOk : Rez.Strings.GpsWait));
        text(dc, 0.32f, Graphics.FONT_SMALL, BLACK, str(Rez.Strings.StartHole));
        text(dc, 0.54f, Graphics.FONT_NUMBER_HOT, BLACK, _round.card.hole.toString());
        var n = _round.currentNote();
        text(dc, 0.82f, Graphics.FONT_XTINY, BLACK,
            str(n == null ? Rez.Strings.PressStart : n));
    }

    //! Außen 18 Abschnitte, ein Strich zeigt die aktuelle Bahn. Alle Maße für 260 Pixel Breite.
    private function drawPlay(dc as Dc) as Void {
        var info = Activity.getActivityInfo();
        var card = _round.card;
        drawRing(dc, card.hole);
        dc.setColor(GRAY, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        rule(dc, 44, 60, 216, 60);
        rule(dc, 20, 121, 240, 121);
        rule(dc, 130, 121, 130, 180);
        rule(dc, 24, 180, 236, 180);
        number(dc, 130, 40, Graphics.FONT_NUMBER_MILD, clock(), CENTER);
        label(dc, 130, 71, Rez.Strings.LabelTime, CENTER);
        number(dc, 130, 101, Graphics.FONT_NUMBER_MEDIUM, duration(info), CENTER);
        label(dc, 78, 133, Rez.Strings.LabelHole, CENTER);
        number(dc, 78, 161, Graphics.FONT_NUMBER_MILD, card.hole.toString(), CENTER);
        label(dc, 182, 133, Rez.Strings.LabelShots, CENTER);
        number(dc, 182, 161, Graphics.FONT_NUMBER_MILD, card.strokes(card.hole).toString(), CENTER);
        // Name und Zahl der Strecke zusammen mittig
        var km = kilometers(info);
        var half = (dc.getTextWidthInPixels(km, Graphics.FONT_NUMBER_MILD)
            + dc.getTextWidthInPixels(str(Rez.Strings.LabelDistance), Graphics.FONT_XTINY)) * 130 / dc.getWidth() + 4;
        label(dc, 130 - half, 202, Rez.Strings.LabelDistance, LEFT);
        number(dc, 130 + half, 201, Graphics.FONT_NUMBER_MILD, km, RIGHT);
        var state = status();
        if (state == null) {
            at(dc, 130, 227, Graphics.FONT_XTINY, GRAY, lastShot(), CENTER);
            return;
        }
        // Hinweise weiß auf schwarz, damit sie ohne Farbe auffallen
        var w = dc.getTextWidthInPixels(state, Graphics.FONT_XTINY) + px(dc, 16);
        var h = px(dc, 20);
        dc.setColor(BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle((dc.getWidth() - w) / 2, px(dc, 227) - h / 2, w, h, h / 2);
        at(dc, 130, 227, Graphics.FONT_XTINY, WHITE, state, CENTER);
    }

    private function drawRing(dc as Dc, hole as Number) as Void {
        var c = dc.getWidth() / 2;
        var holes = _round.card.HOLES;
        dc.setPenWidth(px(dc, 4));
        for (var i = 0; i < holes; i++) {
            var from = 89 - i * 20;
            dc.setColor(RING[i * RING.size() / holes], Graphics.COLOR_TRANSPARENT);
            dc.drawArc(c, c, c - px(dc, 3), Graphics.ARC_CLOCKWISE, (from + 360) % 360, (from - 18 + 360) % 360);
        }
        var a = Math.toRadians(80 - (hole - 1) * 20);
        dc.setColor(BLACK, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(px(dc, 6));
        var r = c - px(dc, 12);
        dc.drawLine(c + r * Math.cos(a), c - r * Math.sin(a), c + c * Math.cos(a), c - c * Math.sin(a));
    }

    //! Hinweis, der gerade wichtiger ist als die Meter
    private function status() as String? {
        var n = _round.currentNote();
        if (_round.state == Round.PAUSED) {
            return str(Rez.Strings.Paused);
        } else if (_round.hint()) {
            return str(Rez.Strings.SwingSeen);
        } else if (n != null) {
            return str(n);
        } else if (_round.gps < Position.QUALITY_POOR) {
            return str(Rez.Strings.GpsWait);
        }
        return null;
    }

    private function lastShot() as String {
        var m = _round.fromLast();
        return m == null ? "" : m.format("%d") + " m " + str(Rez.Strings.FromLast);
    }

    private function clock() as String {
        var t = System.getClockTime();
        return t.hour.format("%d") + ":" + t.min.format("%02d");
    }

    private function kilometers(info as Activity.Info?) as String {
        var m = info == null ? null : info.elapsedDistance;
        return ((m == null ? 0.0 : m) / 1000).format("%.2f");
    }

    private function px(dc as Dc, v as Number) as Number {
        return v * dc.getWidth() / 260;
    }

    private function rule(dc as Dc, x1 as Number, y1 as Number, x2 as Number, y2 as Number) as Void {
        dc.drawLine(px(dc, x1), px(dc, y1), px(dc, x2), px(dc, y2));
    }

    private function label(dc as Dc, x as Number, y as Number, id as ResourceId, side as TextJustification) as Void {
        at(dc, x, y, Graphics.FONT_XTINY, BLACK, str(id), side);
    }

    private function at(dc as Dc, x as Number, y as Number, font as FontDefinition, color as ColorType, s as String, side as TextJustification) as Void {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.drawText(px(dc, x), px(dc, y), font, s, side | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    //! Ziffern sitzen in ihrer Schrift etwas tief. Ein Komma fehlt ihnen, deshalb bekommt der Punkt
    //! auf Deutsch einen kleinen Haken.
    private function number(dc as Dc, x as Number, y as Number, font as FontDefinition, s as String, side as TextJustification) as Void {
        var h = dc.getFontHeight(font);
        var top = px(dc, y) - h / 9 - h / 2;
        dc.setColor(BLACK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(px(dc, x), top, font, s, side);
        var dot = s.find(".");
        if (dot == null || System.getDeviceSettings().systemLanguage != System.LANGUAGE_DEU) {
            return;
        }
        var left = px(dc, x);
        if (side != LEFT) {
            var w = dc.getTextWidthInPixels(s, font);
            left -= side == RIGHT ? w : w / 2;
        }
        var cx = left + dc.getTextWidthInPixels(s.substring(0, dot) as String, font) + dc.getTextWidthInPixels(".", font) / 2;
        var base = top + Graphics.getFontAscent(font);
        dc.fillPolygon([[cx - 1, base - 2], [cx + 4, base - 2], [cx + 1, base + 6], [cx - 3, base + 6]]);
    }

    private function drawDone(dc as Dc) as Void {
        var card = _round.card;
        text(dc, 0.20f, Graphics.FONT_SMALL, BLACK,
            str(_round.saved ? Rez.Strings.Saved : Rez.Strings.NotSaved));
        text(dc, 0.48f, Graphics.FONT_NUMBER_HOT, BLACK, card.total().toString());
        text(dc, 0.68f, Graphics.FONT_SMALL, BLACK, str(Rez.Strings.Shots));
        text(dc, 0.82f, Graphics.FONT_XTINY, GRAY,
            card.played().toString() + " " + str(Rez.Strings.Holes));
    }

    private function duration(info as Activity.Info?) as String {
        var ms = info == null ? null : info.timerTime;
        var s = ms == null ? 0 : ms / 1000;
        return (s / 3600).format("%d") + ":" + (s / 60 % 60).format("%02d") + ":" + (s % 60).format("%02d");
    }
}
