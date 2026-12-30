import Toybox.Lang;
import Toybox.WatchUi;

//! Tasten: START zählt, UP nimmt zurück, DOWN nächste Bahn, BACK öffnet das Menü
class RoundDelegate extends WatchUi.BehaviorDelegate {
    private var _round as Round;

    function initialize(round as Round) {
        BehaviorDelegate.initialize();
        _round = round;
    }

    function onSelect() as Boolean {
        if (_round.state == Round.READY) {
            _round.start();
        } else if (_round.state == Round.RUNNING) {
            _round.addStroke();
        } else if (_round.state == Round.PAUSED) {
            _round.resume();
        } else {
            return false;
        }
        return done();
    }

    function onNextPage() as Boolean {
        if (_round.state == Round.READY) {
            _round.card.step(1);
        } else if (_round.state == Round.RUNNING) {
            _round.nextHole();
        }
        return done();
    }

    function onPreviousPage() as Boolean {
        if (_round.state == Round.READY) {
            _round.card.step(-1);
        } else if (_round.state == Round.RUNNING) {
            _round.removeStroke();
        }
        return done();
    }

    function onBack() as Boolean {
        if (_round.state == Round.READY || _round.state == Round.DONE) {
            return false; // Uhr schließt die App
        }
        openMenu(_round);
        return true;
    }

    function onMenu() as Boolean {
        if (_round.state != Round.DONE) {
            openMenu(_round);
        }
        return true;
    }

    private function done() as Boolean {
        WatchUi.requestUpdate();
        return true;
    }
}
