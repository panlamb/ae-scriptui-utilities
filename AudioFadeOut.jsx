{
    // Audio Fade Out
    // Φτιάχνει fade out στο Audio Levels του/των επιλεγμένου/ων audio layer(s),
    // ώστε να τελειώνει ακριβώς στο τέλος του comp (ή στο out point του layer,
    // αν το layer τελειώνει νωρίτερα). Η καμπύλη υπολογίζεται σε amplitude και
    // μετατρέπεται σε dB με πυκνά linear keyframes, για ομαλό, μουσικό fade.

    function buildAudioFadeUI(thisObj) {
        var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", "Audio Fade Out", undefined, {resizeable: true});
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
        var chkWorkArea = pnlOpts.add("checkbox", undefined, "End at work area end (not comp end)");
        chkWorkArea.value = false;
        var chkClear = pnlOpts.add("checkbox", undefined, "Replace existing keys inside fade range");
        chkClear.value = true;

        var btnApply = win.add("button", undefined, "Apply Fade Out");
        btnApply.preferredSize.height = 30;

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

        function applyFade(comp, layer, duration, curve) {
            var levels = getAudioLevels(layer);
            if (!levels) return "skip";

            var fd = comp.frameDuration;
            var compEnd = chkWorkArea.value ? (comp.workAreaStart + comp.workAreaDuration) : comp.duration;
            var fadeEnd = Math.min(compEnd, layer.outPoint);
            fadeEnd = frameSnap(fadeEnd, fd);
            // Το τελευταίο ορατό frame είναι fadeEnd - fd: εκεί πρέπει να είναι ήδη σιωπή
            var lastFrame = fadeEnd - fd;
            var fadeStart = frameSnap(Math.max(layer.inPoint, lastFrame - duration), fd);
            if (lastFrame - fadeStart < fd) return "short";

            // Βασική στάθμη = ό,τι παίζει ήδη στην αρχή του fade (σέβεται υπάρχοντα keys)
            var base = levels.valueAtTime(fadeStart, false);
            var baseL = base[0], baseR = base[1];

            // Καθάρισμα keys μέσα στο εύρος του fade και μετά από αυτό
            if (chkClear.value) {
                for (var k = levels.numKeys; k >= 1; k--) {
                    var kt = levels.keyTime(k);
                    if (kt >= fadeStart - fd / 2) levels.removeKey(k);
                }
            }

            // Δείγματα
            var times = [];
            if (curve === "lineardb") {
                times = [fadeStart, lastFrame];
            } else {
                var span = lastFrame - fadeStart;
                var n = Math.max(MIN_SAMPLES, Math.ceil(span * SAMPLES_PER_SEC));
                var totalFrames = Math.round(span / fd);
                if (n > totalFrames) n = totalFrames; // όχι πάνω από 1 key ανά frame
                for (var i = 0; i <= n; i++) {
                    var t = frameSnap(fadeStart + span * (i / n), fd);
                    if (times.length === 0 || t > times[times.length - 1] + fd / 2) times.push(t);
                }
                if (times[times.length - 1] < lastFrame - fd / 2) times.push(lastFrame);
            }

            var spanT = times[times.length - 1] - times[0];
            for (var s = 0; s < times.length; s++) {
                var x = (times[s] - times[0]) / spanT;
                var dL, dR;
                if (curve === "lineardb") {
                    dL = baseL + x * (FLOOR_DB - baseL);
                    dR = baseR + x * (FLOOR_DB - baseR);
                } else {
                    var dbOff = gainToDb(gainAt(x, curve));
                    dL = (x >= 1) ? FLOOR_DB : Math.max(FLOOR_DB, baseL + dbOff);
                    dR = (x >= 1) ? FLOOR_DB : Math.max(FLOOR_DB, baseR + dbOff);
                }
                levels.setValueAtTime(times[s], [dL, dR]);
            }

            // Linear interpolation σε όλα τα keys του fade (η καμπύλη είναι ήδη στα δείγματα)
            for (var j = 1; j <= levels.numKeys; j++) {
                if (levels.keyTime(j) >= fadeStart - fd / 2) {
                    levels.setInterpolationTypeAtKey(j, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
                }
            }
            return "ok";
        }

        function run(duration) {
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

            var done = 0, skipped = 0, tooShort = 0;
            app.beginUndoGroup("Audio Fade Out");
            try {
                for (var i = 0; i < layers.length; i++) {
                    var r = applyFade(comp, layers[i], duration, curve);
                    if (r === "ok") done++;
                    else if (r === "short") tooShort++;
                    else skipped++;
                }
            } catch (err) {
                alert("Σφάλμα: " + err.toString());
            } finally {
                app.endUndoGroup();
            }

            var msg = "Faded: " + done + " layer(s), " + duration + "s.";
            if (skipped) msg += "  No audio: " + skipped + ".";
            if (tooShort) msg += "  Too short: " + tooShort + ".";
            statusText.text = msg;
        }

        function setAndRun(sec) { txtDur.text = String(sec); run(sec); }
        btn1.onClick = function () { setAndRun(1); };
        btn2.onClick = function () { setAndRun(2); };
        btn3.onClick = function () { setAndRun(3); };
        btn5.onClick = function () { setAndRun(5); };
        btnApply.onClick = function () { run(parseFloat(txtDur.text.replace(",", "."))); };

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
