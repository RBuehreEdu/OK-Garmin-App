import Toybox.Lang;
import Toybox.Math;

//! Schläge je Bahn. Rechnet ohne Uhr, damit es sich testen lässt.
class Scorecard {
    public const HOLES = 18;
    public var hole as Number = 1;
    private var _strokes as Array<Number>;

    function initialize() {
        _strokes = new Array<Number>[HOLES];
        for (var i = 0; i < HOLES; i++) {
            _strokes[i] = 0;
        }
    }

    function add() as Void {
        if (_strokes[hole - 1] < 99) {
            _strokes[hole - 1] += 1;
        }
    }

    //! false, wenn auf dieser Bahn nichts gezählt ist
    function remove() as Boolean {
        if (_strokes[hole - 1] == 0) {
            return false;
        }
        _strokes[hole - 1] -= 1;
        return true;
    }

    //! Schritt vor oder zurück, nach 18 folgt 1
    function step(by as Number) as Void {
        hole = (hole - 1 + by + HOLES) % HOLES + 1;
    }

    function strokes(h as Number) as Number {
        return _strokes[h - 1];
    }

    function total() as Number {
        var sum = 0;
        for (var i = 0; i < HOLES; i++) {
            sum += _strokes[i];
        }
        return sum;
    }

    function played() as Number {
        var n = 0;
        for (var i = 0; i < HOLES; i++) {
            if (_strokes[i] > 0) {
                n++;
            }
        }
        return n;
    }

    //! "5,4,0,…": eine Zahl je Bahn, 0 = nicht gespielt. Höchstens 53 Zeichen.
    function text() as String {
        var s = "";
        for (var i = 0; i < HOLES; i++) {
            s += (i == 0 ? "" : ",") + _strokes[i].toString();
        }
        return s;
    }
}

//! Entfernung in Metern zwischen zwei Punkten [Breite, Länge] im Bogenmaß
function metersBetween(a as Array<Double>, b as Array<Double>) as Float {
    var x = (b[1] - a[1]) * Math.cos((a[0] + b[0]) / 2);
    var y = b[0] - a[0];
    return (Math.sqrt(x * x + y * y) * 6371000).toFloat();
}
