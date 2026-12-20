// SmartProxyAnalyzer v1.8 · After Effects ScriptUI panel (dockable)
// 1.0 to 1.8: 14 Dec 2026 · Panos Lambrakis · panlamb.github.io/portfolio/tools/
// 1.1: Media Encoder was never found (canQueueInAME read before queueing); now tried after queueing.
// 1.2: background render with aerender instead of Media Encoder (AME ignored ProRes and our file names);
//      Render Queue check and linking run by themselves (two buttons removed).
// 1.3: proxy files also listed in a "_Proxies" folder of the Project panel (kept up to date by the panel);
//      comps with proxy ON and the layers that use them take the Fuchsia label, own labels back when OFF.
// 1.4: AE froze ("Not Responding") when the background render started: system.callSystem waited for aerender.
//      Now launched through a .vbs with File.execute() (returns at once); a job that never starts is reported.
// 1.5: aerender reported the project copy missing: the launcher makes and checks the copy itself, logs its steps.
// 1.6: the copy was there: aerender refuses paths with double spaces. Proxy folders use the project name with
//      single spaces; the project copy goes to a path aerender can open; unsafe paths fall back to an AE render.
// 1.7: Windows launcher is one .vbs (no .bat): waits for aerender, keeps its console output and exit code.
// 1.8: aerender 27 returns before its After Effects has opened the copy: the launcher waits for those processes.
//
// Finds the heaviest comps of a project, renders them to Apple ProRes 4444 (with alpha) and sets the
// result as the comp's proxy. Knows when a proxy is out of date (fingerprint of everything that changes
// the picture), renders in the background (aerender) and switches proxies on by itself, checks the final render,
// toggles, relinks and cleans proxy files.
//
// Built from scratch for large projects: every long job runs in slices of ~150 ms through
// app.scheduleTask (After Effects stays responsive), with progress, Stop and Esc.
//   1. Quick pass: cheap facts per layer -> Heaviness Score + one index (used in / covered / collapsed).
//   2. Deep reads (keys, values, expressions) only for comps that have a proxy or are about to render.
//
// Install: copy to After Effects/Scripts/ScriptUI Panels/, restart AE, open from the Window menu.
// Free to use. No resale, no re-upload. Bug reports: panos.lambrakis@gmail.com
// ES3 only (ExtendScript): no let/const, arrows, Array.indexOf/forEach, JSON, String.trim.

