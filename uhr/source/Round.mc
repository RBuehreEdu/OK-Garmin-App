import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
import Toybox.Attention;
import Toybox.FitContributor;
import Toybox.Lang;
import Toybox.Position;
import Toybox.Sensor;
import Toybox.System;
import Toybox.WatchUi;

//! Eine Golfrunde: Aufzeichnung, Schläge, GPS und Schwung-Hinweis
class Round {
    enum { READY, RUNNING, PAUSED, DONE }
    enum { GRID, RING }

    private const HINT_MS = 15000;
    private const NOTE_MS = 2000;

    public var state as Number = READY;
    public var card as Scorecard = new Scorecard();
    public var swing as SwingDetector = new SwingDetector();
    public var gps as Number = Position.QUALITY_NOT_AVAILABLE;
    public var saved as Boolean = false;
    public var layout as Number = GRID;

    private var _session as Session?;
    private var _fTotal as Field?;
    private var _fHole as Field?;
    private var _fPeak as Field?;
    private var _fLapHole as Field?;
    private var _fLapStrokes as Field?;
    private var _fSum as Field?;
    private var _fCard as Field?;

    private var _here as Array<Double>?;
    private var _marks as Array<Array<Double>?> = [] as Array<Array<Double>?>; // Orte der Schläge dieser Bahn
    private var _lapHole as Number = 1;  // Bahn der laufenden Lap, in der Pause kann card.hole abweichen
    private var _hintAt as Number?;
    private var _hintPos as Array<Double>?;
    private var _note as ResourceId?;
    private var _noteAt as Number = 0;

    function initialize() {
        var m = Application.Storage.getValue("swing");
        if (m instanceof Number) {
            swing.mode = m;
        }
        var l = Application.Storage.getValue("layout");
        if (l instanceof Number && l == RING) {
            layout = RING;
        }
    }

