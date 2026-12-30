import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

function swingLabel(mode as Number) as ResourceId {
    if (mode == SwingDetector.OFF) {
        return Rez.Strings.SwingOff;
    }
    return mode == SwingDetector.SHORT ? Rez.Strings.SwingShort : Rez.Strings.SwingFull;
}

function layoutLabel(layout as Number) as ResourceId {
    return layout == Round.RING ? Rez.Strings.LayoutRing : Rez.Strings.LayoutGrid;
}

function openMenu(round as Round) as Void {
    var menu = new WatchUi.Menu2({ :title => Rez.Strings.MenuTitle });
    var live = round.state != Round.READY;
    if (live) {
        var paused = round.state == Round.PAUSED;
        menu.addItem(new WatchUi.MenuItem(paused ? Rez.Strings.Resume : Rez.Strings.Pause, null, :pause, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Save, null, :save, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.PickHole, null, :holes, null));
    }
    menu.addItem(new WatchUi.MenuItem(Rez.Strings.Layout, layoutLabel(round.layout), :layout, null));
    menu.addItem(new WatchUi.MenuItem(Rez.Strings.Swing, swingLabel(round.swing.mode), :swing, null));
    if (live) {
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.Discard, null, :discard, null));
    }
    WatchUi.pushView(menu, new RoundMenuDelegate(round), WatchUi.SLIDE_UP);
}

class RoundMenuDelegate extends WatchUi.Menu2InputDelegate {
    private var _round as Round;

    function initialize(round as Round) {
        Menu2InputDelegate.initialize();
        _round = round;
    }

    function onSelect(item as MenuItem) as Void {
        var id = item.getId();
        if (id == :swing) {
            _round.setSwingMode((_round.swing.mode + 1) % 3);
            item.setSubLabel(swingLabel(_round.swing.mode));
            return;
        }
        if (id == :layout) {
            _round.setLayout(_round.layout == Round.RING ? Round.GRID : Round.RING);
            item.setSubLabel(layoutLabel(_round.layout));
            return;
        }
        if (id == :holes) {
            var card = _round.card;
            var menu = new WatchUi.Menu2({ :title => Rez.Strings.PickHole, :focus => card.hole - 1 });
            for (var h = 1; h <= card.HOLES; h++) {
                menu.addItem(new WatchUi.MenuItem(str(Rez.Strings.Hole) + " " + h.toString(),
                    card.strokes(h).toString() + " " + str(Rez.Strings.Shots), h, null));
            }
            WatchUi.pushView(menu, new HoleMenuDelegate(_round), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :discard) {
            WatchUi.pushView(new WatchUi.Confirmation(str(Rez.Strings.DiscardAsk)),
                new DiscardDelegate(_round), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :save) {
            _round.finish();
        } else if (_round.state == Round.PAUSED) {
            _round.resume();
        } else {
            _round.pause();
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

class HoleMenuDelegate extends WatchUi.Menu2InputDelegate {
    private var _round as Round;

    function initialize(round as Round) {
        Menu2InputDelegate.initialize();
        _round = round;
    }

    function onSelect(item as MenuItem) as Void {
        _round.goTo(item.getId() as Number);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

class DiscardDelegate extends WatchUi.ConfirmationDelegate {
    private var _round as Round;

    function initialize(round as Round) {
        ConfirmationDelegate.initialize();
        _round = round;
    }

    function onResponse(response as Confirm) as Boolean {
        if (response == WatchUi.CONFIRM_YES) {
            _round.discard();
            System.exit();
        }
        return true;
    }
}
