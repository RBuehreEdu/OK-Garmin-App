import Toybox.Lang;
import Toybox.Test;

(:test)
function countsPerHole(logger as Logger) as Boolean {
    var c = new Scorecard();
    c.add();
    c.add();
    c.step(1);
    c.add();
    c.step(-2);
    Test.assertEqual(c.hole, 18);
    Test.assert(!c.remove());
    c.step(1);
    Test.assertEqual(c.hole, 1);
    Test.assert(c.remove());
    Test.assertEqual(c.total(), 2);
    Test.assertEqual(c.played(), 2);
    Test.assertEqual(c.text(), "1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0");
    return true;
}

(:test)
function measuresDistance(logger as Logger) as Boolean {
    // 0,001 Grad Breite sind rund 111,2 m, bei 60 Grad Breite ist die Länge halb so weit
    var d = 0.0174532925199433d / 1000;
    var lat = 1.0471975511965976d;
    var north = metersBetween([lat, 0.1d], [lat + d, 0.1d]);
    var east = metersBetween([lat, 0.1d], [lat, 0.1d + d]);
    Test.assert(north > 111.0 && north < 111.4);
    Test.assert(east > 55.4 && east < 55.8);
    return true;
}

(:test)
function swingNeedsForceAndPause(logger as Logger) as Boolean {
    var s = new SwingDetector();
    Test.assert(!s.feed([0, 900], [0, 1200], [1000, 800]));   // Gehen
    Test.assert(s.feed([4000], [4000], [1000]));
    Test.assertEqual(s.peak, 5744);
    Test.assert(!s.feed([4000], [4000], [1000]));             // Nachschwung
    for (var i = 0; i < 4; i++) {
        s.feed([0], [0], [1000]);
    }
    Test.assert(s.feed([4000], [4000], [1000]));
    s.mode = SwingDetector.OFF;
    for (var i = 0; i < 6; i++) {
        Test.assert(!s.feed([4000], [4000], [1000]));
    }
    return true;
}