(function SmartProxyAnalyzer(thisObj) {
    var VERSION = "1.8";
    var NAME = "SmartProxyAnalyzer";
    var TITLE = NAME + " v" + VERSION;
    var SECTION = "SmartProxyAnalyzer";
    var SLICE_MS = 150;                 // longest time one slice may keep After Effects busy
    var STABLE_MS = 30000;              // a non-QuickTime render counts as finished when unchanged this long
    var POLL_MS = 5000;                 // how often finished background renders and the Render Queue are checked
    var TICK = "$.global.__SmartProxyAnalyzer_tick()";
    var POLL = "$.global.__SmartProxyAnalyzer_poll()";
    var RX_VIDEO = /\.(mov|mp4|mxf|avi|m4v)$/i;
    var RX_FP = /_fp([0-9a-f]{16})/i;
    var HIGH = 150, MEDIUM = 50;         // Heaviness Score thresholds (about "simple 1080p layers")

    // ------------------------------------------------------------------ small helpers (ES3)
    function nowMs() { return new Date().getTime(); }
    function trimStr(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
    function inArr(a, v) { for (var i = 0; i < a.length; i++) { if (a[i] === v) return true; } return false; }
    function errText(e) { return (e && e.toString ? e.toString() : String(e)) + (e && e.line ? " (line " + e.line + ")" : ""); }
    function lc(p) { return String(p).toLowerCase().replace(/\\/g, "/"); }
    function pad(n, w) { var s = String(n); while (s.length < w) s = "0" + s; return s; }
    function fmtSize(b) {
        if (b === undefined || b === null || b < 0) return "";
        if (b >= 1073741824) return (Math.round(b / 107374182.4) / 10) + " GB";
        if (b >= 1048576) return (Math.round(b / 104857.6) / 10) + " MB";
        if (b >= 1024) return Math.round(b / 1024) + " KB";
        return b + " B";
    }
    function fileName(f) { try { return decodeURI(f.name); } catch (e) { return String(f.name); } }
    function safeName(s) {
        var t = String(s).replace(/[^A-Za-z0-9_\-]+/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
        if (t.length > 40) t = t.substring(0, 40);
        return t === "" ? "comp" : t;
    }
    function stamp() {
        var d = new Date();
        return d.getFullYear() + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2) + "-" + pad(d.getHours(), 2) +
               pad(d.getMinutes(), 2) + pad(d.getSeconds(), 2) + pad(d.getMilliseconds(), 3);
    }
    function getSet(key, def) {
        try { if (app.settings.haveSetting(SECTION, key)) return app.settings.getSetting(SECTION, key); } catch (e) {}
        return def;
    }
    function putSet(key, val) { try { app.settings.saveSetting(SECTION, key, String(val)); } catch (e) {} }
    function projectKey() {
        try { var f = app.project.file; return f ? f.fsName : "(unsaved)"; } catch (e) { return "(none)"; }
    }
    function projectBase() {
        var f = null;
        try { f = app.project.file; } catch (e) {}
        if (!f) return "Untitled Project";
        return fileName(f).replace(/\.aepx?$/i, "").replace(/[\\\/:*?"<>|]/g, "_");
    }
    function escPressed() {
        try { return ScriptUI.environment.keyboardState.keyName === "Escape"; } catch (e) { return false; }
    }
    function canWriteFiles() {
        var sections = ["Main Pref Section", "Main Pref Section v2"];
        for (var i = 0; i < sections.length; i++) {
            try { return app.preferences.getPrefAsLong(sections[i], "Pref_SCRIPTING_FILE_NETWORK_SECURITY") === 1; } catch (e) {}
        }
        return true; // unknown: try, and report a clear error if writing fails
    }
    var WRITE_MSG = "After Effects does not let scripts write files.\n\nTurn on: Edit > Preferences > Scripting & Expressions " +
                    "(macOS: After Effects > Settings > Scripting & Expressions) > \"Allow Scripts to Write Files and Access Network\", " +
                    "then try again.";
    function itemById(id) {
        var it = null;
        try { it = app.project.itemByID(id); } catch (e) { it = null; }
        if (it) return it;
        var r = S.byId[id];
        if (r) { try { if (r.comp.id === id) return r.comp; } catch (e2) {} }
        return null;
    }

    // ------------------------------------------------------------------ state: rows + the one index
    var S = {
        rows: [], byId: {}, byName: {}, parentsOf: {}, childrenOf: {}, inUse: {},
        footage: {}, proj: "", scanned: false, lastTiming: ""
    };
    function resetIndex() {
        S.rows = []; S.byId = {}; S.byName = {}; S.parentsOf = {}; S.childrenOf = {}; S.inUse = {}; S.footage = {};
        S.proj = projectKey(); S.scanned = false;
    }
    function addInUse(path) { if (!path) return; var k = lc(path); S.inUse[k] = (S.inUse[k] || 0) + 1; }
    function dropInUse(path) { if (!path) return; var k = lc(path); if (S.inUse[k]) S.inUse[k]--; }
    function proxyActive(r) { return r.hasProxy && r.proxyOn && !r.missing; }
    function isPrecomp(r) { var p = S.parentsOf[r.id]; return !!(p && p.length); }

    // ------------------------------------------------------------------ pending background renders (app.settings)
    // One line per render: project \t compId \t output \t old proxy \t last size \t time of last size change
    //                     \t "done" marker \t log \t script of its background job
    function loadPending() {
        var out = [], raw = getSet("pending", "");
        if (!raw) return out;
        var lines = raw.split("\n");
        for (var i = 0; i < lines.length; i++) {
            var f = lines[i].split("\t");
            if (f.length < 6) continue;
            out.push({ proj: f[0], id: parseInt(f[1], 10), out: f[2], old: f[3], size: parseFloat(f[4]), t: parseFloat(f[5]),
                       done: f[6] || "", log: f[7] || "", script: f[8] || "" });
        }
        return out;
    }
    function savePending(list) {
        var lines = [];
        for (var i = 0; i < list.length; i++) {
            var e = list[i];
            lines.push([e.proj, e.id, e.out, e.old || "", e.size, e.t, e.done || "", e.log || "", e.script || ""].join("\t"));
        }
        putSet("pending", lines.join("\n"));
    }
    function pendingFor(id) {
        var p = loadPending(), k = projectKey();
        for (var i = 0; i < p.length; i++) { if (p[i].proj === k && p[i].id === id) return p[i]; }
        return null;
    }

    // ------------------------------------------------------------------ storage
    function ensureFolder(f) {
        if (!f) return false;
        if (f.exists) return true;
        if (f.parent && !f.parent.exists) { if (!ensureFolder(f.parent)) return false; }
        try { return f.create(); } catch (e) { return false; }
    }
    // Folder name for the proxies of this project. 1.6: runs of spaces become one space, because aerender reports
    // "Project file ... doesn't exist" for any path with a double space (After Effects itself opens it fine).
    function folderBase() { return String(projectBase()).replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") || "Untitled Project"; }
    // A path aerender can open: no double spaces, plain ASCII, none of the characters cmd.exe treats specially.
    function canWriteIn(dirF) {
        var t = new File(dirF.fsName + "/_spa_write_test.txt");
        try { if (!t.open("w")) return false; t.write("x"); t.close(); t.remove(); return true; } catch (e) { try { t.close(); } catch (e2) {} return false; }
    }
    function aerenderSafe(p) { return !/\s\s/.test(p) && /^[\x20-\x7e]*$/.test(p) && !/[%!^&|<>"]/.test(p); }
    function projectProxyFolder() {
        var f = null;
        try { f = app.project.file; } catch (e) {}
        if (!f) return null;
        return new Folder(f.parent.fsName + "/_AE_Proxies/" + folderBase());
    }
    function customRoot() { var p = trimStr(getSet("customPath", "")); return p === "" ? null : new Folder(p); }
    function storageMode() { return getSet("storage", "project") === "custom" ? "custom" : "project"; }
    // The folder in use right now, without asking anything (null if it cannot be known).
    function currentFolder() {
        if (storageMode() === "custom") {
            var root = customRoot();
            if (root && root.exists) return new Folder(root.fsName + "/" + folderBase());
            return null;
        }
        return projectProxyFolder();
    }
    function knownFolders() {
        var list = [], a = projectProxyFolder(), root = customRoot();
        if (a) list.push(a);
        if (root && root.exists) list.push(new Folder(root.fsName + "/" + folderBase()));
        // proxies made before 1.6 may sit in folders named with the exact project name
        if (folderBase() !== projectBase()) {
            try { if (app.project.file) list.push(new Folder(app.project.file.parent.fsName + "/_AE_Proxies/" + projectBase())); } catch (e) {}
            if (root && root.exists) list.push(new Folder(root.fsName + "/" + projectBase()));
        }
        return list;
    }
    function insideProxyFolders(path) {
        var p = lc(path), fl = knownFolders();
        for (var i = 0; i < fl.length; i++) { if (p.indexOf(lc(fl[i].fsName) + "/") === 0) return true; }
        return false;
    }
    // Asks only what it must. quick = true: a missing drive falls back to the project folder silently (note added).
    function resolveFolder(quick, notes) {
        var pf = null;
        if (!app.project.file) {
            if (!confirm("The project has never been saved.\n\nProxies are stored next to the .aep (or named after it), " +
                         "so it needs a name and a place. Save it now?", false, TITLE)) return null;
            var saved = false;
            try { saved = app.project.saveWithDialog(); } catch (e) { saved = false; }
            if (!saved || !app.project.file) return null;
        }
        pf = projectProxyFolder();
        var folder = pf;
        if (storageMode() === "custom") {
            var root = customRoot();
            if (root && root.exists) {
                folder = new Folder(root.fsName + "/" + folderBase());
            } else {
                var where = root ? root.fsName : "(no folder chosen)";
                if (quick) {
                    notes.push("The custom proxy folder is not reachable (" + where + "). Proxies went to the project folder: " + pf.fsName);
                } else if (!confirm("The custom proxy folder is not reachable:\n" + where + "\n\nThe drive may be disconnected or the folder moved.\n\n" +
                                    "Use the project folder for this run?\n" + pf.fsName, false, TITLE)) {
                    return null;
                } else {
                    notes.push("Custom folder not reachable: this run used the project folder.");
                }
            }
        }
        if (!ensureFolder(folder)) {
            alert("Could not create the proxy folder:\n" + folder.fsName + "\n\nCheck that the drive is writable" +
                  (canWriteFiles() ? "." : " and:\n" + WRITE_MSG), TITLE);
            return null;
        }
        return folder;
    }

    // ------------------------------------------------------------------ sliced runner (never freeze After Effects)
    // A task has step() (small, bounded work; returns true when finished), progress() (0..1) and label().
    var RUN = null;
    var UI = {};

    function Progress(title) {
        var w = new Window("palette", TITLE + " · " + title, undefined, { closeButton: false });
        w.orientation = "column";
        w.alignChildren = ["fill", "top"];
        w.margins = 12;
        w.spacing = 8;
        var t = w.add("statictext", undefined, "Starting...", { truncate: "middle" });
        t.preferredSize.width = 380;
        var bar = w.add("progressbar", undefined, 0, 1000);
        bar.preferredSize.width = 380;
        var row = w.add("group");
        row.alignment = ["fill", "center"];
        var hint = row.add("statictext", undefined, "Esc or Stop to cancel. After Effects stays usable.");
        hint.alignment = ["fill", "center"];
        var b = row.add("button", undefined, "Stop");
        b.alignment = ["right", "center"];
        var self = this;
        this.stopped = false;
        b.onClick = function () { self.stopped = true; t.text = "Stopping..."; };
        w.show();
        this.update = function (frac, text) {
            bar.value = Math.max(0, Math.min(1000, Math.round(frac * 1000)));
            if (text !== undefined && !self.stopped) t.text = text;
            try { w.update(); } catch (e) {}
        };
        this.close = function () { try { w.close(); } catch (e) {} };
    }

    function startRun(title, task, onDone) {
        if (RUN) { setStatus("Busy: \"" + RUN.title + "\" is running. Wait, or press Stop."); return false; }
        RUN = { title: title, task: task, onDone: onDone, proj: projectKey(), errors: 0, lastErr: "",
                t0: nowMs(), slices: 0, longest: 0, busy: 0, failSteps: 0 };
        try { RUN.prog = new Progress(title); } catch (e) { RUN.prog = { stopped: false, update: function () {}, close: function () {} }; }
        setBusy(true);
        scheduleTick();
        return true;
    }
    var syncLoop = false;
    function scheduleTick() {
        if (syncLoop) return;
        var ok = false;
        try { app.scheduleTask(TICK, 10, false); ok = true; } catch (e) { ok = false; }
        if (!ok) { // very old After Effects: run here, the progress window still refreshes every slice
            syncLoop = true;
            while (RUN) $.global.__SmartProxyAnalyzer_tick();
            syncLoop = false;
        }
    }
    function finishRun(completed, why) {
        var r = RUN;
        RUN = null;
        if (!r) return;
        r.prog.close();
        setBusy(false);
        var secs = Math.round((nowMs() - r.t0) / 100) / 10;
        S.lastTiming = r.title + ": " + secs + " s, " + r.slices + " steps, longest " + r.longest + " ms" +
                       (r.errors ? ", " + r.errors + " skipped (" + r.lastErr + ")" : "");
        if (!completed) {
            var undone = false;
            if (r.task.cancel) { try { r.task.cancel(); undone = true; } catch (eC) {} }
            setStatus("\"" + r.title + "\" " + (why || "stopped") + "." + (undone ? " Its Render Queue items were removed." : "") + " " + S.lastTiming);
            return;
        }
        setStatus(S.lastTiming);
        if (r.onDone) {
            try { r.onDone(r); } catch (e) { alert("Error after \"" + r.title + "\":\n" + errText(e), TITLE); }
        }
    }
    $.global.__SmartProxyAnalyzer_tick = function () {
        var r = RUN;
        if (!r) return;
        var t0 = nowMs(), done = false;
        r.slices++;
        if (r.finishing) { finishRun(true); return; } // onDone gets a tick of its own
        if (projectKey() !== r.proj) { finishRun(false, "ended: another project was opened"); return; }
        if (r.prog.stopped || escPressed()) { finishRun(false, "stopped"); return; }
        while (nowMs() - t0 < SLICE_MS) {
            var d = false;
            try { d = r.task.step(); r.failSteps = 0; } catch (e) {
                r.errors++; r.lastErr = errText(e); r.failSteps++;
                if (r.failSteps > 200) { finishRun(false, "ended after repeated errors: " + r.lastErr); return; }
            }
            if (d) { done = true; break; }
        }
        var dt = nowMs() - t0;
        r.busy += dt;
        if (dt > r.longest) r.longest = dt;
        if (done) { r.finishing = true; scheduleTick(); return; }
        try { r.prog.update(r.task.progress(), r.task.label()); } catch (e2) {}
        scheduleTick();
    };

    // ------------------------------------------------------------------ quick pass: cheap facts -> score + index
    // Effect weights by matchName keyword (lower case). Anything not listed counts 2.
    var FX_WEIGHTS = [
        ["3darray", 20], ["element", 20], ["particular", 15], ["warp stabilizer", 15], ["warpstab", 15], ["roto", 15],
        ["tc form", 12], ["plexus", 12], ["pixel motion blur", 12], ["timewarp", 12], ["remove grain", 12], ["noise reduction", 12],
        ["denoise", 12], ["shatter", 10], ["camera lens blur", 10], ["lens blur", 10], ["opticalflares", 10], ["optical flares", 10],
        ["reelsmart", 10], ["rsmb", 10], ["deep glow", 10], ["pedg", 10], ["tc mir", 10], ["stardust", 12], ["trapcode", 10],
        ["particle", 8], ["echo", 8], ["caustics", 8], ["sapphire", 8], ["looks", 8], ["card dance", 6],
        ["radial blur", 6], ["keylight", 6], ["glow", 4], ["turbulent", 4], ["fractal", 4], ["displacement", 3],
        ["directional blur", 3], ["gaussian blur", 2], ["fast box blur", 2]
    ];
    function fxWeight(mn) {
        var m = String(mn).toLowerCase();
        for (var i = 0; i < FX_WEIGHTS.length; i++) { if (m.indexOf(FX_WEIGHTS[i][0]) >= 0) return FX_WEIGHTS[i][1]; }
        if (m.indexOf("s_") === 0) return 6; // Boris FX Sapphire (S_Glow, S_Blur...)
        return 2;
    }
    function fxShort(mn) { return String(mn).replace(/^(ADBE|APC|CC|tc|VIDEOCOPILOT|PEDG)\s*/i, ""); }
    var RENDERERS = { "ADBE Ernst": ["Cinema 4D", 2.0], "ADBE Calder": ["Advanced 3D", 1.6], "ADBE Picasso": ["Ray-traced 3D", 2.5] };

    function newRow(comp) {
        var r = { id: comp.id, comp: comp, name: comp.name, w: comp.width, h: comp.height, fps: comp.frameRate,
                  nLayers: comp.numLayers, renderer: "", rendMult: 1, compMB: false,
                  own: 0, score: 0, weight: "Low", nested: 0, fx: 0, heavyFx: [], n3d: 0, lights: 0, shadows: 0,
                  dof: 0, mb: 0, adj: 0, mattes: 0, f4k: 0,
                  hasProxy: false, proxyPath: "", proxyOn: false, missing: false, fpName: "", size: -1,
                  fpState: "", untraced: [], collapsedIn: [], covered: false, pending: false };
        try { var rn = comp.renderer; if (RENDERERS[rn]) { r.renderer = RENDERERS[rn][0]; r.rendMult = RENDERERS[rn][1]; } } catch (e) {}
        try { r.compMB = comp.motionBlur; } catch (e2) {}
        readProxyFacts(r);
        return r;
    }
    function readProxyFacts(r) {
        r.hasProxy = false; r.proxyPath = ""; r.missing = false; r.fpName = ""; r.size = -1; r.proxyOn = false;
        var ps = null;
        try { ps = r.comp.proxySource; } catch (e) { ps = null; }
        if (!ps) return;
        var f = null;
        try { f = ps.file; } catch (e2) { f = null; }
        if (!f) return;
        r.hasProxy = true;
        r.proxyPath = f.fsName;
        try { r.proxyOn = r.comp.useProxy; } catch (e3) {}
        r.missing = !f.exists;
        if (!r.missing) { try { r.size = f.length; } catch (e4) {} }
        var m = RX_FP.exec(fileName(f));
        r.fpName = m ? m[1].toLowerCase() : "";
    }
    function footageFacts(it) {
        var o = { w: 0, h: 0, path: "" };
        try { o.w = it.width; o.h = it.height; } catch (e) {}
        try { var ms = it.mainSource; if (ms && ms.file) o.path = ms.file.fsName; } catch (e2) {}
        return o;
    }
    function scanLayer(r, L, idx) {
        var src = null;
        try { src = L.source; } catch (e) { src = null; }
        if (src && (src instanceof CompItem)) {
            var col = false;
            try { col = L.collapseTransformation; } catch (e1) {}
            if (!S.parentsOf[src.id]) S.parentsOf[src.id] = [];
            S.parentsOf[src.id].push({ pid: r.id, collapse: col, lidx: idx });
            if (!S.childrenOf[r.id]) S.childrenOf[r.id] = [];
            S.childrenOf[r.id].push(src.id);
            r.nested++;
        }
        var on = true;
        try { on = L.enabled && !L.guideLayer; } catch (e2) {}
        if (!on) return;
        var w = 1, fxMult = 1;
        if (L instanceof LightLayer) {
            r.lights++; w += 2;
            try { if (L.property("ADBE Light Options Group").property("ADBE Light Casts Shadows").value) { r.shadows++; w += 6; } } catch (e3) {}
        } else if (L instanceof CameraLayer) {
            w = 0.2;
            try { if (L.property("ADBE Camera Options Group").property("ADBE Camera Depth of Field").value) { r.dof++; w += 6; } } catch (e4) {}
        } else {
            try { if (L.threeDLayer) { r.n3d++; w += 1; } } catch (e5) {}
            try { if (L.adjustmentLayer) { r.adj++; w += 2; fxMult = 1.5; } } catch (e6) {}
            if (r.compMB) { try { if (L.motionBlur) { r.mb++; w += 2; } } catch (e7) {} }
            try { if (L.trackMatteType !== TrackMatteType.NO_TRACK_MATTE) { r.mattes++; w += 1.5; } } catch (e8) {}
            if (src && (src instanceof FootageItem)) {
                var fk = S.footage[src.id];
                if (!fk) { fk = footageFacts(src); S.footage[src.id] = fk; }
                var big = Math.max(fk.w, fk.h);
                if (big >= 5700) { r.f4k++; w += 6; } else if (big >= 3800) { r.f4k++; w += 4; }
            }
            var fxOn = true;
            try { fxOn = L.effectsActive; } catch (e9) {}
            var fxg = null;
            if (fxOn) { try { fxg = L.property("ADBE Effect Parade"); } catch (e10) {} }
            if (fxg) {
                var n = fxg.numProperties;
                for (var k = 1; k <= n; k++) {
                    var mn = "";
                    try { mn = fxg.property(k).matchName; } catch (e11) { continue; }
                    var fw = fxWeight(mn);
                    r.fx++;
                    w += fw * fxMult;
                    if (fw >= 8 && r.heavyFx.length < 4 && !inArr(r.heavyFx, fxShort(mn))) r.heavyFx.push(fxShort(mn));
                }
            }
        }
        r.own += w;
    }
    function scoreAll() {
        var memo = {}, onStack = {};
        function visit(id) {
            if (memo[id] !== undefined) return memo[id];
            var r = S.byId[id];
            if (!r) return 0;
            if (onStack[id]) return 0;
            onStack[id] = true;
            var res = Math.pow(Math.max(1, r.w * r.h) / 2073600, 0.8);
            var fpsF = Math.max(0.5, Math.min(2.5, (r.fps || 25) / 30));
            var total = r.own * res * fpsF * r.rendMult;
            var ch = S.childrenOf[id] || [];
            for (var i = 0; i < ch.length; i++) {
                var c = S.byId[ch[i]];
                if (!c) continue;
                total += proxyActive(c) ? 2 : visit(ch[i]) * 0.5;
            }
            onStack[id] = false;
            memo[id] = total;
            return total;
        }
        for (var i = 0; i < S.rows.length; i++) {
            var r = S.rows[i];
            r.score = Math.round(visit(r.id));
            r.weight = r.score >= HIGH ? "High" : (r.score >= MEDIUM ? "Medium" : "Low");
        }
    }
    function computeCovered() {
        var i, r;
        for (i = 0; i < S.rows.length; i++) S.rows[i].covered = false;
        for (i = 0; i < S.rows.length; i++) {
            r = S.rows[i];
            if (!proxyActive(r)) continue;
            var stack = (S.childrenOf[r.id] || []).slice(0), seen = {};
            while (stack.length) {
                var id = stack.pop();
                if (seen[id]) continue;
                seen[id] = true;
                var c = S.byId[id];
                if (c) c.covered = true;
                var ch = S.childrenOf[id] || [];
                for (var j = 0; j < ch.length; j++) stack.push(ch[j]);
            }
        }
    }
    function computeCollapsed() {
        for (var i = 0; i < S.rows.length; i++) {
            var r = S.rows[i], p = S.parentsOf[r.id] || [];
            r.collapsedIn = [];
            for (var j = 0; j < p.length; j++) {
                if (!p[j].collapse) continue;
                var pr = S.byId[p[j].pid];
                var nm = pr ? pr.name : String(p[j].pid);
                if (!inArr(r.collapsedIn, nm)) r.collapsedIn.push(nm);
            }
        }
    }
    function markPending() {
        var p = loadPending(), k = projectKey(), ids = {};
        for (var i = 0; i < p.length; i++) { if (p[i].proj === k) ids[p[i].id] = true; }
        for (var j = 0; j < S.rows.length; j++) S.rows[j].pending = !!ids[S.rows[j].id];
    }
    function sortRows() { S.rows.sort(function (a, b) { return b.score - a.score || (a.name < b.name ? -1 : 1); }); }

    // Phase A: every project item (comps -> rows, footage -> facts, files in use). Phase B: layers of each comp.
    function ScanTask() {
        resetIndex();
        this.n = app.project.numItems;
        this.i = 1;
        this.phase = "items";
        this.ci = 0;
        this.li = 1;
        this.cur = null;
        this.layerTotal = 0;
        this.layerDone = 0;
        PF_CACHE = null; PF_NONE = true; // the items pass below finds the "_Proxies" folder, if there is one
    }
    ScanTask.prototype.step = function () {
        if (this.phase === "items") {
            if (this.i > this.n) { this.phase = "layers"; return false; }
            var it = app.project.item(this.i++);
            if (it instanceof CompItem) {
                var r = newRow(it);
                S.rows.push(r); S.byId[r.id] = r;
                if (!S.byName[r.name]) S.byName[r.name] = [];
                S.byName[r.name].push(r);
                this.layerTotal += r.nLayers;
                if (r.hasProxy) addInUse(r.proxyPath);
            } else if (it instanceof FootageItem) {
                var fk = footageFacts(it);
                S.footage[it.id] = fk;
                if (!isRefItem(it)) addInUse(fk.path); // the "_Proxies" reference copies do not count as use
                try { var ps = it.proxySource; if (ps && ps.file) addInUse(ps.file.fsName); } catch (e) {}
            } else if ((it instanceof FolderItem) && !PF_CACHE && it.name === FOLDER_NAME) {
                try { if (it.parentFolder.id === app.project.rootFolder.id) { PF_CACHE = it; PF_NONE = false; putSet("pfolder", projectKey() + "\t" + it.id); } } catch (eF) {}
            }
            return false;
        }
        if (this.phase === "layers") {
            if (!this.cur) {
                if (this.ci >= S.rows.length) { this.phase = "done"; return false; }
                this.cur = S.rows[this.ci++];
                this.li = 1;
                return false;
            }
            if (this.li > this.cur.nLayers) { this.cur = null; return false; }
            var L = this.cur.comp.layer(this.li++);
            this.layerDone++;
            scanLayer(this.cur, L, this.li - 1);
            return false;
        }
        if (this.phase === "done") {
            scoreAll(); computeCovered(); computeCollapsed(); markPending(); sortRows();
            this.marks = new MarksTask(S.rows, true);
            this.phase = "marks";
            return false;
        }
        if (!this.marks.step()) return false;
        S.scanned = true;
        return true;
    };
    ScanTask.prototype.progress = function () {
        if (this.phase === "items") return 0.1 * (this.i / Math.max(1, this.n));
        if (this.phase === "marks") return 0.97 + 0.03 * this.marks.progress();
        return 0.1 + 0.87 * (this.layerDone / Math.max(1, this.layerTotal));
    };
    ScanTask.prototype.label = function () {
        if (this.phase === "items") return "Reading project items " + Math.min(this.i, this.n) + " / " + this.n;
        if (this.phase === "marks") return this.marks.label();
        return "Scanning layers " + this.layerDone + " / " + this.layerTotal + (this.cur ? "  ·  " + this.cur.name : "");
    };

    // Files used by the project (footage + proxies), fresh, for Clean and for deleting an old proxy.
    function InUseTask() { S.inUse = {}; this.n = app.project.numItems; this.i = 1; }
    InUseTask.prototype.step = function () {
        if (this.i > this.n) return true;
        var it = app.project.item(this.i++);
        if ((it instanceof FootageItem) && !isRefItem(it)) {
            try { var ms = it.mainSource; if (ms && ms.file) addInUse(ms.file.fsName); } catch (e) {}
        }
        if ((it instanceof FootageItem) || (it instanceof CompItem)) {
            try { var ps = it.proxySource; if (ps && ps.file) addInUse(ps.file.fsName); } catch (e2) {}
        }
        return false;
    };
    InUseTask.prototype.progress = function () { return this.i / Math.max(1, this.n); };
    InUseTask.prototype.label = function () { return "Checking files in use " + Math.min(this.i, this.n) + " / " + this.n; };

    // Runs several tasks one after the other inside one progress window.
    function ChainTask(tasks) { this.tasks = tasks; this.k = 0; }
    ChainTask.prototype.step = function () {
        if (this.k >= this.tasks.length) return true;
        if (this.tasks[this.k].step()) this.k++;
        return this.k >= this.tasks.length;
    };
    ChainTask.prototype.progress = function () {
        if (this.k >= this.tasks.length) return 1;
        return (this.k + this.tasks[this.k].progress()) / this.tasks.length;
    };
    ChainTask.prototype.label = function () {
        return this.k < this.tasks.length ? this.tasks[this.k].label() : "Done";
    };

    // ------------------------------------------------------------------ deep reads: fingerprint (stale detection)
    function Hasher() { this.a = 0x811c9dc5; this.b = 5381; }
    Hasher.prototype.add = function (v) {
        var s = String(v), a = this.a, b = this.b, c;
        for (var i = 0; i <= s.length; i++) {
            c = i < s.length ? s.charCodeAt(i) : 124; // "|" closes every value
            a ^= c;
            a = (a + (a << 1) + (a << 4) + (a << 7) + (a << 8) + (a << 24)) >>> 0;
            b = (((b << 5) + b) + c) | 0;
        }
        this.a = a; this.b = b;
    };
    Hasher.prototype.hex = function () {
        function h8(x) { var s = (x >>> 0).toString(16); while (s.length < 8) s = "0" + s; return s; }
        return h8(this.a) + h8(this.b);
    };
    function num(v) { return String(Math.round(v * 10000) / 10000); }
    var TD_KEYS = ["text", "font", "fontSize", "fillColor", "strokeColor", "applyFill", "applyStroke", "strokeWidth",
                   "strokeOverFill", "tracking", "leading", "justification", "allCaps", "smallCaps", "fauxBold",
                   "fauxItalic", "baselineShift", "horizontalScale", "verticalScale", "boxText", "boxTextSize"];
    function valStr(v) {
        if (v === null || v === undefined) return "n";
        var t = typeof v;
        if (t === "number") return num(v);
        if (t === "boolean") return v ? "1" : "0";
        if (t === "string") return v;
        if (v instanceof Array) {
            var o = [];
            for (var i = 0; i < v.length; i++) o.push(valStr(v[i]));
            return "[" + o.join(",") + "]";
        }
        if (typeof TextDocument !== "undefined" && v instanceof TextDocument) {
            var p = [];
            for (var k = 0; k < TD_KEYS.length; k++) { try { p.push(valStr(v[TD_KEYS[k]])); } catch (e) { p.push("-"); } }
            return "T" + p.join(";");
        }
        if (typeof Shape !== "undefined" && v instanceof Shape) {
            var q = [];
            try { q.push(valStr(v.vertices), valStr(v.inTangents), valStr(v.outTangents), v.closed ? "c" : "o"); } catch (e2) {}
            return "S" + q.join(";");
        }
        return String(v);
    }
    // Expression links to other comps. Literal names are traced; anything else is flagged.
    var RX_EXT = /comp\(\s*(?:"([^"]*)"|'([^']*)')\s*\)\s*\.\s*layer\(\s*(?:"([^"]*)"|'([^']*)'|(\d+))\s*\)/g;
    var RX_COMPCALL = /comp\s*\(/g;
    function exprLinks(expr) {
        var out = { refs: [], untraced: 0 }, m, calls = 0;
        RX_EXT.lastIndex = 0;
        while ((m = RX_EXT.exec(expr)) !== null) {
            var cname = m[1] !== undefined && m[1] !== "" ? m[1] : (m[2] || "");
            var lref = m[3] || m[4] || "";
            var lidx = m[5] ? parseInt(m[5], 10) : 0;
            out.refs.push({ comp: cname, layer: lref, idx: lidx });
        }
        RX_COMPCALL.lastIndex = 0;
        while (RX_COMPCALL.exec(expr) !== null) calls++;
        out.untraced = Math.max(0, calls - out.refs.length);
        if (/\bfootage\s*\(/.test(expr)) out.untraced++;
        return out;
    }

    // Walks the property tree of one layer, one property (or 16 keyframes) per step.
    var SKIP_GROUPS = { "ADBE Audio Group": true, "ADBE Marker": true };
    function LayerWalker(layer, h, job, depth) {
        this.h = h; this.job = job; this.depth = depth;
        this.stack = [{ g: layer, i: 1, n: layer.numProperties }];
        this.kp = null; this.k = 0; this.nk = 0; this.spatial = false;
    }
    LayerWalker.prototype.step = function () {
        var h = this.h;
        if (this.kp) { // in the middle of the keyframes of one property
            var p = this.kp, end = Math.min(this.nk, this.k + 15);
            for (var k = this.k; k <= end; k++) {
                h.add(num(p.keyTime(k)));
                h.add(valStr(p.keyValue(k)));
                var ti = p.keyInInterpolationType(k), to = p.keyOutInterpolationType(k);
                h.add(ti + "/" + to);
                if (ti === KeyframeInterpolationType.BEZIER || to === KeyframeInterpolationType.BEZIER) {
                    try {
                        var ei = p.keyInTemporalEase(k), eo = p.keyOutTemporalEase(k), es = [];
                        for (var x = 0; x < ei.length; x++) es.push(num(ei[x].speed), num(ei[x].influence), num(eo[x].speed), num(eo[x].influence));
                        h.add(es.join(","));
                    } catch (eE) {}
                }
                if (this.spatial) { try { h.add(valStr(p.keyInSpatialTangent(k)) + valStr(p.keyOutSpatialTangent(k))); } catch (eS) {} }
            }
            this.k = end + 1;
            if (this.k > this.nk) this.kp = null;
            return false;
        }
        if (!this.stack.length) return true;
        var top = this.stack[this.stack.length - 1];
        if (top.i > top.n) { this.stack.pop(); return this.stack.length === 0; }
        var idx = top.i++;
        var q = top.g.property(idx);
        if (!q) return false;
        var mn = q.matchName;
        if (SKIP_GROUPS[mn]) return false;
        if (q.propertyType === PropertyType.PROPERTY) {
            var vt = q.propertyValueType;
            if (vt === PropertyValueType.NO_VALUE || vt === PropertyValueType.CUSTOM_VALUE || vt === PropertyValueType.MARKER) return false;
            h.add(idx + mn);
            var mod = true;
            try { mod = q.isModified; } catch (eM) { mod = true; }
            if (!mod) return false; // still at its default value: no keys, no expression
            try {
                if (q.expressionEnabled) {
                    var ex = q.expression;
                    h.add("x" + ex);
                    this.job.onExpr(ex, this.depth);
                }
            } catch (eX) {}
            var nk = 0;
            try { nk = q.numKeys; } catch (eK) { nk = 0; }
            if (nk > 0) {
                h.add("k" + nk);
                this.kp = q; this.k = 1; this.nk = nk;
                this.spatial = (vt === PropertyValueType.TwoD_SPATIAL || vt === PropertyValueType.ThreeD_SPATIAL);
            } else {
                try { h.add(valStr(q.value)); } catch (eV) { h.add("?"); }
            }
            return false;
        }
        // a group (effect, mask, shape group, text animator...)
        var en = "";
        try { en = q.enabled ? "" : "off"; } catch (eG) {}
        h.add("g" + idx + mn + en);
        if (en === "off") return false; // a switched-off effect or mask does not change the picture
        this.stack.push({ g: q, i: 1, n: q.numProperties });
        return false;
    };

    var LAYER_ATTRS = ["enabled", "solo", "inPoint", "outPoint", "startTime", "stretch", "blendingMode", "threeDLayer",
                       "adjustmentLayer", "collapseTransformation", "motionBlur", "trackMatteType", "timeRemapEnabled",
                       "quality", "frameBlendingType", "effectsActive", "preserveTransparency", "guideLayer", "samplingQuality"];
    var COMP_ATTRS = ["width", "height", "pixelAspect", "frameRate", "duration", "bgColor", "renderer", "motionBlur",
                      "shutterAngle", "shutterPhase", "motionBlurSamplesPerFrame", "motionBlurAdaptiveSampleLimit",
                      "frameBlending", "preserveNestedFrameRate", "preserveNestedResolution"];
    function hashAttrs(h, obj, list) {
        for (var i = 0; i < list.length; i++) { try { h.add(valStr(obj[list[i]])); } catch (e) { h.add("-"); } }
    }
    function footageHash(it, memo) {
        if (memo.foot[it.id]) return memo.foot[it.id];
        var h = new Hasher();
        try {
            var ms = it.mainSource;
            if (ms && ms.file) {
                h.add(lc(ms.file.fsName));
                try { h.add(ms.file.exists ? ms.file.modified.getTime() : "missing"); } catch (e1) { h.add("?"); }
            } else if (ms && ms.color) { h.add("solid" + valStr(ms.color)); }
            try { h.add(valStr(ms.alphaMode) + valStr(ms.conformFrameRate) + valStr(ms.fieldSeparationType) + valStr(ms.loop)); } catch (e2) {}
            h.add(it.width + "x" + it.height);
        } catch (e) { h.add("?"); }
        memo.foot[it.id] = h.hex();
        return memo.foot[it.id];
    }

    // Fingerprints of the given comps (nested comps first, by suspending the parent job).
    // memo.comp[id] = { fp, untraced: [] }; memo is reused inside one chain of runs.
    function newMemo() { return { comp: {}, foot: {} }; }
    function FPTask(ids, memo) {
        this.ids = ids; this.memo = memo; this.oi = 0; this.jobs = []; this.done = 0; this.curName = "";
    }
    FPTask.prototype.newJob = function (comp) {
        var h = new Hasher();
        hashAttrs(h, comp, COMP_ATTRS);
        var task = this;
        var job = { comp: comp, id: comp.id, name: comp.name, h: h, li: 1, nL: comp.numLayers, walker: null,
                    ext: [], extSeen: {}, xi: 0, untraced: [] };
        job.onExpr = function (ex, depth) { task.onExpr(job, ex, depth); };
        return job;
    };
    FPTask.prototype.onExpr = function (job, ex, depth) {
        var l = exprLinks(ex);
        if (l.untraced) { var u = "expression link in \"" + job.name + "\""; if (!inArr(job.untraced, u)) job.untraced.push(u); }
        for (var i = 0; i < l.refs.length; i++) {
            var ref = l.refs[i];
            if (ref.comp === job.name) continue; // same comp: already in the fingerprint
            var key = ref.comp + "/" + (ref.layer || ("#" + ref.idx));
            if (job.extSeen[key]) continue;
            job.extSeen[key] = true;
            if (depth >= 2) { var u2 = "link chain from \"" + ref.comp + "\""; if (!inArr(job.untraced, u2)) job.untraced.push(u2); continue; }
            job.ext.push({ comp: ref.comp, layer: ref.layer, idx: ref.idx, depth: depth + 1 });
        }
    };
    // Returns false (and hashes nothing) when a nested comp must be read first.
    FPTask.prototype.layerHeader = function (job, L) {
        var h = job.h, src = null, m = null, cycle = false;
        try { src = L.source; } catch (e) { src = null; }
        if (src && (src instanceof CompItem)) {
            m = this.memo.comp[src.id];
            if (!m) {
                for (var j = 0; j < this.jobs.length; j++) { if (this.jobs[j].id === src.id) cycle = true; }
                if (!cycle) return false;
            }
        }
        h.add("L" + L.index);
        hashAttrs(h, L, LAYER_ATTRS);
        try { h.add("p" + (L.parent ? L.parent.index : 0)); } catch (e0) {}
        if (cycle) { h.add("cycle"); return true; }
        if (m) {
            h.add("C" + m.fp);
            for (var k = 0; k < m.untraced.length; k++) { if (!inArr(job.untraced, m.untraced[k])) job.untraced.push(m.untraced[k]); }
        } else if (src && (src instanceof FootageItem)) {
            h.add("F" + footageHash(src, this.memo));
        }
        return true;
    };
    FPTask.prototype.extWalker = function (job, ref) {
        var rows = S.byName[ref.comp], comps = [];
        if (rows) { for (var i = 0; i < rows.length; i++) comps.push(rows[i].comp); }
        if (!comps.length) { job.h.add("nocomp" + ref.comp); var u = "comp(\"" + ref.comp + "\") not found"; if (!inArr(job.untraced, u)) job.untraced.push(u); return []; }
        var walkers = [];
        for (var c = 0; c < comps.length; c++) {
            var L = null;
            try { L = ref.layer ? comps[c].layer(ref.layer) : comps[c].layer(ref.idx); } catch (e) { L = null; }
            if (!L) { job.h.add("nolayer" + ref.comp + ref.layer + ref.idx); continue; }
            var guard = 0;
            while (L && guard++ < 50) { // the layer and its parents (an outside null and the nulls it hangs on)
                job.h.add("E" + ref.comp + "#" + L.index);
                hashAttrs(job.h, L, LAYER_ATTRS);
                walkers.push(new LayerWalker(L, job.h, job, ref.depth));
                try { L = L.parent; } catch (e2) { L = null; }
            }
        }
        return walkers;
    };
    FPTask.prototype.step = function () {
        var job = this.jobs.length ? this.jobs[this.jobs.length - 1] : null;
        if (!job) {
            if (this.oi >= this.ids.length) return true;
            var id = this.ids[this.oi++];
            if (this.memo.comp[id]) { this.done++; return false; }
            var c = itemById(id);
            if (!c || !(c instanceof CompItem)) { this.done++; return false; }
            this.jobs.push(this.newJob(c));
            return false;
        }
        this.curName = job.name;
        if (job.walker) {
            if (job.walker.step()) job.walker = job.walkers && job.walkers.length ? job.walkers.shift() : null;
            return false;
        }
        if (job.li <= job.nL) {
            var L = job.comp.layer(job.li);
            var src = null;
            try { src = L.source; } catch (e) { src = null; }
            if (!this.layerHeader(job, L)) {
                this.jobs.push(this.newJob(src)); // fingerprint the nested comp first, then come back
                return false;
            }
            job.li++;
            job.walker = new LayerWalker(L, job.h, job, 0);
            return false;
        }
        if (job.xi < job.ext.length) {
            var ws = this.extWalker(job, job.ext[job.xi++]);
            if (ws.length) { job.walker = ws.shift(); job.walkers = ws; }
            return false;
        }
        this.memo.comp[job.id] = { fp: job.h.hex(), untraced: job.untraced };
        this.jobs.pop();
        if (!this.jobs.length) this.done++;
        return false;
    };
    FPTask.prototype.progress = function () { return this.done / Math.max(1, this.ids.length); };
    FPTask.prototype.label = function () {
        var j = this.jobs.length ? this.jobs[this.jobs.length - 1] : null;
        return "Reading comps in depth " + Math.min(this.done + 1, this.ids.length) + " / " + this.ids.length +
               (j ? "  ·  " + j.name + " (layer " + Math.min(j.li, j.nL) + " / " + j.nL + ")" : "");
    };

    function applyFingerprints(memo) {
        for (var i = 0; i < S.rows.length; i++) {
            var r = S.rows[i];
            if (!r.hasProxy || r.missing) { r.fpState = ""; continue; }
            if (!r.fpName) { r.fpState = "nofp"; continue; }
            var m = memo.comp[r.id];
            if (!m) continue; // not read in this run: keep what it was
            r.untraced = m.untraced;
            if (m.fp !== r.fpName) r.fpState = "stale";
            else r.fpState = m.untraced.length ? "untraced" : "ok";
        }
    }

    // ------------------------------------------------------------------ scan (quick pass, then proxies in depth)
    // forQuick: read in depth only the proxies QUICK could re-render (pre-comps, not covered, not collapsed).
    function doScan(after, forQuick) {
        if (RUN) { setStatus("Busy: \"" + RUN.title + "\" is running."); return; }
        if (!app.project) { setStatus("No project open."); return; }
        autoLink();
        startRun("Scan", new ScanTask(), function () {
            redraw();
            var ids = [];
            for (var i = 0; i < S.rows.length; i++) {
                var r = S.rows[i];
                if (!r.hasProxy || r.missing || !r.fpName) continue;
                if (forQuick && (!isPrecomp(r) || r.covered || r.collapsedIn.length || r.pending)) continue;
                ids.push(r.id);
                r.fpState = "checking";
            }
            var quickTiming = S.lastTiming;
            if (!ids.length) { if (after) after(newMemo()); return; }
            redraw();
            var memo = newMemo();
            startRun("Checking " + ids.length + (ids.length === 1 ? " proxy" : " proxies"), new FPTask(ids, memo), function () {
                applyFingerprints(memo);
                S.lastTiming = quickTiming + " · " + S.lastTiming;
                redraw();
                setStatus(S.lastTiming);
                if (after) after(memo);
            });
        });
    }

    // ------------------------------------------------------------------ render & set proxy
    var RX_BAD_TEMPLATE = /sequence|h\.?264|mp4|png|tiff|jpe?g|dpx|exr|gif|audio|wav|aiff|mp3|hevc|h\.?265/i;
    function pickTemplate(list) {
        var i, n;
        for (i = 0; i < list.length; i++) { n = list[i]; if (/prores\s*4444/i.test(n) && !RX_BAD_TEMPLATE.test(n)) return n; }
        var pref = ["High Quality with Alpha", "Lossless with Alpha"];
        for (var p = 0; p < pref.length; p++) { for (i = 0; i < list.length; i++) { if (list[i] === pref[p]) return list[i]; } }
        for (i = 0; i < list.length; i++) { n = list[i]; if (/alpha/i.test(n) && !RX_BAD_TEMPLATE.test(n)) return n; }
        return "";
    }
    function parkQueue() {
        var parked = [], rq = app.project.renderQueue;
        for (var i = 1; i <= rq.numItems; i++) {
            try { var it = rq.item(i); if (it.status === RQItemStatus.QUEUED) { it.render = false; parked.push(it); } } catch (e) {}
        }
        return parked;
    }
    function unpark(parked) { for (var i = 0; i < parked.length; i++) { try { parked[i].render = true; } catch (e) {} } }
    function removeRQByOutput(path) {
        var rq = app.project.renderQueue, k = lc(path);
        for (var i = rq.numItems; i >= 1; i--) {
            try {
                var it = rq.item(i);
                if (it.status === RQItemStatus.RENDERING) continue;
                var f = it.outputModule(1).file;
                if (f && lc(f.fsName) === k) it.remove();
            } catch (e) {}
        }
    }
    // Deletes the old proxy file only if it is inside a proxy folder of this panel and nothing uses it.
    function deleteOldProxy(oldPath, newPath) {
        if (!oldPath || lc(oldPath) === lc(newPath)) return "";
        if (!insideProxyFolders(oldPath)) return "";
        if (S.inUse[lc(oldPath)] > 0) return "";
        var p = loadPending();
        for (var i = 0; i < p.length; i++) { if (lc(p[i].out) === lc(oldPath)) return ""; }
        var f = new File(oldPath);
        if (!f.exists) return "";
        try { if (f.remove()) return fileName(f); } catch (e) {}
        return "";
    }
    function linkProxy(comp, file, oldPath, fp) {
        comp.setProxy(file);
        comp.useProxy = true;
        dropInUse(oldPath);
        addInUse(file.fsName);
        if (oldPath && !(S.inUse[lc(oldPath)] > 0)) removeRefItems(oldPath);
        addRefItem(comp, file);
        var r = S.byId[comp.id];
        if (r) {
            readProxyFacts(r);
            r.fpState = fp && r.fpName === fp ? "ok" : (r.fpName ? "" : "nofp");
            r.pending = false;
            syncMarks([r]);
        }
        return deleteOldProxy(oldPath, file.fsName);
    }

    // ------------------------------------------------------------------ "_Proxies" folder + label colour (seen at a glance)
    // The proxy files also appear as footage in a "_Proxies" folder of the Project panel (reference only, never used in
    // a comp). While a proxy is ON, its comp and every layer that uses it take the label PROXY_LABEL; the original
    // labels are kept in the After Effects preferences and come back when the proxy is OFF or gone.
    var REF_TAG = "SmartProxyAnalyzer proxy file";
    var FOLDER_NAME = "_Proxies";
    var PROXY_LABEL = 13; // Fuchsia in the default label set (Edit > Preferences > Labels)
    function isRefItem(it) { try { return String(it.comment).indexOf(REF_TAG) === 0; } catch (e) { return false; } }
    var PF_CACHE = null, PF_NONE = false; // PF_NONE: the last Scan saw no "_Proxies" folder
    function proxyFolder(create) {
        try { if (PF_CACHE && PF_CACHE.name === FOLDER_NAME && PF_CACHE.parentFolder.id === app.project.rootFolder.id) return PF_CACHE; } catch (e0) {}
        PF_CACHE = null;
        // its id is remembered per project, so the Project panel is searched only once
        var mem = getSet("pfolder", "").split("\t");
        if (mem.length === 2 && mem[0] === projectKey()) {
            try { var byId = app.project.itemByID(parseInt(mem[1], 10)); if (byId && (byId instanceof FolderItem) && byId.name === FOLDER_NAME) { PF_CACHE = byId; return byId; } } catch (eId) {}
        }
        if (!(PF_NONE && S.proj === projectKey())) { // when the last Scan saw no folder, no search
            var root = app.project.rootFolder;
            for (var i = 1; i <= root.numItems; i++) {
                var it = root.item(i);
                if ((it instanceof FolderItem) && it.name === FOLDER_NAME) { PF_CACHE = it; PF_NONE = false; putSet("pfolder", projectKey() + "\t" + it.id); return it; }
            }
        }
        if (!create) return null;
        var f = app.project.items.addFolder(FOLDER_NAME);
        try { f.comment = REF_TAG + " folder"; f.label = PROXY_LABEL; } catch (e) {}
        PF_CACHE = f; PF_NONE = false;
        putSet("pfolder", projectKey() + "\t" + f.id);
        return f;
    }
    function removeRefItems(path) {
        if (!path) return;
        var f = proxyFolder(false);
        if (!f) return;
        var k = lc(path), nm = fileName(new File(path));
        for (var i = f.numItems; i >= 1; i--) {
            var it = f.item(i);
            try { if (it.name === nm && isRefItem(it) && it.mainSource && it.mainSource.file && lc(it.mainSource.file.fsName) === k) it.remove(); } catch (e) {}
        }
    }
    function addRefItem(comp, file) {
        removeRefItems(file.fsName);
        try {
            var it = app.project.importFile(new ImportOptions(file));
            it.parentFolder = proxyFolder(true);
            it.comment = REF_TAG + " - proxy of comp \"" + comp.name + "\" (id " + comp.id + "). Managed by SmartProxyAnalyzer.";
            it.label = PROXY_LABEL;
            return true;
        } catch (e) { return false; }
    }

    // label records: project \t C|L \t compId \t parentCompId \t layerKey \t original label
    function loadLabels() {
        var out = [], raw = getSet("labels", "");
        if (!raw) return out;
        var lines = raw.split("\n");
        for (var i = 0; i < lines.length; i++) {
            var f = lines[i].split("\t");
            if (f.length < 6) continue;
            out.push({ proj: f[0], kind: f[1], id: parseInt(f[2], 10), pid: parseInt(f[3], 10), key: f[4], label: parseInt(f[5], 10) });
        }
        return out;
    }
    function saveLabels(list) {
        var lines = [];
        for (var i = 0; i < list.length; i++) { var e = list[i]; lines.push([e.proj, e.kind, e.id, e.pid, e.key, e.label].join("\t")); }
        putSet("labels", lines.join("\n"));
    }
    function layerKey(L, idx) { var id = null; try { id = L.id; } catch (e) { id = null; } return id ? "id" + id : "ix" + idx; }
    // The layers (in parent comps) that use this comp, from the index; checked, and searched again if layers moved.
    function usingLayers(r) {
        var out = [], p = S.parentsOf[r.id] || [];
        for (var i = 0; i < p.length; i++) {
            var pr = S.byId[p[i].pid];
            if (!pr) continue;
            var L = null;
            try { L = pr.comp.layer(p[i].lidx); if (!L.source || L.source.id !== r.id) L = null; } catch (e) { L = null; }
            if (!L) {
                for (var j = 1; j <= pr.comp.numLayers && !L; j++) {
                    try { var c = pr.comp.layer(j); if (c.source && c.source.id === r.id) { var dup = false; for (var d = 0; d < out.length; d++) { if (out[d].L.index === j && out[d].pid === pr.id) dup = true; } if (!dup) L = c; } } catch (e2) {}
                }
            }
            if (L) out.push({ L: L, pid: pr.id, idx: L.index });
        }
        return out;
    }
    // Brings the label colours of the given rows (all rows when omitted) in line with their proxy state.
    function syncMarks(rows) {
        var recs = loadLabels(), key = projectKey(), changed = false;
        rows = rows || S.rows;
        for (var i = 0; i < rows.length; i++) { if (syncRow(rows[i], recs, key)) changed = true; }
        if (changed) saveLabels(recs);
    }
    function syncRow(r, recs, key) {
        var want = proxyActive(r), mine = [], changed = false, j;
        for (j = 0; j < recs.length; j++) { if (recs[j].proj === key && recs[j].id === r.id) mine.push(recs[j]); }
        if (!want && !mine.length) return false;
        if (want) {
            if (!hasRec(mine, "C", 0, "")) {
                try { if (r.comp.label !== PROXY_LABEL) { recs.push({ proj: key, kind: "C", id: r.id, pid: 0, key: "", label: r.comp.label }); r.comp.label = PROXY_LABEL; changed = true; } } catch (e) {}
            }
            var uses = usingLayers(r);
            for (j = 0; j < uses.length; j++) {
                var u = uses[j], lk = layerKey(u.L, u.idx);
                if (hasRec(mine, "L", u.pid, lk)) continue;
                try { if (u.L.label !== PROXY_LABEL) { recs.push({ proj: key, kind: "L", id: r.id, pid: u.pid, key: lk, label: u.L.label }); u.L.label = PROXY_LABEL; changed = true; } } catch (e2) {}
            }
            return changed;
        }
        var usesOff = usingLayers(r);
        for (j = 0; j < mine.length; j++) {
            var m = mine[j];
            try {
                if (m.kind === "C") { if (r.comp.label === PROXY_LABEL) r.comp.label = m.label; }
                else {
                    for (var k = 0; k < usesOff.length; k++) {
                        if (usesOff[k].pid === m.pid && layerKey(usesOff[k].L, usesOff[k].idx) === m.key && usesOff[k].L.label === PROXY_LABEL) usesOff[k].L.label = m.label;
                    }
                }
            } catch (e3) {}
            for (var x = 0; x < recs.length; x++) { if (recs[x] === m) { recs.splice(x, 1); break; } }
        }
        return true;
    }
    // Sliced: label colours row by row, then the "_Proxies" folder (copies of deleted files out, missing copies in).
    function MarksTask(rows, withFolder) {
        this.rows = rows || S.rows; this.i = 0; this.recs = loadLabels(); this.key = projectKey(); this.changed = false;
        this.withFolder = withFolder; this.phase = "rows"; this.fi = 0; this.have = {}; this.ai = 0; this.added = 0;
    }
    MarksTask.prototype.step = function () {
        if (this.phase === "rows") {
            if (this.i < this.rows.length) { if (syncRow(this.rows[this.i++], this.recs, this.key)) this.changed = true; return false; }
            if (this.changed) saveLabels(this.recs);
            if (!this.withFolder) return true;
            this.folder = proxyFolder(false); this.fi = this.folder ? this.folder.numItems : 0; this.phase = "folder";
            return false;
        }
        if (this.phase === "folder") {
            if (this.fi < 1) { this.phase = "add"; return false; }
            try {
                var it = this.folder.item(this.fi--);
                if (isRefItem(it)) {
                    var f = it.mainSource.file;
                    if (!f || !f.exists) it.remove(); else this.have[lc(f.fsName)] = true;
                }
            } catch (e) {}
            return false;
        }
        // proxies linked before 1.3 (or by hand) get their copy, at most 8 per Scan: imports are slow
        while (this.ai < S.rows.length && this.added < 8) {
            var r = S.rows[this.ai++];
            if (!r.hasProxy || r.missing || !r.proxyPath || this.have[lc(r.proxyPath)]) continue;
            if (addRefItem(r.comp, new File(r.proxyPath))) { this.have[lc(r.proxyPath)] = true; this.added++; }
            return false;
        }
        return true;
    };
    MarksTask.prototype.progress = function () { return this.phase === "rows" ? this.i / Math.max(1, this.rows.length) : 1; };
    MarksTask.prototype.label = function () { return this.phase === "rows" ? "Label colours " + this.i + " / " + this.rows.length : "Updating the " + FOLDER_NAME + " folder"; };
    function hasRec(list, kind, pid, k) {
        for (var i = 0; i < list.length; i++) { if (list[i].kind === kind && (kind === "C" || (list[i].pid === pid && list[i].key === k))) return true; }
        return false;
    }

    // opts: { half, bg, quick, notes:[] }
    function renderComps(ids, opts) {
        if (!ids.length) { setStatus("Select one or more comps in the list first."); return; }
        if (!canWriteFiles()) { alert(WRITE_MSG, TITLE); return; }
        var rq = app.project.renderQueue;
        if (rq.rendering) { alert("The Render Queue is rendering. Wait for it to finish, then try again.", TITLE); return; }
        var folder = resolveFolder(opts.quick, opts.notes);
        if (!folder) return;
        var memo = opts.memo || newMemo();
        var todo = [];
        for (var i = 0; i < ids.length; i++) { if (!memo.comp[ids[i]]) todo.push(ids[i]); }
        var task = new ChainTask([new FPTask(todo, memo), new InUseTask()]);
        startRun("Preparing " + ids.length + (ids.length === 1 ? " comp" : " comps"), task, function () {
            queueAndRender(ids, folder, opts, memo);
        });
    }

    // Adds one comp per step to the Render Queue (other queued items are paused first, restored at the end).
    function QueueTask(ids, folder, opts, memo) {
        this.ids = ids; this.folder = folder; this.opts = opts; this.memo = memo;
        this.i = 0; this.jobs = []; this.tpl = ""; this.parked = null; this.failed = false;
    }
    QueueTask.prototype.step = function () {
        var rq = app.project.renderQueue, notes = this.opts.notes;
        if (!this.parked) { this.parked = parkQueue(); return false; }
        if (this.failed || this.i >= this.ids.length) return true;
        var comp = itemById(this.ids[this.i++]);
        if (!comp || !(comp instanceof CompItem)) { notes.push("Comp id " + this.ids[this.i - 1] + " no longer exists: skipped."); return false; }
        var m = this.memo.comp[comp.id], fp = m ? m.fp : "0000000000000000";
        var rqi = null;
        try {
            rqi = rq.items.add(comp);
            try { rqi.applyTemplate("Best Settings"); } catch (eT) {}
            try { rqi.setSettings({ "Proxy Use": "Use No Proxies" }); } catch (eP) { notes.push(comp.name + ": could not set \"Use No Proxies\"."); }
            try { rqi.setSettings({ "Resolution": this.opts.half ? "Half" : "Full" }); } catch (eR) {}
            rqi.timeSpanStart = 0;
            rqi.timeSpanDuration = comp.duration;
            var om = rqi.outputModule(1);
            var tpl = pickTemplate(om.templates);
            if (!tpl) {
                notes.push("No Apple ProRes 4444 / alpha output template found. Make one (Edit > Templates > Output Module: " +
                           "QuickTime, Apple ProRes 4444, Channels RGB + Alpha) and put \"ProRes 4444\" in its name.");
                rqi.remove();
                this.failed = true;
                return true;
            }
            om.applyTemplate(tpl);
            this.tpl = tpl;
            try { om.setSettings({ "Output Audio": "Off" }); } catch (eA) {}
            om.file = new File(this.folder.fsName + "/" + safeName(comp.name) + "_id" + comp.id + "_fp" + fp + "_" + stamp() + ".mov");
            var r = S.byId[comp.id];
            this.jobs.push({ comp: comp, rqi: rqi, out: om.file, old: r && r.hasProxy ? r.proxyPath : "", fp: fp, name: comp.name });
        } catch (eAdd) {
            notes.push(comp.name + ": could not be queued (" + errText(eAdd) + ").");
            if (rqi) { try { rqi.remove(); } catch (eRm) {} }
        }
        return false;
    };
    QueueTask.prototype.cancel = function () {
        for (var i = 0; i < this.jobs.length; i++) { try { this.jobs[i].rqi.remove(); } catch (e) {} }
        if (this.parked) unpark(this.parked);
    };
    QueueTask.prototype.progress = function () { return this.i / Math.max(1, this.ids.length); };
    QueueTask.prototype.label = function () { return "Adding to the Render Queue " + this.i + " / " + this.ids.length; };

    // After the render: one comp per step gets its proxy, the old file goes if nothing uses it.
    function LinkTask(q) { this.q = q; this.i = 0; this.ok = 0; this.deleted = 0; }
    LinkTask.prototype.step = function () {
        var jobs = this.q.jobs, notes = this.q.opts.notes;
        if (this.i >= jobs.length) return true;
        var jb = jobs[this.i++], st = null, f = null;
        try { st = jb.rqi.status; } catch (eS) {}
        try { f = jb.rqi.outputModule(1).file; } catch (eF) { f = jb.out; }
        if (st === RQItemStatus.DONE && f && f.exists) {
            try {
                app.beginUndoGroup(TITLE + ": set proxy");
                if (linkProxy(jb.comp, f, jb.old, jb.fp)) this.deleted++;
                app.endUndoGroup();
                this.ok++;
            } catch (eL) { notes.push(jb.name + ": rendered but the proxy could not be set (" + errText(eL) + ")."); }
        } else {
            notes.push(jb.name + ": not rendered" + (st === RQItemStatus.USER_STOPPED ? " (stopped)" : (st === RQItemStatus.ERR_STOPPED ? " (render error)" : "")) + ".");
            try { if (f && f.exists) f.remove(); } catch (eD) {}
        }
        try { jb.rqi.remove(); } catch (eRm) {}
        return false;
    };
    LinkTask.prototype.cancel = function () {
        var jobs = this.q.jobs;
        for (var i = this.i; i < jobs.length; i++) { try { jobs[i].rqi.remove(); } catch (e) {} }
        unpark(this.q.parked);
    };
    LinkTask.prototype.progress = function () { return this.i / Math.max(1, this.q.jobs.length); };
    LinkTask.prototype.label = function () { return "Setting proxies " + this.i + " / " + this.q.jobs.length; };

    function queueAndRender(ids, folder, opts, memo) {
        var q = new QueueTask(ids, folder, opts, memo);
        startRun("Queueing " + ids.length + (ids.length === 1 ? " comp" : " comps"), q, function () { afterQueue(q, folder, opts); });
    }
    function afterQueue(q, folder, opts) {
        var rq = app.project.renderQueue, notes = opts.notes, jobs = q.jobs;
        if (!jobs.length) {
            unpark(q.parked);
            alert("Nothing was rendered.\n\n" + notes.join("\n"), TITLE);
            redraw();
            return;
        }
        if (opts.bg) {
            var bgErr = startBackground(q, folder);
            if (!bgErr) {
                // the snapshot for aerender is written: our items leave the queue, yours come back, the project is saved clean
                for (var a = 0; a < jobs.length; a++) { try { jobs[a].rqi.remove(); } catch (eU) {} }
                unpark(q.parked);
                try { app.project.save(); } catch (eSv) { notes.push("The project could not be saved again after preparing the render (" + errText(eSv) + "). Save it yourself."); }
                var rows0 = 0;
                for (var c = 0; c < jobs.length; c++) { var rr = S.byId[jobs[c].comp.id]; if (rr) { rr.pending = true; rows0++; } }
                redraw();
                var msg = jobs.length + (jobs.length === 1 ? " comp is" : " comps are") + " rendering in the background (" + q.tpl + (opts.half ? ", half resolution" : "") +
                          "). Keep working: each proxy switches on by itself when its file is finished.";
                setStatus(msg);
                if (!opts.quick || notes.length) alert(msg + "\n\nFolder: " + folder.fsName + (notes.length ? "\n\n" + notes.join("\n") : ""), TITLE);
                return;
            }
            var fallback = opts.quick || confirm("The background render could not start:\n" + bgErr +
                "\n\nRender in After Effects instead? After Effects is busy until the render ends (Windows may show \"Not Responding\" meanwhile; it is still rendering).", false, TITLE);
            if (!fallback) {
                for (var b = 0; b < jobs.length; b++) { try { jobs[b].rqi.remove(); } catch (eX) {} }
                unpark(q.parked);
                redraw();
                return;
            }
            notes.push("The background render could not start (" + bgErr + "): rendered in After Effects.");
        }
        // Render in After Effects: blocks After Effects by nature until the queue is done (Esc stops AE's render).
        setStatus("Rendering " + jobs.length + " in After Effects... (Windows may show \"Not Responding\" until it ends)");
        try { if (UI.win) UI.win.update(); } catch (eW) {}
        try { rq.render(); } catch (eRen) { notes.push("Render Queue: " + errText(eRen)); }
        var link = new LinkTask(q);
        startRun("Setting " + jobs.length + (jobs.length === 1 ? " proxy" : " proxies"), link, function () {
            unpark(q.parked);
            computeCovered();
            redraw();
            var summary = link.ok + " of " + jobs.length + " proxies rendered and set (" + q.tpl + (opts.half ? ", half resolution" : "") + ")." +
                          (link.deleted ? " Old proxy files deleted: " + link.deleted + "." : "");
            setStatus(summary + " " + S.lastTiming);
            if (!opts.quick || notes.length) alert(summary + "\nFolder: " + folder.fsName + (notes.length ? "\n\n" + notes.join("\n") : ""), TITLE);
        });
    }

    // ------------------------------------------------------------------ background render (aerender)
    // aerender is After Effects' own command-line renderer, installed with it. It renders a saved copy of the
    // project in a separate process with exactly our Render Queue items (ProRes 4444, our names), so After
    // Effects stays free. Media Encoder cannot be used: "Queue in AME" ignores the output module and uses
    // Media Encoder's last preset (often H.264 .mp4) and its own file names.
    var IS_WIN = $.os.indexOf("Windows") >= 0;
    function aerenderFile() {
        var c = [], base = null;
        try { base = Folder.appPackage; } catch (e) { base = null; }
        if (!base) return null;
        if (IS_WIN) { c.push(base.fsName + "/aerender.exe"); if (base.parent) c.push(base.parent.fsName + "/Support Files/aerender.exe"); }
        else { if (base.parent) c.push(base.parent.fsName + "/aerender"); c.push(base.fsName + "/aerender"); c.push(base.fsName + "/Contents/aerender"); }
        for (var i = 0; i < c.length; i++) { var f = new File(c[i]); if (f.exists) return f; }
        return null;
    }
    function q2(p) { return "\"" + p + "\""; }
    function writeText(f, text, enc) {
        try {
            f.encoding = enc || "UTF-8";
            f.lineFeed = IS_WIN ? "Windows" : "Unix";
            if (!f.open("w")) return false;
            f.write(text);
            f.close();
            return true;
        } catch (e) { try { f.close(); } catch (e2) {} return false; }
    }
    function readTail(f, n) {
        var t = "";
        try { f.encoding = "UTF-8"; if (f.open("r")) { t = f.read(); f.close(); } } catch (e) {}
        var lines = t.replace(/\r/g, "").split("\n"), out = [];
        for (var i = lines.length - 1; i >= 0 && out.length < n; i--) { if (trimStr(lines[i]) !== "") out.unshift(trimStr(lines[i])); }
        return out.join("\n");
    }
    // Returns "" when the background render was started, else the reason it could not be.
    function startBackground(q, folder) {
        if (!canWriteFiles()) return "scripts may not write files or run commands (see the guide, INSTALL step 2).";
        var ar = aerenderFile();
        if (!ar) return "aerender (the After Effects command-line renderer) was not found next to After Effects.";
        for (var oj = 0; oj < q.jobs.length; oj++) {
            if (!aerenderSafe(q.jobs[oj].out.fsName)) return "aerender cannot write to " + q.jobs[oj].out.fsName + " (double space or special character in the path; rename the folder or choose another proxy folder).";
        }
        try { app.project.save(); } catch (eS) { return "the project could not be saved (" + errText(eS) + ")."; }
        // the copy of the project goes where aerender can open it: <proxy folder>/_render, else the storage root,
        // else <drive>/_AE_render
        // (paths without any space first: <drive>\_AE_render, then <proxy folder>\_render, then the storage root)
        var dir = null, cands = [String(folder.fsName).replace(/^([A-Za-z]:|\/Volumes\/[^\/]+|)[\\\/].*$/, "$1") + "/_AE_render",
                                 folder.fsName + "/_render", folder.parent ? folder.parent.fsName + "/_AE_render" : ""], pass, cd;
        for (pass = 0; pass < 2 && !dir; pass++) {
            for (cd = 0; cd < cands.length && !dir; cd++) {
                if (!cands[cd]) continue;
                var cf = new Folder(cands[cd]);
                if (!aerenderSafe(cf.fsName) || (pass === 0 && / /.test(cf.fsName))) continue;
                if (ensureFolder(cf) && canWriteIn(cf)) dir = cf;
            }
        }
        if (!dir) return "found no folder for the project copy that aerender can open (double space or special character in " + folder.fsName + ").";
        var tag = safeName(projectBase()) + "_" + stamp();
        var snap = new File(dir.fsName + "/" + tag + ".aep");
        var log = new File(dir.fsName + "/" + tag + "_log.txt");
        var done = new File(dir.fsName + "/" + tag + "_done.txt");
        var script = new File(dir.fsName + "/" + tag + (IS_WIN ? ".vbs" : ".sh"));
        var started = new File(dir.fsName + "/" + tag + "_started.txt");
        var diag = new File(dir.fsName + "/" + tag + "_diag.txt");
        // 1.5: in Panos's 1.4 test aerender said the copy "doesn't exist". The script now makes the copy itself
        // (and the panel tries too), checks it, and writes each step to <tag>_diag.txt for the error message.
        var orig = app.project.file.fsName, copiedHere = false;
        try { copiedHere = app.project.file.copy(snap.fsName); } catch (eCp) { copiedHere = false; }
        // 1.7 (Windows): no .bat any more. In the 1.6 test the batch file lost its last steps and aerender's own
        // messages went nowhere. The .vbs does it all: reads the paths from <tag>_job.txt (UTF-8, so any language
        // works), checks / makes the project copy, runs aerender hidden and waits for it, sends aerender's console
        // output to <tag>_out.txt, notes each step and the exit code in <tag>_diag.txt, then writes <tag>_done.txt.
        var outTxt = new File(dir.fsName + "/" + tag + "_out.txt");
        try {
            if (IS_WIN) {
                var job = new File(dir.fsName + "/" + tag + "_job.txt");
                if (!writeText(job, ar.fsName + "\n" + orig + "\n" + snap.fsName + "\n" + log.fsName + "\n")) throw new Error("could not write " + job.fsName);
                script = new File(dir.fsName + "/" + tag + ".vbs");
                var vb = [
                    "On Error Resume Next",
                    "Set fso = CreateObject(\"Scripting.FileSystemObject\")",
                    "Set sh = CreateObject(\"WScript.Shell\")",
                    "base = Left(WScript.ScriptFullName, Len(WScript.ScriptFullName) - 4)",
                    "Set f = fso.CreateTextFile(base & \"_started.txt\", True) : f.WriteLine \"started\" : f.Close",
                    "Set st = CreateObject(\"ADODB.Stream\")",
                    "st.Type = 2 : st.Charset = \"utf-8\" : st.Open : st.LoadFromFile base & \"_job.txt\"",
                    "a = Split(Replace(st.ReadText, vbCr, \"\"), vbLf) : st.Close",
                    "If Err.Number <> 0 Then Note \"could not read the job file: \" & Err.Description : Err.Clear",
                    "Note \"panel copy: " + (copiedHere ? "ok" : "failed") + "\"",
                    "If Not fso.FileExists(a(2)) Then fso.CopyFile a(1), a(2), True : Note \"project copied by the launcher\"",
                    "If fso.FileExists(a(2)) Then Note \"project copy found\" Else Note \"PROJECT COPY MISSING\"",
                    "q = Chr(34)",
                    "before = Pids()",
                    "Err.Clear",
                    "rc = sh.Run(\"cmd /c \" & q & q & a(0) & q & \" -project \" & q & a(2) & q & \" -sound OFF -log \" & q & a(3) & q & \" > \" & q & base & \"_out.txt\" & q & \" 2>&1\" & q, 0, True)",
                    "If Err.Number <> 0 Then Note \"could not run aerender: \" & Err.Description",
                    "Note \"aerender exit code \" & rc",
                    // 1.8: aerender 27 returns right after "Launching After Effects..." while the After Effects it
                    // started is still opening the copy; 1.7 deleted the copy at that moment ("doesn't exist").
                    // Wait until every After Effects / aerender process that was not running before has ended.
                    "waited = 0",
                    "Do",
                    "  busy = False",
                    "  For Each x In Split(Pids(), \"|\")",
                    "    If x <> \"\" And InStr(before, \"|\" & x & \"|\") = 0 Then busy = True",
                    "  Next",
                    "  If Not busy Then Exit Do",
                    "  WScript.Sleep 5000 : waited = waited + 5",
                    "Loop",
                    "Note \"render processes ended \" & waited & \" s after aerender returned\"",
                    "fso.DeleteFile a(2), True",
                    "Set f = fso.CreateTextFile(base & \"_done.txt\", True) : f.WriteLine \"done\" : f.Close",
                    "Function Pids()",
                    "  r = \"|\"",
                    "  Set ps = GetObject(\"winmgmts:\").ExecQuery(\"SELECT ProcessId FROM Win32_Process WHERE Name LIKE 'AfterFX%' OR Name = 'aerender.exe'\")",
                    "  For Each p In ps : r = r & p.ProcessId & \"|\" : Next",
                    "  Pids = r",
                    "End Function",
                    "Sub Note(t)",
                    "  Set n = fso.OpenTextFile(base & \"_diag.txt\", 8, True)",
                    "  n.WriteLine t : n.Close",
                    "End Sub"
                ].join("\r\n") + "\r\n";
                if (!writeText(script, vb, "ASCII")) throw new Error("could not write " + script.fsName);
                if (!script.execute()) throw new Error("Windows did not open " + script.fsName);
            } else {
                var body = "#!/bin/sh\necho started > " + q2(started.fsName) +
                       "\necho \"panel copy: " + (copiedHere ? "ok" : "failed") + "\" >> " + q2(diag.fsName) +
                       "\n[ -f " + q2(snap.fsName) + " ] || cp " + q2(orig) + " " + q2(snap.fsName) + " >> " + q2(diag.fsName) + " 2>&1" +
                       "\nif [ -f " + q2(snap.fsName) + " ]; then echo \"project copy found\" >> " + q2(diag.fsName) + "; else echo \"PROJECT COPY MISSING\" >> " + q2(diag.fsName) + "; fi" +
                       "\n" + q2(ar.fsName) + " -project " + q2(snap.fsName) + " -sound OFF -log " + q2(log.fsName) + " > " + q2(outTxt.fsName) + " 2>&1" +
                       "\necho \"aerender exit code $?\" >> " + q2(diag.fsName) +
                       "\necho done > " + q2(done.fsName) + "\nrm -f " + q2(snap.fsName) + "\n";
                if (!writeText(script, body)) throw new Error("could not write " + script.fsName);
                system.callSystem("/bin/sh " + q2(script.fsName) + " > /dev/null 2>&1 &");
            }
        } catch (eC) { try { snap.remove(); script.remove(); } catch (eR2) {} return "could not start aerender (" + errText(eC) + ")."; }
        var pend = loadPending(), key = projectKey(), t = nowMs();
        for (var c = 0; c < q.jobs.length; c++) {
            pend.push({ proj: key, id: q.jobs[c].comp.id, out: q.jobs[c].out.fsName, old: q.jobs[c].old, size: -1, t: t,
                        done: done.fsName, log: log.fsName, script: script.fsName });
        }
        savePending(pend);
        startPoll();
        return "";
    }

    // One light task every 5 s while the panel is open: links finished background renders and checks the Render Queue.
    var pollId = 0;
    function startPoll() {
        if (pollId) return;
        try { pollId = app.scheduleTask(POLL, POLL_MS, true); } catch (e) { pollId = 0; }
    }
    $.global.__SmartProxyAnalyzer_poll = function () {
        try { autoLink(); } catch (e) {}
        try { autoCheckFinal(); } catch (e2) {}
    };

    // A QuickTime / MP4 file is finished when its top-level atoms cover the whole file and one is "moov"
    // (After Effects writes the movie header last). Other formats: size unchanged for 30 s.
    function fileFinished(f, size) {
        var pos = 0, found = false, guard = 0, ok = false;
        try {
            f.encoding = "BINARY";
            if (!f.open("r")) return false;
            while (pos < size && guard++ < 64) {
                f.seek(pos, 0);
                var hd = f.read(8);
                if (hd.length < 8) break;
                var len = ((hd.charCodeAt(0) * 16777216) + (hd.charCodeAt(1) << 16) + (hd.charCodeAt(2) << 8) + hd.charCodeAt(3));
                var typ = hd.substring(4, 8);
                if (typ === "moov") found = true;
                if (len === 1) {
                    var ext = f.read(8);
                    if (ext.length < 8) break;
                    len = 0;
                    for (var b = 0; b < 8; b++) len = len * 256 + ext.charCodeAt(b);
                }
                if (len < 8) break; // 0 = "until the end of the file": still being written
                pos += len;
            }
            ok = found && pos === size;
        } catch (e) { ok = false; }
        try { f.close(); } catch (e2) {}
        return ok;
    }

    // Links every finished background render of this project (called every 5 s, on panel focus and before a scan).
    // No "_started" marker 90 s after the job's script was written: Windows did not run it.
    var START_MS = 90000;
    function notStarted(e) {
        var sf = new File(String(e.done).replace(/_done\.txt$/, "_started.txt"));
        if (sf.exists) return false;
        var sc = new File(e.script), t0 = 0;
        try { t0 = sc.created.getTime(); } catch (eT) { return false; }
        return nowMs() - t0 > START_MS;
    }
    function autoLink() {
        var all = loadPending();
        if (!all.length) return;
        if (RUN) return;
        try { if (app.project.renderQueue.rendering) return; } catch (e0) {}
        var key = projectKey(), keep = [], linked = [], gone = 0, now = nowMs(), changed = false, failed = [], jobsLeft = {};
        var undoOpen = false;
        for (var i = 0; i < all.length; i++) {
            var e = all[i];
            if (e.proj !== key) { keep.push(e); continue; }
            var f = new File(e.out), ended = e.done ? new File(e.done).exists : false;
            var size = f.exists ? f.length : -1, same = size === e.size;
            if (!same) { e.size = size; e.t = now; changed = true; }
            var stable = size > 0 && (/\.(mov|mp4|m4v)$/i.test(fileName(f)) ? (fileFinished(f, size) && (ended || same))
                                                                           : (ended || (same && now - e.t >= STABLE_MS)));
            if (!stable && !ended && e.done && notStarted(e)) { // the launcher never ran the script: report it, stop waiting
                failed.push({ name: (S.byId[e.id] ? S.byId[e.id].name : "comp " + e.id), log: e.log, nostart: true });
                changed = true;
                continue;
            }
            if (!stable) {
                if (ended && size > 0 && now - e.t < 60000) { keep.push(e); jobsLeft[e.done] = true; continue; } // still growing
                if (ended) { // the renderer has exited and this file is not complete: report it, stop waiting
                    failed.push({ name: (S.byId[e.id] ? S.byId[e.id].name : "comp " + e.id), log: e.log });
                    changed = true;
                    try { if (f.exists) f.remove(); } catch (eF) {}
                    continue;
                }
                keep.push(e);
                if (e.done) jobsLeft[e.done] = true;
                continue;
            }
            var comp = itemById(e.id);
            if (!comp || !(comp instanceof CompItem)) { gone++; changed = true; continue; }
            if (!undoOpen) { app.beginUndoGroup(TITLE + ": link background renders"); undoOpen = true; }
            try {
                linkProxy(comp, f, e.old, ""); // "?" until the next Scan reads it
                removeRQByOutput(e.out);
                linked.push(comp.name);
                changed = true;
            } catch (eL) { keep.push(e); if (e.done) jobsLeft[e.done] = true; }
        }
        if (undoOpen) app.endUndoGroup();
        if (changed) {
            savePending(keep);
            // tidy the helper files of background jobs that have nothing left to link (the log stays if one failed)
            for (var d = 0; d < all.length; d++) {
                var ex = all[d];
                if (!ex.done || jobsLeft[ex.done] || ex.proj !== key || !new File(ex.done).exists) continue;
                var hadFail = false;
                for (var x = 0; x < failed.length; x++) { if (failed[x].log === ex.log) hadFail = true; }
                try { new File(ex.done).remove(); new File(ex.script).remove(); if (!hadFail) new File(ex.log).remove(); } catch (eT) {}
                try { new File(String(ex.done).replace(/_done\.txt$/, "_started.txt")).remove(); new File(String(ex.script).replace(/\.bat$/, ".vbs")).remove(); } catch (eT2) {}
                try { new File(String(ex.log).replace(/_log\.txt$/, "_job.txt")).remove(); } catch (eT4) {}
                try { if (!hadFail) { new File(String(ex.log).replace(/_log\.txt$/, "_diag.txt")).remove(); new File(String(ex.log).replace(/_log\.txt$/, "_out.txt")).remove(); } } catch (eT3) {}
            }
        }
        if (linked.length || failed.length || gone) { markPending(); computeCovered(); redraw(); }
        if (linked.length) setStatus(linked.length + (linked.length === 1 ? " proxy" : " proxies") + " finished and switched on: " + linked.join(", ") + ".");
        var noStart = [];
        for (var z = failed.length - 1; z >= 0; z--) { if (failed[z].nostart) { noStart.push(failed[z].name); failed.splice(z, 1); } }
        if (noStart.length) {
            alert("The background render of " + noStart.join(", ") + " never started: Windows did not run its launcher " +
                  "(Windows Script Host may be turned off or blocked by security software).\n\nSelect the comp and untick " +
                  "\"Render in background\" to render in After Effects, and please send me this message.", TITLE);
        }
        if (failed.length) {
            var names = [];
            for (var y = 0; y < failed.length; y++) names.push(failed[y].name);
            alert("The background render ended without finishing " + names.join(", ") + ".\n\nLast lines of its log (" + failed[0].log + "):\n" +
                  readTail(new File(failed[0].log), 8) +
                  "\n\nSteps of the launcher (" + fileName(new File(String(failed[0].log).replace(/_log\.txt$/, "_diag.txt"))) + "):\n" +
                  readTail(new File(String(failed[0].log).replace(/_log\.txt$/, "_diag.txt")), 6) +
                  "\n\naerender said:\n" + readTail(new File(String(failed[0].log).replace(/_log\.txt$/, "_out.txt")), 8) + "\n\nSelect the comp and render again, or untick \"Render in background\" to render in After Effects.", TITLE);
        }
    }

    // Checks the Render Queue by itself (every 5 s and when you click into the panel): queued items that would
    // render proxies are listed once, with the offer to switch them to "Use No Proxies".
    var askedFinal = {};
    function autoCheckFinal() {
        if (RUN) return;
        var rq = app.project.renderQueue;
        if (!rq || rq.rendering) return;
        var bad = [];
        for (var i = 1; i <= rq.numItems; i++) {
            try {
                var it = rq.item(i);
                if (it.status !== RQItemStatus.QUEUED) continue;
                var s = it.getSettings(GetSettingsFormat.STRING);
                if (s["Proxy Use"] === "Use No Proxies") continue;
                var of = "";
                try { of = it.outputModule(1).file.fsName; } catch (eO) {}
                var key = projectKey() + "|" + it.comp.id + "|" + of + "|" + s["Proxy Use"];
                if (askedFinal[key]) continue;
                askedFinal[key] = true;
                bad.push({ it: it, name: it.comp.name, now: s["Proxy Use"] });
            } catch (e) {}
        }
        if (!bad.length) return;
        var lines = [];
        for (var j = 0; j < bad.length && j < 15; j++) lines.push("  " + bad[j].name + "  (" + bad[j].now + ")");
        if (bad.length > 15) lines.push("  ...and " + (bad.length - 15) + " more");
        if (!confirm("Render Queue check: " + bad.length + (bad.length === 1 ? " queued item" : " queued items") + " may render proxies instead of the real comps:\n\n" +
                     lines.join("\n") + "\n\nSet " + (bad.length === 1 ? "it" : "them") + " to \"Use No Proxies\"? (Asked once per item.)", true, TITLE)) {
            setStatus("Render Queue: " + bad.length + " queued item(s) may use proxies (you kept them).");
            return;
        }
        var fixed = 0;
        for (var k = 0; k < bad.length; k++) { try { bad[k].it.setSettings({ "Proxy Use": "Use No Proxies" }); fixed++; } catch (e2) {} }
        setStatus("Render Queue: " + fixed + " item(s) set to \"Use No Proxies\".");
    }

    // ------------------------------------------------------------------ toggles, relink, clean, final render check
    function selectedRows() {
        var out = [], sel = UI.list.selection;
        if (!sel) return out;
        if (!(sel instanceof Array)) sel = [sel];
        for (var i = 0; i < sel.length; i++) { var r = UI.shown[sel[i].index]; if (r) out.push(r); }
        return out;
    }
    function idsOf(rows) { var o = []; for (var i = 0; i < rows.length; i++) o.push(rows[i].id); return o; }

    function toggleRows(rows, forceTo) {
        var n = 0, skipped = 0;
        app.beginUndoGroup(TITLE + ": toggle proxies");
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (!r.hasProxy) { skipped++; continue; }
            try {
                var to = forceTo === undefined ? !r.comp.useProxy : forceTo;
                r.comp.useProxy = to;
                r.proxyOn = to;
                n++;
            } catch (e) { skipped++; }
        }
        if (rows.length <= 8) syncMarks(rows);
        app.endUndoGroup();
        computeCovered();
        redraw();
        if (rows.length > 8) startRun("Label colours", new MarksTask(rows, false), function () {});
        return { n: n, skipped: skipped };
    }
    function onToggleSelected() {
        var rows = selectedRows();
        if (!rows.length) { setStatus("Select one or more comps with a proxy first."); return; }
        var res = toggleRows(rows);
        setStatus(res.n + " toggled" + (res.skipped ? ", " + res.skipped + " without a proxy skipped" : "") + ".");
    }
    function onToggleAll() {
        if (!S.scanned) { setStatus("Scan first."); return; }
        var withProxy = [], anyOn = false;
        for (var i = 0; i < S.rows.length; i++) {
            var r = S.rows[i];
            if (!r.hasProxy) continue;
            withProxy.push(r);
            if (r.proxyOn) anyOn = true;
        }
        if (!withProxy.length) { setStatus("No comp has a proxy."); return; }
        var res = toggleRows(withProxy, !anyOn);
        setStatus("All proxies " + (anyOn ? "OFF" : "ON") + " (" + res.n + ").");
    }

    function onRelinkMissing() {
        if (!S.scanned) { setStatus("Scan first."); return; }
        var miss = [];
        for (var i = 0; i < S.rows.length; i++) { if (S.rows[i].hasProxy && S.rows[i].missing) miss.push(S.rows[i]); }
        if (!miss.length) { setStatus("No missing proxies."); return; }
        var folders = knownFolders(), files = [];
        for (var f = 0; f < folders.length; f++) {
            if (!folders[f].exists) continue;
            var list = folders[f].getFiles();
            for (var k = 0; k < list.length; k++) { if ((list[k] instanceof File) && RX_VIDEO.test(fileName(list[k]))) files.push(list[k]); }
        }
        var fixed = [], notFound = [];
        app.beginUndoGroup(TITLE + ": relink missing proxies");
        for (var m = 0; m < miss.length; m++) {
            var r = miss[m], want = lc(fileName(new File(r.proxyPath))), hit = null, best = null, bestT = -1;
            for (var j = 0; j < files.length; j++) {
                var nm = lc(fileName(files[j]));
                if (nm === want) { hit = files[j]; break; }
                if (nm.indexOf("_id" + r.id + "_") >= 0) {
                    var t = 0;
                    try { t = files[j].modified.getTime(); } catch (eT) {}
                    if (t > bestT) { bestT = t; best = files[j]; }
                }
            }
            var use = hit || best;
            if (!use) { notFound.push(r.name); continue; }
            try {
                var wasOn = r.proxyOn;
                var oldP = r.proxyPath;
                r.comp.setProxy(use);
                r.comp.useProxy = wasOn;
                addInUse(use.fsName);
                removeRefItems(oldP);
                addRefItem(r.comp, use);
                readProxyFacts(r);
                r.fpState = r.fpName ? "" : "nofp";
                fixed.push(r.name + (hit ? "" : " (newest file for this comp)"));
            } catch (e) { notFound.push(r.name + " (" + errText(e) + ")"); }
        }
        syncMarks(miss);
        app.endUndoGroup();
        computeCovered();
        redraw();
        alert("Relinked: " + fixed.length + (fixed.length ? "\n  " + fixed.join("\n  ") : "") +
              (notFound.length ? "\n\nNot found in the proxy folders: " + notFound.length + "\n  " + notFound.join("\n  ") : "") +
              (fixed.length ? "\n\nRun Scan to check whether the relinked files are up to date." : ""), TITLE);
    }

    function onCleanUnused() {
        var folder = currentFolder();
        if (!folder || !folder.exists) { alert("The proxy folder does not exist yet" + (folder ? ":\n" + folder.fsName : ".") + "\n\nNothing to clean.", TITLE); return; }
        if (!canWriteFiles()) { alert(WRITE_MSG, TITLE); return; }
        startRun("Clean Unused Files", new InUseTask(), function () {
            var pend = loadPending(), waiting = {};
            for (var p = 0; p < pend.length; p++) waiting[lc(pend[p].out)] = true;
            var list = folder.getFiles(), unused = [], total = 0;
            for (var i = 0; i < list.length; i++) {
                var f = list[i];
                if (!(f instanceof File) || !RX_VIDEO.test(fileName(f))) continue;
                var k = lc(f.fsName);
                if (S.inUse[k] > 0 || waiting[k]) continue;
                unused.push(f);
                total += f.length;
            }
            if (!unused.length) { setStatus("No unused video files in " + folder.fsName + "."); updateFolderInfo(); return; }
            var names = [];
            for (var j = 0; j < unused.length && j < 15; j++) names.push("  " + fileName(unused[j]));
            if (unused.length > 15) names.push("  ...and " + (unused.length - 15) + " more");
            if (!confirm("Delete " + unused.length + " unused proxy " + (unused.length === 1 ? "file" : "files") + " (" + fmtSize(total) + ")?\n\n" +
                         names.join("\n") + "\n\nFolder: " + folder.fsName + "\nNo item in the project uses them and no background render is writing them. " +
                         "Deleted files do not go to the Recycle Bin / Trash.", true, TITLE)) { setStatus("Clean cancelled."); return; }
            var n = 0, fail = 0;
            app.beginUndoGroup("SmartProxyAnalyzer: Clean Unused Files");
            for (var d = 0; d < unused.length; d++) {
                var up = unused[d].fsName;
                try { if (unused[d].remove()) { n++; removeRefItems(up); } else fail++; } catch (e) { fail++; }
            }
            app.endUndoGroup();
            setStatus(n + " unused files deleted (" + fmtSize(total) + ")" + (fail ? ", " + fail + " could not be deleted (in use by another app?)" : "") + ".");
            updateFolderInfo();
        });
    }

    // ------------------------------------------------------------------ QUICK PROXY · one click
    function hasAncestorIn(id, set) {
        var stack = [id], seen = {};
        while (stack.length) {
            var c = stack.pop(), p = S.parentsOf[c] || [];
            for (var i = 0; i < p.length; i++) {
                var pid = p[i].pid;
                if (seen[pid]) continue;
                seen[pid] = true;
                if (set[pid]) return true;
                stack.push(pid);
            }
        }
        return false;
    }
    function onQuick() {
        if (RUN) { setStatus("Busy: \"" + RUN.title + "\" is running."); return; }
        if (!canWriteFiles()) { alert(WRITE_MSG, TITLE); return; }
        try { if (app.project.renderQueue.rendering) { alert("The Render Queue is rendering. Wait for it to finish.", TITLE); return; } } catch (e0) {}
        if (!app.project.file) {
            if (!confirm("QUICK PROXY needs a saved project (proxies are stored next to the .aep). Save it now?", false, TITLE)) return;
            var saved = false;
            try { saved = app.project.saveWithDialog(); } catch (e1) {}
            if (!saved || !app.project.file) return;
        }
        UI.precompsOnly.value = true; // show what QUICK looked at (not saved as the default)
        doScan(function (memo) {
            var pick = [], lines = [], skippedCov = 0, skippedCol = 0;
            for (var i = 0; i < S.rows.length; i++) {
                var r = S.rows[i];
                if (!isPrecomp(r) || r.pending) continue;
                var heavyNoProxy = r.weight === "High" && (!r.hasProxy || r.missing || r.fpState === "stale");
                var stale = r.hasProxy && !r.missing && r.fpState === "stale";
                if (!heavyNoProxy && !stale) continue;
                if (r.covered) { skippedCov++; continue; }
                if (r.collapsedIn.length) { skippedCol++; continue; }
                pick.push(r.id);
                lines.push("  " + r.name + "  (" + r.weight + " " + r.score + ", " + (stale ? "proxy out of date" : (r.missing ? "proxy file missing" : "no proxy")) + ")");
            }
            // A comp whose parent is in the same batch would be covered by the parent's proxy: leave it out.
            var picked = {}, keepIds = [], keepLines = [], skippedPar = 0;
            for (var a = 0; a < pick.length; a++) picked[pick[a]] = true;
            for (var q = 0; q < pick.length; q++) {
                if (hasAncestorIn(pick[q], picked)) { skippedPar++; continue; }
                keepIds.push(pick[q]); keepLines.push(lines[q]);
            }
            pick = keepIds; lines = keepLines; skippedCov += skippedPar;
            if (!pick.length) {
                setStatus("QUICK PROXY: nothing to do. Every High pre-comp has an up-to-date proxy" +
                          (skippedCov + skippedCol ? " (" + skippedCov + " covered, " + skippedCol + " collapsed skipped)" : "") + ". " + S.lastTiming);
                return;
            }
            var shown = lines.slice(0, 15);
            if (lines.length > 15) shown.push("  ...and " + (lines.length - 15) + " more");
            if (!confirm("QUICK PROXY\n\nRender " + pick.length + " pre-comp " + (pick.length === 1 ? "proxy" : "proxies") + ":\n\n" + shown.join("\n") +
                         "\n\nApple ProRes 4444 + alpha, half resolution, " +
                         "in the background (the project is saved, then a separate After Effects renderer works on a copy; you keep working). " +
                         "If that cannot start, After Effects renders them and is busy until it ends." +
                         (skippedCov + skippedCol ? "\nSkipped: " + skippedCov + " covered by a parent proxy (now or in this batch), " + skippedCol + " collapsed in a parent." : ""),
                         false, TITLE)) { setStatus("QUICK PROXY cancelled."); return; }
            renderComps(pick, { half: true, bg: true, quick: true, notes: [], memo: memo });
        }, true);
    }

    // ------------------------------------------------------------------ list
    function proxyText(r) {
        if (r.pending) return "rendering...";
        var t;
        if (!r.hasProxy) t = "none";
        else if (r.missing) t = "missing";
        else t = r.proxyOn ? "ON" : "OFF";
        if (r.hasProxy && !r.missing) {
            if (r.fpState === "stale") t += " stale";
            else if (r.fpState !== "ok") t += " ?";
        }
        if (r.covered) t += " covered";
        return t;
    }
    function detailsText(r) {
        var d = [r.w + "x" + r.h, num(r.fps) + " fps", r.nLayers + " layers"];
        if (r.nested) d.push(r.nested + " nested");
        if (r.fx) d.push(r.fx + " fx" + (r.heavyFx.length ? " (" + r.heavyFx.join(", ") + ")" : ""));
        if (r.n3d) d.push("3D " + r.n3d);
        if (r.lights) d.push("lights " + r.lights + (r.shadows ? " + shadows" : ""));
        if (r.dof) d.push("DOF");
        if (r.mb) d.push("motion blur " + r.mb);
        if (r.adj) d.push("adjustment " + r.adj);
        if (r.mattes) d.push("mattes " + r.mattes);
        if (r.f4k) d.push("4K+ footage " + r.f4k);
        if (r.renderer) d.push(r.renderer);
        var p = S.parentsOf[r.id];
        if (p && p.length) d.push("used in " + p.length);
        if (r.collapsedIn.length) d.push("COLLAPSED in " + r.collapsedIn.join(", ") + ": proxy ON loses its 3D in the parent");
        if (r.covered) d.push("covered by a parent proxy");
        if (r.fpState === "stale") d.push("proxy out of date");
        else if (r.fpState === "nofp") d.push("?: proxy not made by this panel");
        else if (r.fpState === "checking") d.push("checking...");
        if (r.untraced.length) d.push("?: untraced " + r.untraced.join("; "));
        if (r.missing) d.push("file missing: " + fileName(new File(r.proxyPath)));
        return d.join(" · ");
    }
    function redraw() {
        var lb = UI.list;
        if (!lb) return;
        var onlyPre = UI.precompsOnly.value, hideLow = UI.hideLow.value;
        UI.shown = [];
        lb.removeAll();
        for (var i = 0; i < S.rows.length; i++) {
            var r = S.rows[i];
            if (onlyPre && !isPrecomp(r)) continue;
            if (hideLow && r.weight === "Low") continue;
            var it = lb.add("item", proxyText(r));
            it.subItems[0].text = r.name;
            it.subItems[1].text = r.weight + " " + r.score;
            it.subItems[2].text = r.hasProxy && !r.missing ? fmtSize(r.size) : "";
            it.subItems[3].text = detailsText(r);
            UI.shown.push(r);
        }
        updateFolderInfo();
    }
    function updateFolderInfo() {
        if (!UI.folderInfo) return;
        var f = null;
        try { f = currentFolder(); } catch (e) {}
        if (!f) {
            UI.folderInfo.text = storageMode() === "custom" ? "Proxy folder: custom folder not reachable" : "Proxy folder: save the project first";
            return;
        }
        var n = 0, total = 0;
        if (f.exists) {
            var list = f.getFiles();
            for (var i = 0; i < list.length; i++) { if ((list[i] instanceof File) && RX_VIDEO.test(fileName(list[i]))) { n++; total += list[i].length; } }
        }
        UI.folderInfo.text = "Proxy folder: " + f.fsName + "  ·  " + n + (n === 1 ? " file" : " files") + ", " + fmtSize(total);
    }
    function setStatus(t) { if (UI.status) UI.status.text = t; }
    function setBusy(b) {
        for (var i = 0; i < UI.busy.length; i++) { try { UI.busy[i].enabled = !b; } catch (e) {} }
    }

    // ------------------------------------------------------------------ panel
    function buildUI(obj) {
        var win = (obj instanceof Panel) ? obj : new Window("palette", TITLE, undefined, { resizeable: true });
        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 6;
        win.margins = 8;
        UI.busy = [];

        UI.win = win;
        var bQuick = win.add("button", undefined, "QUICK PROXY · one click");
        bQuick.helpTip = "Scan pre-comps, render a half-resolution ProRes 4444 proxy for every High one without an up-to-date proxy (and every out-of-date proxy), and set it. One confirmation.";
        UI.busy.push(bQuick);

        var pSt = win.add("panel", undefined, "Storage");
        pSt.orientation = "column";
        pSt.alignChildren = ["fill", "top"];
        pSt.margins = [8, 12, 8, 6];
        pSt.spacing = 4;
        var gRad = pSt.add("group");
        gRad.alignChildren = ["left", "center"];
        var rbProj = gRad.add("radiobutton", undefined, "Project folder (_AE_Proxies next to the .aep)");
        var rbCust = gRad.add("radiobutton", undefined, "Custom / external drive");
        var gPath = pSt.add("group");
        gPath.alignment = ["fill", "top"];
        gPath.alignChildren = ["fill", "center"];
        var etPath = gPath.add("edittext", undefined, getSet("customPath", ""));
        etPath.alignment = ["fill", "center"];
        etPath.preferredSize.width = 160;
        var bBrowse = gPath.add("button", undefined, "Browse...");
        bBrowse.alignment = ["right", "center"];

        var gScan = win.add("group");
        gScan.alignChildren = ["left", "center"];
        var bScan = gScan.add("button", undefined, "Scan");
        UI.precompsOnly = gScan.add("checkbox", undefined, "Pre-comps only");
        UI.hideLow = gScan.add("checkbox", undefined, "Hide Low");
        var bHigh = gScan.add("button", undefined, "Select High");
        UI.busy.push(bScan);

        UI.list = win.add("listbox", undefined, [], {
            multiselect: true, numberOfColumns: 5, showHeaders: true,
            columnTitles: ["Proxy", "Comp", "Weight", "Size", "Details"],
            columnWidths: [90, 170, 80, 70, 520]
        });
        UI.list.alignment = ["fill", "fill"];
        UI.list.preferredSize = [420, 220];
        UI.shown = [];

        var pR = win.add("panel", undefined, "Render");
        pR.orientation = "column";
        pR.alignChildren = ["fill", "top"];
        pR.margins = [8, 12, 8, 6];
        pR.spacing = 4;
        var gR1 = pR.add("group");
        gR1.alignChildren = ["left", "center"];
        var bRender = gR1.add("button", undefined, "Render & Set Proxy (Selected)");
        var cbHalf = gR1.add("checkbox", undefined, "Half resolution");
        var cbBg = gR1.add("checkbox", undefined, "Render in background");
        cbBg.helpTip = "A separate After Effects renderer (aerender) renders a saved copy of the project: you keep working, and each proxy switches on by itself when it is finished.";
        UI.busy.push(bRender);

        var pP = win.add("panel", undefined, "Proxies");
        pP.orientation = "row";
        pP.alignChildren = ["left", "center"];
        pP.margins = [8, 12, 8, 6];
        pP.spacing = 4;
        var bTogSel = pP.add("button", undefined, "Toggle Selected");
        var bTogAll = pP.add("button", undefined, "Toggle All");
        var bRelink = pP.add("button", undefined, "Relink Missing");
        var bClean = pP.add("button", undefined, "Clean Unused Files");
        var bOpen = pP.add("button", undefined, "Open Folder");
        UI.busy.push(bTogSel, bTogAll, bRelink, bClean);

        UI.status = win.add("statictext", undefined, "Click Scan to list the comps, heaviest first.", { truncate: "end" });
        UI.status.alignment = ["fill", "bottom"];
        UI.folderInfo = win.add("statictext", undefined, "", { truncate: "middle" });
        UI.folderInfo.alignment = ["fill", "bottom"];

        // settings
        var mode = storageMode();
        rbProj.value = mode === "project";
        rbCust.value = mode === "custom";
        UI.precompsOnly.value = getSet("precompsOnly", "0") === "1";
        UI.hideLow.value = getSet("hideLow", "0") === "1";
        cbHalf.value = getSet("half", "0") === "1";
        cbBg.value = getSet("bg", "1") === "1";
        function syncStorage() {
            etPath.enabled = bBrowse.enabled = rbCust.value;
            putSet("storage", rbCust.value ? "custom" : "project");
            updateFolderInfo();
        }
        rbProj.onClick = rbCust.onClick = syncStorage;
        etPath.onChange = function () { putSet("customPath", trimStr(etPath.text)); updateFolderInfo(); };
        bBrowse.onClick = function () {
            var start = customRoot();
            var f = (start && start.exists) ? start.selectDlg("Choose the folder for proxies") : Folder.selectDialog("Choose the folder for proxies");
            if (f) { etPath.text = f.fsName; putSet("customPath", f.fsName); updateFolderInfo(); }
        };
        UI.precompsOnly.onClick = function () { putSet("precompsOnly", UI.precompsOnly.value ? "1" : "0"); redraw(); };
        UI.hideLow.onClick = function () { putSet("hideLow", UI.hideLow.value ? "1" : "0"); redraw(); };
        cbHalf.onClick = function () { putSet("half", cbHalf.value ? "1" : "0"); };
        cbBg.onClick = function () { putSet("bg", cbBg.value ? "1" : "0"); };

        function guarded(fn) {
            return function () {
                if (RUN) { setStatus("Busy: \"" + RUN.title + "\" is running. Wait, or press Stop."); return; }
                if (!app.project) { setStatus("No project open."); return; }
                if (S.scanned && S.proj !== projectKey()) { resetIndex(); redraw(); setStatus("Another project is open: click Scan."); return; }
                try { fn(); } catch (e) { alert("Error:\n" + errText(e), TITLE); }
            };
        }
        bQuick.onClick = guarded(onQuick);
        bScan.onClick = guarded(function () { doScan(null); });
        bHigh.onClick = function () {
            var lb = UI.list, n = 0;
            for (var i = 0; i < UI.shown.length; i++) { if (UI.shown[i].weight === "High") n++; }
            if (!n) { setStatus(S.scanned ? "No High comps in the list." : "Scan first."); return; }
            var sel = [];
            for (var j = 0; j < UI.shown.length; j++) { if (UI.shown[j].weight === "High") sel.push(lb.items[j]); }
            lb.selection = sel;
            setStatus(n + " High comps selected.");
        };
        UI.list.onDoubleClick = function () {
            var rows = selectedRows();
            if (!rows.length) return;
            try { rows[0].comp.openInViewer(); } catch (e) { setStatus("Could not open \"" + rows[0].name + "\": it may have been deleted. Scan again."); }
        };
        bRender.onClick = guarded(function () {
            var rows = selectedRows();
            if (!rows.length) { setStatus("Select one or more comps in the list first."); return; }
            var notes = [], col = [];
            for (var i = 0; i < rows.length; i++) { if (rows[i].collapsedIn.length) col.push(rows[i].name); }
            if (col.length) notes.push("Collapsed in a parent comp: " + col.join(", ") + ". With the proxy ON, the parent's preview loses their 3D.");
            renderComps(idsOf(rows), { half: cbHalf.value, bg: cbBg.value, quick: false, notes: notes });
        });
        bTogSel.onClick = guarded(onToggleSelected);
        bTogAll.onClick = guarded(onToggleAll);
        bRelink.onClick = guarded(onRelinkMissing);
        bClean.onClick = guarded(onCleanUnused);
        bOpen.onClick = function () {
            var f = currentFolder();
            if (!f) { alert(storageMode() === "custom" ? "The custom proxy folder is not reachable." : "Save the project first: the proxy folder sits next to the .aep.", TITLE); return; }
            if (!f.exists && !ensureFolder(f)) { alert("Could not create:\n" + f.fsName, TITLE); return; }
            f.execute();
        };

        win.onResizing = win.onResize = function () { try { this.layout.resize(); } catch (e) {} };
        win.onActivate = function () { try { if (!RUN) { autoLink(); autoCheckFinal(); } updateFolderInfo(); } catch (e) {} };
        syncStorage();
        startPoll();
        win.layout.layout(true);
        if (win instanceof Window) { win.center(); win.show(); }
        return win;
    }

    $.global.__SmartProxyAnalyzer_ui = buildUI(thisObj);
})(this);
