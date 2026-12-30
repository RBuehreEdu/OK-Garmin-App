import Toybox.Lang;
import Toybox.WatchUi;

//! Belegt wie Garmins Laufen: START/STOP startet und hält an, BACK/LAP geht zur nächsten Bahn.
//! UP zählt einen Schlag, DOWN nimmt ihn zurück, beides auch in der Pause.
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
            _round.pause();
            openMenu(_round);
        } else if (_round.state == Round.PAUSED) {
            _round.resume();
        } else {
            return false;
        }
        return done();
    }

    function onNextPage() as Boolean {
        if (_round.state == Round.READY) {
            _round.card.step(-1);
        } else if (_round.state != Round.DONE) {
            _round.removeStroke();
        }
        return done();
    }

    function onPreviousPage() as Boolean {
        if (_round.state == Round.READY) {
            _round.card.step(1);
        } else if (_round.state != Round.DONE) {
            _round.addStroke();
        }
        return done();
    }

    function onBack() as Boolean {
        if (_round.state == Round.READY || _round.state == Round.DONE) {
            return false; // Uhr schließt die App
        }
        if (_round.state == Round.RUNNING) {
            _round.nextHole();
        } else {
            openMenu(_round);
        }
        return done();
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
