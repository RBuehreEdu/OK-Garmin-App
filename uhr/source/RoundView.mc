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
        text(dc, 0.16f, Graphics.FONT_XTINY, ok ? Graphics.COLOR_GREEN : Graphics.COLOR_ORANGE,
            str(ok ? Rez.Strings.GpsOk : Rez.Strings.GpsWait));
        text(dc, 0.32f, Graphics.FONT_SMALL, Graphics.COLOR_LT_GRAY, str(Rez.Strings.StartHole));
        text(dc, 0.54f, Graphics.FONT_NUMBER_HOT, Graphics.COLOR_YELLOW, _round.card.hole.toString());
        var n = _round.currentNote();
        text(dc, 0.82f, Graphics.FONT_XTINY, n == null ? Graphics.COLOR_WHITE : Graphics.COLOR_RED,
            str(n == null ? Rez.Strings.PressStart : n));
    }

    private function drawPlay(dc as Dc) as Void {
        var card = _round.card;
        var info = Activity.getActivityInfo();
        var clock = System.getClockTime();
        var head = clock.hour.format("%d") + ":" + clock.min.format("%02d");
        if (info != null && info.currentHeartRate != null) {
            head += "  " + (info.currentHeartRate as Number).toString() + " bpm";
        }
        text(dc, 0.10f, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, head);
        text(dc, 0.25f, Graphics.FONT_MEDIUM, Graphics.COLOR_WHITE, str(Rez.Strings.Hole) + " " + card.hole.toString());
        text(dc, 0.48f, Graphics.FONT_NUMBER_THAI_HOT, Graphics.COLOR_YELLOW, card.strokes(card.hole).toString());

        var m = _round.fromLast();
        var n = _round.currentNote();
        if (_round.state == Round.PAUSED) {
            band(dc, Graphics.COLOR_ORANGE, str(Rez.Strings.Paused));
        } else if (_round.hint()) {
            band(dc, Graphics.COLOR_GREEN, str(Rez.Strings.SwingSeen));
        } else if (n != null) {
            text(dc, 0.71f, Graphics.FONT_XTINY, Graphics.COLOR_ORANGE, str(n));
        } else if (_round.gps < Position.QUALITY_POOR) {
            text(dc, 0.71f, Graphics.FONT_XTINY, Graphics.COLOR_ORANGE, str(Rez.Strings.GpsWait));
        } else if (m != null) {
            text(dc, 0.71f, Graphics.FONT_XTINY, Graphics.COLOR_WHITE,
                m.format("%d") + " m " + str(Rez.Strings.FromLast));
        }
        text(dc, 0.82f, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY,
            str(Rez.Strings.Total) + " " + card.total().toString());
        text(dc, 0.91f, Graphics.FONT_XTINY, Graphics.COLOR_LT_GRAY, duration(info));
    }

    private function band(dc as Dc, color as ColorType, s as String) as Void {
        var h = dc.getHeight();
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(0, h * 0.65f, dc.getWidth(), h * 0.12f);
        text(dc, 0.71f, Graphics.FONT_XTINY, Graphics.COLOR_BLACK, s);
    }

    private function drawDone(dc as Dc) as Void {
        var card = _round.card;
        text(dc, 0.20f, Graphics.FONT_SMALL, _round.saved ? Graphics.COLOR_GREEN : Graphics.COLOR_RED,
            str(_round.saved ? Rez.Strings.Saved : Rez.Strings.NotSaved));
        text(dc, 0.48f, Graphics.FONT_NUMBER_HOT, Graphics.COLOR_YELLOW, card.total().toString());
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
