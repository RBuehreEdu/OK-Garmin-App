import Toybox.Activity;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Position;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

function str(id as ResourceId) as String {
    return WatchUi.loadResource(id) as String;
}

class RoundView extends WatchUi.View {
    private const YELLOW = 0xFFFF00;
    private const CYAN = 0x00FFFF;
    private const LEFT = Graphics.TEXT_JUSTIFY_LEFT;
    private const CENTER = Graphics.TEXT_JUSTIFY_CENTER;
    private const RIGHT = Graphics.TEXT_JUSTIFY_RIGHT;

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
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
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
        text(dc, 0.16f, Graphics.FONT_XTINY, ok ? Graphics.COLOR_GREEN : Graphics.COLOR_RED,
            str(ok ? Rez.Strings.GpsOk : Rez.Strings.GpsWait));
        text(dc, 0.32f, Graphics.FONT_SMALL, Graphics.COLOR_LT_GRAY, str(Rez.Strings.StartHole));
        text(dc, 0.54f, Graphics.FONT_NUMBER_HOT, YELLOW, _round.card.hole.toString());
        var n = _round.currentNote();
        text(dc, 0.82f, Graphics.FONT_XTINY, n == null ? Graphics.COLOR_WHITE : Graphics.COLOR_RED,
            str(n == null ? Rez.Strings.PressStart : n));
    }

    private function drawPlay(dc as Dc) as Void {
        var info = Activity.getActivityInfo();
        if (_round.layout == Round.RING) {
            drawRing(dc, info);
        } else {
            drawGrid(dc, info);
        }
    }

    //! Felder mit Trennlinien
    private function drawGrid(dc as Dc, info as Activity.Info?) as Void {
        number(dc, 130, 32, Graphics.FONT_NUMBER_MILD, Graphics.COLOR_WHITE, clock(), CENTER);
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        rule(dc, 14, 54, 246);
        rule(dc, 0, 120, 260);
        rule(dc, 0, 166, 260);
        rule(dc, 26, 212, 234);
        middle(dc, 67, 98, 47, YELLOW);
        at(dc, 22, 143, Graphics.FONT_XTINY, YELLOW, str(Rez.Strings.Time), LEFT);
        number(dc, 240, 143, Graphics.FONT_NUMBER_MEDIUM, Graphics.COLOR_WHITE, duration(info), RIGHT);
        at(dc, 26, 189, Graphics.FONT_XTINY, YELLOW, str(Rez.Strings.Distance), LEFT);
        at(dc, 234, 196, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, "km", RIGHT);
        number(dc, 204, 189, Graphics.FONT_NUMBER_MEDIUM, Graphics.COLOR_WHITE, kilometers(info), RIGHT);
        var state = status();
        if (state != null) {
            dc.setColor(state[1] as ColorType, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(0, px(dc, 213), dc.getWidth(), dc.getHeight());
            at(dc, 130, 229, Graphics.FONT_XTINY, state[1] == Graphics.COLOR_RED ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, state[0] as String, CENTER);
        } else {
            at(dc, 130, 229, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, lastShot(), CENTER);
        }
    }

    //! Außen 18 Abschnitte: gespielte Bahnen gelb, die aktuelle hellblau
    private function drawRing(dc as Dc, info as Activity.Info?) as Void {
        var card = _round.card;
        var c = dc.getWidth() / 2;
        dc.setPenWidth(px(dc, 9));
        for (var i = 0; i < card.HOLES; i++) {
            var from = 88 - i * 20;
            dc.setColor(i + 1 == card.hole ? CYAN : card.strokes(i + 1) > 0 ? YELLOW : Graphics.COLOR_DK_GRAY,
                Graphics.COLOR_TRANSPARENT);
            dc.drawArc(c, c, c - px(dc, 6), Graphics.ARC_CLOCKWISE, (from + 360) % 360, (from - 16 + 360) % 360);
        }
        number(dc, 130, 42, Graphics.FONT_NUMBER_MILD, Graphics.COLOR_WHITE, clock(), CENTER);
        middle(dc, 72, 101, 60, CYAN);
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        rule(dc, 30, 122, 230);
        number(dc, 130, 146, Graphics.FONT_NUMBER_MEDIUM, Graphics.COLOR_WHITE, duration(info), CENTER);
        var km = kilometers(info);
        var half = (dc.getTextWidthInPixels(km, Graphics.FONT_NUMBER_MEDIUM)
            + dc.getTextWidthInPixels("km", Graphics.FONT_XTINY)) * 130 / dc.getWidth() + 2;
        number(dc, 130 - half, 188, Graphics.FONT_NUMBER_MEDIUM, YELLOW, km, LEFT);
        at(dc, 130 + half, 196, Graphics.FONT_XTINY, YELLOW, "km", RIGHT);
        var state = status();
        at(dc, 130, 222, Graphics.FONT_XTINY, state == null ? Graphics.COLOR_LT_GRAY : state[1] as ColorType,
            state == null ? lastShot() : state[0] as String, CENTER);
    }

    //! Mittlere Reihe: Bahn, Schläge dieser Bahn, Schläge gesamt. Alle Maße für 260 Pixel Breite.
    private function middle(dc as Dc, label as Number, y as Number, side as Number, color as ColorType) as Void {
        var card = _round.card;
        at(dc, side, label, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, str(Rez.Strings.Hole), CENTER);
        at(dc, side, y, Graphics.FONT_MEDIUM, color, card.hole.toString(), CENTER);
        at(dc, 130, label, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, str(Rez.Strings.FieldShots), CENTER);
        number(dc, 130, y + 2, Graphics.FONT_NUMBER_MILD, Graphics.COLOR_WHITE, card.strokes(card.hole).toString(), CENTER);
        at(dc, 260 - side, label, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, str(Rez.Strings.Total), CENTER);
        at(dc, 260 - side, y, Graphics.FONT_MEDIUM, Graphics.COLOR_LT_GRAY, card.total().toString(), CENTER);
    }

    //! Hinweis, der gerade wichtiger ist als die Meter: [Text, Farbe]
    private function status() as Array? {
        var n = _round.currentNote();
        if (_round.state == Round.PAUSED) {
            return [str(Rez.Strings.Paused), Graphics.COLOR_RED];
        } else if (_round.hint()) {
            return [str(Rez.Strings.SwingSeen), Graphics.COLOR_GREEN];
        } else if (n != null) {
            return [str(n), Graphics.COLOR_RED];
        } else if (_round.gps < Position.QUALITY_POOR) {
            return [str(Rez.Strings.GpsWait), Graphics.COLOR_RED];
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

    private function rule(dc as Dc, x1 as Number, y as Number, x2 as Number) as Void {
        dc.drawLine(px(dc, x1), px(dc, y), px(dc, x2), px(dc, y));
    }

    private function at(dc as Dc, x as Number, y as Number, font as FontDefinition, color as ColorType, s as String, side as TextJustification) as Void {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.drawText(px(dc, x), px(dc, y), font, s, side | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    //! Ziffern sitzen in ihrer Schrift etwas tief. Ein Komma fehlt ihnen, deshalb bekommt der Punkt
    //! auf Deutsch einen kleinen Haken.
    private function number(dc as Dc, x as Number, y as Number, font as FontDefinition, color as ColorType, s as String, side as TextJustification) as Void {
        var h = dc.getFontHeight(font);
        var top = px(dc, y) - h / 9 - h / 2;
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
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
        text(dc, 0.20f, Graphics.FONT_SMALL, _round.saved ? Graphics.COLOR_GREEN : Graphics.COLOR_RED,
            str(_round.saved ? Rez.Strings.Saved : Rez.Strings.NotSaved));
        text(dc, 0.48f, Graphics.FONT_NUMBER_HOT, YELLOW, card.total().toString());
        text(dc, 0.68f, Graphics.FONT_SMALL, Graphics.COLOR_WHITE, str(Rez.Strings.Shots));
        text(dc, 0.82f, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY,
            card.played().toString() + " " + str(Rez.Strings.Holes));
    }

    private function duration(info as Activity.Info?) as String {
        var ms = info == null ? null : info.timerTime;
        var s = ms == null ? 0 : ms / 1000;
        return (s / 3600).format("%d") + ":" + (s / 60 % 60).format("%02d") + ":" + (s % 60).format("%02d");
    }
}
