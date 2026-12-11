{
    // Audio Fade
    // Φτιάχνει fade in / fade out στο Audio Levels του/των επιλεγμένου/ων audio layer(s).
    // Fade In: ξεκινάει από σιωπή στο πρώτο frame του comp (ή στο in point του layer,
    // αν ξεκινάει αργότερα). Fade Out: τελειώνει σε σιωπή στο τελευταίο frame του comp
    // (ή στο out point του layer, αν τελειώνει νωρίτερα). Η καμπύλη υπολογίζεται σε
    // amplitude και μετατρέπεται σε dB με πυκνά linear keyframes, για ομαλό, μουσικό fade.

    function buildAudioFadeUI(thisObj) {
        var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", "Audio Fade", undefined, {resizeable: true});
        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 8;
        win.margins = 10;

        // --- Duration ---
        var pnlDur = win.add("panel", undefined, "Fade Duration");
        pnlDur.orientation = "column";
        pnlDur.alignChildren = ["fill", "top"];
        pnlDur.spacing = 4;
        pnlDur.margins = 8;

        var rowPresets = pnlDur.add("group");
        rowPresets.orientation = "row";
        rowPresets.spacing = 4;
        var btn1 = rowPresets.add("button", undefined, "1s");
        var btn2 = rowPresets.add("button", undefined, "2s");
        var btn3 = rowPresets.add("button", undefined, "3s");
        var btn5 = rowPresets.add("button", undefined, "5s");
        btn1.preferredSize.width = btn2.preferredSize.width = btn3.preferredSize.width = btn5.preferredSize.width = 40;

        var rowCustom = pnlDur.add("group");
        rowCustom.orientation = "row";
        rowCustom.alignChildren = ["left", "center"];
        rowCustom.add("statictext", undefined, "Seconds:");
        var txtDur = rowCustom.add("edittext", undefined, "2");
        txtDur.characters = 6;

        // --- Curve ---
        var pnlCurve = win.add("panel", undefined, "Curve");
        pnlCurve.orientation = "column";
        pnlCurve.alignChildren = ["left", "top"];
        pnlCurve.spacing = 2;
        pnlCurve.margins = 8;
        var rbExpo   = pnlCurve.add("radiobutton", undefined, "Natural (Exponential) - music / VO");
        var rbScurve = pnlCurve.add("radiobutton", undefined, "Smooth S-Curve - soft tail");
        var rbPower  = pnlCurve.add("radiobutton", undefined, "Equal Power - holds, then drops");
        var rbLinear = pnlCurve.add("radiobutton", undefined, "Linear dB (2 keyframes)");
        rbExpo.value = true;

        // --- Options ---
        var pnlOpts = win.add("panel", undefined, "Options");
        pnlOpts.orientation = "column";
        pnlOpts.alignChildren = ["left", "top"];
        pnlOpts.spacing = 4;
        pnlOpts.margins = 8;
        var chkWorkArea = pnlOpts.add("checkbox", undefined, "Use work area start/end (not comp start/end)");
        chkWorkArea.value = false;
        var chkClear = pnlOpts.add("checkbox", undefined, "Replace existing keys inside fade range");
        chkClear.value = true;

        var rowApply = win.add("group");
        rowApply.orientation = "row";
        rowApply.alignChildren = ["fill", "center"];
        rowApply.spacing = 4;
        var btnIn  = rowApply.add("button", undefined, "Fade In");
        var btnOut = rowApply.add("button", undefined, "Fade Out");
        btnIn.preferredSize.height = btnOut.preferredSize.height = 30;
        var btnBoth = win.add("button", undefined, "Fade In + Out");
        btnBoth.preferredSize.height = 26;

        var statusText = win.add("statictext", undefined, "", {multiline: true});
        statusText.preferredSize.height = 34;

        // Κάτω όριο: -96 dB = πρακτικά σιωπή (noise floor 16-bit)
        var FLOOR_DB = -96;
        // Keyframes ανά δευτερόλεπτο για τις καμπύλες (linear interpolation ανάμεσα)
        var SAMPLES_PER_SEC = 15;
        var MIN_SAMPLES = 8;

        function log10(v) { return Math.log(v) / Math.LN10; }

        // Gain (0..1) για πρόοδο x (0 = αρχή fade, 1 = τέλος)
        function gainAt(x, curve) {
            if (x <= 0) return 1;
            if (x >= 1) return 0;
            switch (curve) {
                // (1-x)^2: σχεδόν γραμμική αντιληπτή ένταση, όπως το Exponential Fade του Premiere
                case "expo":   return Math.pow(1 - x, 2);
                // raised cosine: ήπιο ξεκίνημα και ήπιο τέλος
                case "scurve": return 0.5 * (1 + Math.cos(Math.PI * x));
                // equal power: κρατάει την ένταση και πέφτει απότομα στο τέλος
                case "power":  return Math.cos(x * Math.PI / 2);
            }
            return 1 - x;
        }

        function gainToDb(g) {
            if (g <= 0) return FLOOR_DB;
            var db = 20 * log10(g);
            return (db < FLOOR_DB) ? FLOOR_DB : db;
        }

        function getAudioLevels(layer) {
            try {
                if (!layer.hasAudio) return null;
                var grp = layer.property("ADBE Audio Group");
                if (!grp) return null;
                return grp.property("ADBE Audio Levels");
            } catch (e) { return null; }
        }

        function frameSnap(t, fd) { return Math.round(t / fd) * fd; }

        // Χρόνοι δειγμάτων από t0 έως t1 (frame-snapped, το πολύ 1 key ανά frame)
        function sampleTimes(t0, t1, fd, curve) {
            if (curve === "lineardb") return [t0, t1];
            var span = t1 - t0;
            var totalFrames = Math.round(span / fd);
            var n = Math.min(totalFrames, Math.max(MIN_SAMPLES, Math.ceil(span * SAMPLES_PER_SEC)));
            var times = [];
            for (var i = 0; i <= n; i++) {
                var t = frameSnap(t0 + span * (i / n), fd);
                if (times.length === 0 || t > times[times.length - 1] + fd / 2) times.push(t);
            }
            if (times[times.length - 1] < t1 - fd / 2) times.push(t1);
            return times;
        }

        // dir = "in" | "out"
        function applyFade(comp, layer, duration, curve, dir) {
            var levels = getAudioLevels(layer);
            if (!levels) return "skip";

            var fd = comp.frameDuration;
            var useWA = chkWorkArea.value;
            var rangeStart = useWA ? comp.workAreaStart : 0;
            var rangeEnd = useWA ? (comp.workAreaStart + comp.workAreaDuration) : comp.duration;

            // Πρώτο και τελευταίο ηχητικό frame του layer μέσα στο comp
            var firstFrame = frameSnap(Math.max(layer.inPoint, rangeStart), fd);
            var lastFrame = frameSnap(Math.min(layer.outPoint, rangeEnd), fd) - fd;

            var t0, t1, refT;
            if (dir === "in") {
                t0 = firstFrame;
                t1 = frameSnap(Math.min(firstFrame + duration, lastFrame), fd);
                refT = t1;   // στάθμη-στόχος = ό,τι παίζει στο τέλος του fade in
            } else {
                t1 = lastFrame;
                t0 = frameSnap(Math.max(firstFrame, lastFrame - duration), fd);
                refT = t0;   // στάθμη-αφετηρία = ό,τι παίζει στην αρχή του fade out
            }
            if (t1 - t0 < fd) return "short";

            // Η στάθμη αναφοράς διαβάζεται ΠΡΙΝ σβηστούν keys (σέβεται υπάρχοντα keys)
            var ref = levels.valueAtTime(refT, false);
            var refL = ref[0], refR = ref[1];

            // Καθάρισμα keys: fade in -> ό,τι υπάρχει έως το τέλος του fade,
            // fade out -> ό,τι υπάρχει από την αρχή του fade και μετά
            if (chkClear.value) {
                for (var k = levels.numKeys; k >= 1; k--) {
                    var kt = levels.keyTime(k);
                    if (dir === "in" ? (kt <= t1 + fd / 2) : (kt >= t0 - fd / 2)) levels.removeKey(k);
                }
            }

            var times = sampleTimes(t0, t1, fd, curve);
            var spanT = t1 - t0;
            for (var s = 0; s < times.length; s++) {
                var p = (times[s] - t0) / spanT;          // 0..1 στον χρόνο
                var x = (dir === "in") ? (1 - p) : p;     // 0 = πλήρης στάθμη, 1 = σιωπή
                var dL, dR;
                if (x >= 1) {
                    dL = dR = FLOOR_DB;
                } else if (curve === "lineardb") {
                    dL = refL + x * (FLOOR_DB - refL);
                    dR = refR + x * (FLOOR_DB - refR);
                } else {
                    var dbOff = gainToDb(gainAt(x, curve));
                    dL = Math.max(FLOOR_DB, refL + dbOff);
                    dR = Math.max(FLOOR_DB, refR + dbOff);
                }
                levels.setValueAtTime(times[s], [dL, dR]);
            }

            // Linear interpolation στα keys του fade (η καμπύλη είναι ήδη στα δείγματα)
            for (var j = 1; j <= levels.numKeys; j++) {
                var jt = levels.keyTime(j);
                if (jt >= t0 - fd / 2 && jt <= t1 + fd / 2) {
                    levels.setInterpolationTypeAtKey(j, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
                }
            }
            return "ok";
        }

        // dirs = ["in"], ["out"] ή ["in", "out"]
        function run(dirs) {
            var duration = parseFloat(txtDur.text.replace(",", "."));
            var comp = app.project.activeItem;
            if (!(comp && comp instanceof CompItem)) {
                alert("Ανοίξτε ένα comp και επιλέξτε audio layer.");
                return;
            }
            var layers = comp.selectedLayers;
            if (!layers || layers.length === 0) {
                alert("Επιλέξτε τουλάχιστον ένα audio layer.");
                return;
            }
            if (isNaN(duration) || duration <= 0) {
                alert("Μη έγκυρη διάρκεια fade.");
                return;
            }

            var curve = "expo";
            if (rbScurve.value) curve = "scurve";
            else if (rbPower.value) curve = "power";
            else if (rbLinear.value) curve = "lineardb";

            var label = (dirs.length === 2) ? "Fade In + Out" : (dirs[0] === "in" ? "Fade In" : "Fade Out");
            var done = 0, skipped = 0, tooShort = 0;
            app.beginUndoGroup("Audio " + label);
            try {
                for (var i = 0; i < layers.length; i++) {
                    var res = "ok";
                    for (var d = 0; d < dirs.length; d++) {
                        var r = applyFade(comp, layers[i], duration, curve, dirs[d]);
                        if (r !== "ok") res = r;
                    }
                    if (res === "ok") done++;
                    else if (res === "short") tooShort++;
                    else skipped++;
                }
            } catch (err) {
                alert("Σφάλμα: " + err.toString());
            } finally {
                app.endUndoGroup();
            }

            var msg = label + ": " + done + " layer(s), " + duration + "s.";
            if (skipped) msg += "  No audio: " + skipped + ".";
            if (tooShort) msg += "  Too short: " + tooShort + ".";
            statusText.text = msg;
        }

        // Τα preset κουμπιά ορίζουν μόνο τη διάρκεια
        btn1.onClick = function () { txtDur.text = "1"; };
        btn2.onClick = function () { txtDur.text = "2"; };
        btn3.onClick = function () { txtDur.text = "3"; };
        btn5.onClick = function () { txtDur.text = "5"; };
        btnIn.onClick   = function () { run(["in"]); };
        btnOut.onClick  = function () { run(["out"]); };
        btnBoth.onClick = function () { run(["in", "out"]); };

        win.onResizing = win.onResize = function () { this.layout.resize(); };
        win.layout.layout(true);
        return win;
    }

    var myPanel = buildAudioFadeUI(this);
    if (myPanel instanceof Window) {
        myPanel.center();
        myPanel.show();
    }
}
