import Toybox.Lang;
import Toybox.Math;

//! Meldet starke Armbewegungen als möglichen Schwung. Probeschwünge und echte Schläge
//! sehen gleich aus, deshalb ist das nur ein Hinweis und zählt nie selbst.
//! Die Schwellen sind Annahmen. Die Spitzenwerte landen in der Aufzeichnung (Feld
//! "swing_peak"), damit sie sich an echten Runden eichen lassen.
class SwingDetector {
    enum { OFF, FULL, SHORT }

    private const LIMIT_FULL = 5000;   // Tausendstel g
    private const LIMIT_SHORT = 3000;
    private const QUIET_S = 5;         // so lange nach einem Hinweis oder Tastendruck Ruhe

    public var mode as Number = FULL;
    public var peak as Number = 0;     // stärkster Wert der letzten Sekunde
    private var _quiet as Number = 0;

    //! Messwerte einer Sekunde; true bei einem möglichen Schwung
    function feed(x as Array<Number>, y as Array<Number>, z as Array<Number>) as Boolean {
        var max = 0.0f;
        for (var i = 0; i < x.size() && i < y.size() && i < z.size(); i++) {
            var fx = x[i].toFloat();
            var fy = y[i].toFloat();
            var fz = z[i].toFloat();
            var sq = fx * fx + fy * fy + fz * fz;
            if (sq > max) {
                max = sq;
            }
        }
        peak = Math.sqrt(max).toNumber();
        if (_quiet > 0) {
            _quiet--;
            return false;
        }
        if (mode == OFF || peak < (mode == SHORT ? LIMIT_SHORT : LIMIT_FULL)) {
            return false;
        }
        _quiet = QUIET_S;
        return true;
    }

    function hush() as Void {
        _quiet = QUIET_S;
    }
}
