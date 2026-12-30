import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class GolfApp extends Application.AppBase {
    private var _round as Round;

    function initialize() {
        AppBase.initialize();
        _round = new Round();
    }

    function onStart(state as Dictionary?) as Void {
        _round.open();
    }

    function onStop(state as Dictionary?) as Void {
        _round.close();
    }

    function getInitialView() as [Views] or [Views, InputDelegates] {
        return [new RoundView(_round), new RoundDelegate(_round)];
    }
}
