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
        text(dc, 0.16f, Graphics.FONT_XTINY, ok ? WHITE : YELLOW,
            str(ok ? Rez.Strings.GpsOk : Rez.Strings.GpsWait));
        text(dc, 0.32f, Graphics.FONT_SMALL, WHITE, str(Rez.Strings.StartHole));
        text(dc, 0.54f, Graphics.FONT_NUMBER_HOT, YELLOW, _round.card.hole.toString());
        var n = _round.currentNote();
        text(dc, 0.82f, Graphics.FONT_XTINY, n == null ? WHITE : YELLOW,
            str(n == null ? Rez.Strings.PressStart : n));
    }

    //! Außen 18 Abschnitte: gespielte Bahnen gelb, die aktuelle weiß. Alle Maße für 260 Pixel Breite.
    private function drawPlay(dc as Dc) as Void {
        var info = Activity.getActivityInfo();
        var card = _round.card;
        var c = dc.getWidth() / 2;
        dc.setPenWidth(px(dc, 9));
        for (var i = 0; i < card.HOLES; i++) {
            var from = 88 - i * 20;
            dc.setColor(i + 1 == card.hole ? WHITE : card.strokes(i + 1) > 0 ? YELLOW : Graphics.COLOR_DK_GRAY,
                Graphics.COLOR_TRANSPARENT);
            dc.drawArc(c, c, c - px(dc, 6), Graphics.ARC_CLOCKWISE, (from + 360) % 360, (from - 16 + 360) % 360);
        }
        number(dc, 130, 42, Graphics.FONT_NUMBER_MILD, WHITE, clock(), CENTER);
        at(dc, 86, 72, Graphics.FONT_XTINY, YELLOW, str(Rez.Strings.Hole), CENTER);
        number(dc, 86, 102, Graphics.FONT_NUMBER_MILD, WHITE, card.hole.toString(), CENTER);
        at(dc, 174, 72, Graphics.FONT_XTINY, YELLOW, str(Rez.Strings.FieldShots), CENTER);
        number(dc, 174, 102, Graphics.FONT_NUMBER_MILD, WHITE, card.strokes(card.hole).toString(), CENTER);
        dc.setColor(YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        dc.drawLine(px(dc, 30), px(dc, 122), px(dc, 230), px(dc, 122));
        number(dc, 130, 146, Graphics.FONT_NUMBER_MEDIUM, WHITE, duration(info), CENTER);
        var km = kilometers(info);
        var half = (dc.getTextWidthInPixels(km, Graphics.FONT_NUMBER_MEDIUM)
            + dc.getTextWidthInPixels("km", Graphics.FONT_XTINY)) * 130 / dc.getWidth() + 2;
        number(dc, 130 - half, 188, Graphics.FONT_NUMBER_MEDIUM, YELLOW, km, LEFT);
        at(dc, 130 + half, 196, Graphics.FONT_XTINY, YELLOW, "km", RIGHT);
        var state = status();
        at(dc, 130, 222, Graphics.FONT_XTINY, state == null ? WHITE : YELLOW, state == null ? lastShot() : state, CENTER);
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
        text(dc, 0.20f, Graphics.FONT_SMALL, WHITE,
            str(_round.saved ? Rez.Strings.Saved : Rez.Strings.NotSaved));
        text(dc, 0.48f, Graphics.FONT_NUMBER_HOT, YELLOW, card.total().toString());
        text(dc, 0.68f, Graphics.FONT_SMALL, WHITE, str(Rez.Strings.Shots));
        text(dc, 0.82f, Graphics.FONT_XTINY, WHITE,
            card.played().toString() + " " + str(Rez.Strings.Holes));
    }

    private function duration(info as Activity.Info?) as String {
        var ms = info == null ? null : info.timerTime;
        var s = ms == null ? 0 : ms / 1000;
        return (s / 3600).format("%d") + ":" + (s / 60 % 60).format("%02d") + ":" + (s % 60).format("%02d");
    }
}