    function open() as Void {
        Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPosition));
        Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE] as Array<SensorType>);
        try {
            Sensor.registerSensorDataListener(method(:onSensorData), {
                :period => 1,
                :accelerometer => { :enabled => true, :sampleRate => 25 }
            });
        } catch (e instanceof Lang.Exception) {
            // Ohne Beschleunigungssensor läuft alles außer dem Hinweis.
            System.println("Kein Schwung-Hinweis: " + e.getErrorMessage());
        }
    }

    //! Beim Schließen der App. Eine laufende Runde wird gespeichert, nie verworfen.
    function close() as Void {
        if (state == RUNNING || state == PAUSED) {
            finish();
        }
        Sensor.unregisterSensorDataListener();
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosition));
    }

    function start() as Void {
        var s = null as Session?;
        try {
            _lapHole = card.hole;
            s = ActivityRecording.createSession({
                :name => "Golf",
                :sport => Activity.SPORT_GOLF,
                :subSport => Activity.SUB_SPORT_GENERIC
            });
            createFields(s);
            writeFields();
            if (!s.start()) {
                s.discard();
                s = null;
            }
        } catch (e instanceof Lang.Exception) {
            System.println("Start: " + e.getErrorMessage());
            if (s != null) {
                s.discard();
                s = null;
            }
        }
        _session = s;
        if (s == null) {
            note(Rez.Strings.NoRecord);
            return;
        }
        state = RUNNING;
        buzz(1);
    }

    function pause() as Void {
        var s = _session;
        if (s != null && state == RUNNING) {
            s.stop();
            state = PAUSED;
            _hintAt = null;
            buzz(2);
        }
    }

    function resume() as Void {
        var s = _session;
        if (s != null && state == PAUSED) {
            s.start();
            state = RUNNING;
            if (card.hole != _lapHole) {
                newLap(s);
                writeFields();
            }
            buzz(1);
        }
    }

    function finish() as Void {
        var s = _session;
        if (s == null) {
            return;
        }
        writeFields();
        if (s.isRecording()) {
            s.stop();
        }
        saved = s.save();
        _session = null;
        state = DONE;
    }

    function discard() as Void {
        var s = _session;
        if (s != null) {
            if (s.isRecording()) {
                s.stop();
            }
            s.discard();
        }
        _session = null;
        state = DONE;
    }

    function addStroke() as Void {
        // Nach einem Hinweis zählt der Ort des Schwungs, nicht der des Tastendrucks.
        // In der Pause wird nur nachgetragen, dann ist der Ort unbekannt.
        _marks.add(state == PAUSED ? null : hint() && _hintPos != null ? _hintPos : _here);
        card.add();
        _hintAt = null;
        _note = null;
        swing.hush();
        writeFields();
        buzz(1);
    }

    function removeStroke() as Void {
        if (card.remove()) {
            if (_marks.size() > 0) {
                _marks = _marks.slice(0, -1);
            }
            writeFields();
            note(Rez.Strings.Removed);
            buzz(2);
        }
    }

    function nextHole() as Void {
        goTo(card.hole % card.HOLES + 1);
    }

    //! Wechselt die Bahn. Die bisherige wird als Runde (Lap) abgeschlossen.
    function goTo(hole as Number) as Void {
        if (hole == card.hole) {
            return;
        }
        var s = _session;
        card.hole = hole;
        if (s != null && state == RUNNING) {
            newLap(s);
        }
        _marks = [] as Array<Array<Double>?>;
        _hintAt = null;
        writeFields();
        if (state == RUNNING) {
            buzz(1);
        }
    }

    private function newLap(s as Session) as Void {
        s.addLap();
        _lapHole = card.hole;
    }

    function setSwingMode(mode as Number) as Void {
        swing.mode = mode;
        _hintAt = null;
        Application.Storage.setValue("swing", mode);
    }

    function setLayout(value as Number) as Void {
        layout = value;
        Application.Storage.setValue("layout", value);
    }

    //! Meter seit dem letzten Schlag auf dieser Bahn, null ohne Schlag oder GPS
    function fromLast() as Float? {
        var here = _here;
        if (here == null || _marks.size() == 0) {
            return null;
        }
        var mark = _marks[_marks.size() - 1];
        return mark == null ? null : metersBetween(mark, here);
    }

    function hint() as Boolean {
        var at = _hintAt;
        return at != null && System.getTimer() - at < HINT_MS;
    }

    function currentNote() as ResourceId? {
        return System.getTimer() - _noteAt < NOTE_MS ? _note : null;
    }

    function onPosition(info as Position.Info) as Void {
        gps = info.accuracy;
        var p = info.position;
        if (p != null && gps >= Position.QUALITY_POOR) {
            _here = p.toRadians();
        } else {
            _here = null;
        }
    }

    function onSensorData(data as SensorData) as Void {
        var a = data.accelerometerData;
        if (a == null || state != RUNNING) {
            return;
        }
        var hit = swing.feed(a.x, a.y, a.z);
        var f = _fPeak;
        if (f != null) {
            f.setData(swing.peak > 65534 ? 65534 : swing.peak);
        }
        if (hit) {
            _hintAt = System.getTimer();
            _hintPos = _here;
            buzz(2);
            WatchUi.requestUpdate();
        }
    }

    private function createFields(s as Session) as Void {
        _fTotal = s.createField("strokes_total", 0, FitContributor.DATA_TYPE_UINT16,
            { :mesgType => FitContributor.MESG_TYPE_RECORD });
        _fHole = s.createField("hole", 1, FitContributor.DATA_TYPE_UINT8,
            { :mesgType => FitContributor.MESG_TYPE_RECORD });
        _fPeak = s.createField("swing_peak", 2, FitContributor.DATA_TYPE_UINT16,
            { :mesgType => FitContributor.MESG_TYPE_RECORD, :units => "mG" });
        _fLapHole = s.createField("lap_hole", 3, FitContributor.DATA_TYPE_UINT8,
            { :mesgType => FitContributor.MESG_TYPE_LAP });
        _fLapStrokes = s.createField("lap_strokes", 4, FitContributor.DATA_TYPE_UINT8,
            { :mesgType => FitContributor.MESG_TYPE_LAP });
        _fSum = s.createField("strokes", 5, FitContributor.DATA_TYPE_UINT16,
            { :mesgType => FitContributor.MESG_TYPE_SESSION });
        _fCard = s.createField("scorecard", 6, FitContributor.DATA_TYPE_STRING,
            { :mesgType => FitContributor.MESG_TYPE_SESSION, :count => 56 });
        (_fPeak as Field).setData(0);
    }

    private function writeFields() as Void {
        if (_fTotal == null) {
            return;
        }
        var total = card.total();
        (_fTotal as Field).setData(total);
        (_fHole as Field).setData(card.hole);
        (_fLapHole as Field).setData(_lapHole);
        (_fLapStrokes as Field).setData(card.strokes(_lapHole));
        (_fSum as Field).setData(total);
        (_fCard as Field).setData(card.text());
    }

    private function note(id as ResourceId) as Void {
        _note = id;
        _noteAt = System.getTimer();
    }

    private function buzz(times as Number) as Void {
        if (Attention has :vibrate) {
            var p = [new Attention.VibeProfile(75, 150)] as Array<Attention.VibeProfile>;
            if (times > 1) {
                p.add(new Attention.VibeProfile(0, 100));
                p.add(new Attention.VibeProfile(75, 150));
            }
            Attention.vibrate(p);
        }
    }
}
