/*  PrecompKit.jsx  -  v2.3  -  After Effects 2024+ (Windows / Mac)
    Dockable ScriptUI panel. Tidies a heavy comp by turning related layers into precomps
    without changing the picture.

    Tabs (one tool per tab):
      1. Precompose  : the selected layers become one precomp at the size of their content.
      2. Auto Group  : "Find" suggests groups in the active comp; "Make" precomposes the ticked ones.

    2.0 is a rewrite from scratch (14 Dec 2026). Nothing is shared with PrecompKit 1.x.
    Safety rules (from the failed 1.x runs on a heavy project):
      - No helper layers and no expressions for measuring. Layer boxes are computed here:
        sourceRectAtTime() only for text / shape layers, source size for the rest, 2D transform
        (anchor, position, scale, rotation) through the whole parent chain. 3D or effects = full frame. 3D groups (2.3): no crop.
      - The list is created fresh on every Find (never removeAll on an old list), in its own tab.
        If the panel cannot show it, the list opens in its own window.
      - Find changes nothing in the project. Make is one undo group.
      - Find runs in ~150 ms slices (app.scheduleTask) with a progress palette and Stop / Esc.
      - Every step is appended to Documents/PrecompKit_log.txt and the file is closed at once.

    Install: copy to  <After Effects>/Support Files/Scripts/ScriptUI Panels/
    then restart AE and open  Window > PrecompKit.jsx
    Terms: free to use; no resale or re-upload. Panos Lambrakis - panlamb.github.io/portfolio
*/

(function PrecompKit(thisObj) {

    var VERSION = "2.3";
    var TITLE = "PrecompKit " + VERSION;
    var LOG_NAME = "PrecompKit_log.txt";
    var SLICE_MS = 150;
    var MARGIN_DEFAULT = 40;
    var G = $.global;

    // =====================================================================  small helpers
    function inArr(a, v) { for (var i = 0; i < a.length; i++) if (a[i] === v) return true; return false; }
    function trimStr(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
    function pad(n, w) { var s = String(n); while (s.length < (w || 2)) s = "0" + s; return s; }
    function now() { return new Date().getTime(); }
    function sec(t) { return (Math.round(t * 100) / 100) + "s"; }
    function q(s) { return "'" + s + "'"; }

    // =====================================================================  log
    // One line per step. The file is opened, written and closed every time,
    // so after a crash the last line shows where it stopped.
    var LOG = { off: false };
    function logPath() { return Folder.myDocuments.fsName + "/" + LOG_NAME; }
    function stamp() {
        var d = new Date();
        return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
            pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + "." + pad(d.getMilliseconds(), 3);
    }
    function log(msg) {
        if (LOG.off) return;
        try {
            var f = new File(logPath());
            f.encoding = "UTF-8";
            if (!f.open("a")) { LOG.off = true; return; }
            f.writeln(stamp() + "  " + msg);
            f.close();
        } catch (e) { LOG.off = true; }
    }
    function logStart(what, comp) {
        try {
            var f = new File(logPath());
            if (f.exists && f.length > 2000000) {
                var old = new File(Folder.myDocuments.fsName + "/PrecompKit_log_old.txt");
                if (old.exists) old.remove();
                f.rename("PrecompKit_log_old.txt");
            }
        } catch (e) {}
        LOG.off = false;
        log("==== " + TITLE + " \u00b7 " + what + " \u00b7 AE " + app.version + " \u00b7 comp " + q(comp.name) +
            " (" + comp.numLayers + " layers, " + comp.width + "x" + comp.height + ", " + sec(comp.duration) + ")");
    }

    // =====================================================================  progress palette
    function Progress(title, total, canStop) {
        var self = this;
        this.stopped = false;
        this.w = new Window("palette", title, undefined, { closeButton: false });
        this.w.orientation = "column";
        this.w.alignChildren = ["fill", "top"];
        this.w.margins = 12;
        this.txt = this.w.add("statictext", undefined, "Starting...");
        this.txt.characters = 48;
        this.bar = this.w.add("progressbar", undefined, 0, Math.max(1, total));
        this.bar.preferredSize = [340, 10];
        if (canStop) {
            var b = this.w.add("button", undefined, "Stop (Esc)");
            b.onClick = function () { self.stopped = true; };
        }
        this.w.show();
    }
    Progress.prototype.set = function (i, msg) {
        try {
            this.bar.value = i;
            if (msg) this.txt.text = msg;
            this.w.update();
        } catch (e) {}
        try { if (ScriptUI.environment.keyboardState.keyName == "Escape") this.stopped = true; } catch (e2) {}
    };
    Progress.prototype.close = function () { try { this.w.close(); } catch (e) {} };

    // =====================================================================  2D maths
    // matrix [a,b,c,d,e,f]:  x' = a*x + c*y + e ,  y' = b*x + d*y + f
    function mul(A, B) {   // A after B
        return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
                A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
                A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
    }
    function apply(M, x, y) { return [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]; }
    function boxUnion(a, b) {
        if (!a) return b ? [b[0], b[1], b[2], b[3]] : null;
        if (!b) return a;
        return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
    }
    function boxHit(a, b, gap) {
        if (!a || !b) return false;
        var g = gap || 0;
        return a[0] - g < b[2] && b[0] - g < a[2] && a[1] - g < b[3] && b[1] - g < a[3];
    }
    function timeHit(a, b) { return a.t0 < b.t1 && b.t0 < a.t1; }

    // =====================================================================  reading one layer
    function is3DorNot2D(L) {
        try {
            if (L instanceof CameraLayer || L instanceof LightLayer) return true;
            return L.threeDLayer === true;
        } catch (e) { return true; }
    }
    function kindOf(L) {
        if (L instanceof CameraLayer) return "camera";
        if (L instanceof LightLayer) return "light";
        if (L instanceof TextLayer) return "text";
        if (L instanceof ShapeLayer) return "shape";
        try { if (L.nullLayer) return "null"; } catch (e) {}
        return "av";
    }
    function typeKey(L, kind) {   // used for "label colour that is not the usual one for this kind of layer"
        if (kind != "av") return kind;
        try {
            var s = L.source;
            if (s instanceof CompItem) return "comp";
            if (s && s.mainSource && s.mainSource instanceof SolidSource) return "solid";
            if (s && !s.hasVideo) return "audio";
            if (s && s.mainSource && s.mainSource.isStill) return "still";
        } catch (e) {}
        return "footage";
    }
    function localMatrix(L, t) {
        var tr = L.property("ADBE Transform Group");
        var a = tr.property("ADBE Anchor Point").valueAtTime(t, false);
        var pos = tr.property("ADBE Position"), px, py;
        if (pos.dimensionsSeparated) {
            px = tr.property("ADBE Position_0").valueAtTime(t, false);
            py = tr.property("ADBE Position_1").valueAtTime(t, false);
        } else {
            var p = pos.valueAtTime(t, false); px = p[0]; py = p[1];
        }
        var s = tr.property("ADBE Scale").valueAtTime(t, false);
        var r = tr.property("ADBE Rotate Z").valueAtTime(t, false) * Math.PI / 180;
        var sx = s[0] / 100, sy = s[1] / 100, co = Math.cos(r), si = Math.sin(r);
        var A = co * sx, B = si * sx, C = -si * sy, D = co * sy;
        return [A, B, C, D, px - (A * a[0] + C * a[1]), py - (B * a[0] + D * a[1])];
    }
    function worldMatrix(L, t) {   // null = 3D somewhere in the chain
        var M = [1, 0, 0, 1, 0, 0], g = 0;
        while (L && g < 60) {
            if (is3DorNot2D(L)) return null;
            M = mul(localMatrix(L, t), M);
            L = L.parent; g++;
        }
        return M;
    }
    var XF_NAMES = ["ADBE Anchor Point", "ADBE Position", "ADBE Position_0", "ADBE Position_1", "ADBE Scale", "ADBE Rotate Z"];
    function sampleTimes(L, t0, t1, fd) {
        var ts = [t0, Math.max(t0, t1 - fd)], N = 8, expr = false, g = 0, keys = 0;
        while (L && g < 60) {
            var tr = L.property("ADBE Transform Group");
            for (var i = 0; i < XF_NAMES.length; i++) {
                var p = null;
                try { p = tr.property(XF_NAMES[i]); } catch (e) {}
                if (!p) continue;
                try {
                    if (p.expressionEnabled) expr = true;
                    for (var k = 1; k <= p.numKeys && keys < 40; k++) {
                        var kt = p.keyTime(k);
                        if (kt > t0 && kt < t1) { ts.push(kt); keys++; }
                    }
                } catch (e2) {}
            }
            L = L.parent; g++;
        }
        if (expr) N = 16;
        for (var j = 1; j < N; j++) ts.push(t0 + (t1 - t0) * j / N);
        return ts;
    }
    function localRect(L, kind, t) {
        if (kind == "text" || kind == "shape") {
            var r = L.sourceRectAtTime(t, true);
            return [r.left, r.top, r.left + r.width, r.top + r.height];
        }
        return [0, 0, L.width, L.height];
    }
    function computeBox(L, o, sc) {
        var t0 = Math.max(o.inP, 0), t1 = Math.min(o.outP, sc.dur);
        if (t1 <= t0) return null;
        var ts = sampleTimes(L, t0, t1, sc.fd), bb = null;
        for (var i = 0; i < ts.length; i++) {
            var M = worldMatrix(L, ts[i]);
            if (!M) { o.full = true; o.fullWhy = q(o.name) + " is 3D or has a 3D parent"; return [0, 0, sc.W, sc.H]; }
            var r = localRect(L, o.kind, ts[i]);
            if (r[2] - r[0] <= 0 || r[3] - r[1] <= 0) continue;
            var c1 = apply(M, r[0], r[1]), c2 = apply(M, r[2], r[1]), c3 = apply(M, r[2], r[3]), c4 = apply(M, r[0], r[3]);
            bb = boxUnion(bb, [Math.min(c1[0], c2[0], c3[0], c4[0]), Math.min(c1[1], c2[1], c3[1], c4[1]),
                               Math.max(c1[0], c2[0], c3[0], c4[0]), Math.max(c1[1], c2[1], c3[1], c4[1])]);
        }
        return bb;
    }
    function walkProps(g, o, depth, fxName, path) {
        path = path || [];
        var n = 0;
        try { n = g.numProperties; } catch (e) { return; }
        for (var k = 1; k <= n; k++) {
            var p = null;
            try { p = g.property(k); } catch (e1) {}
            if (!p) continue;
            if (p.propertyType == PropertyType.PROPERTY) {
                try { if (p.canSetExpression && p.expressionEnabled && p.expression !== "") { o.exprs.push(p.expression); o.exprAt.push(p.name); if (o.exprPath) { o.exprPath.push(path.concat([k])); o.exprType.push(p.propertyValueType); } } } catch (e2) {}
                if (fxName) {
                    try {
                        if (p.propertyValueType == PropertyValueType.LAYER_INDEX) {
                            var v = p.value;
                            if (v > 0 && v != o.idx) o.fxRefs.push({ to: v, fx: fxName });
                        }
                    } catch (e3) {}
                }
            } else if (depth < 14) {
                walkProps(p, o, depth + 1, fxName, path.concat([k]));
            }
        }
    }
    // Effects that only change colour or remove pixels never make a layer bigger: they keep the layer's box.
    var SAFE_FX = {};
    (function () {
        var a = ["ADBE Fill", "ADBE Tint", "ADBE Tritone", "ADBE Easy Levels2", "ADBE Pro Levels2", "ADBE CurvesCustom",
            "ADBE HUE SATURATION", "ADBE Brightness & Contrast 2", "ADBE Color Balance 2", "ADBE Color Balance (HLS)",
            "ADBE Black&White", "ADBE Exposure2", "ADBE Vibrance", "ADBE Change Color", "ADBE Change To Color",
            "ADBE Invert", "ADBE Posterize", "ADBE Threshold2", "ADBE Photo Filter", "ADBE Lumetri", "APC Colorama",
            "ADBE Gamma/Pedestal/Gain2", "ADBE Leave Color", "ADBE Channel Mixer", "ADBE Auto Color", "ADBE Auto Contrast",
            "ADBE Auto Levels", "ADBE Shadow/Highlight", "ADBE Color Key", "ADBE Linear Wipe", "ADBE Radial Wipe",
            "ADBE Venetian Blinds", "ADBE Gradient Wipe", "ADBE Set Matte3", "ADBE Posterize Time",
            // expression controls draw nothing
            "ADBE Slider Control", "ADBE Point Control", "ADBE Point3D Control", "ADBE Angle Control",
            "ADBE Checkbox Control", "ADBE Color Control", "ADBE Layer Control", "ADBE Dropdown Control"];
        for (var i = 0; i < a.length; i++) SAFE_FX[a[i]] = true;
    })();
    function readLayer(L, sc) {
        var o = {
            idx: L.index, id: L.id, name: L.name, kind: kindOf(L), locked: L.locked, enabled: L.enabled,
            guide: false, hasVideo: true, threeD: false, fullWhy: "", adj: false, blendOk: true, presTrans: false, collapse: false,
            mb: false, label: L.label, inP: L.inPoint, outP: L.outPoint, t0: 0, t1: 0,
            parent: L.parent ? L.parent.index : 0, matte: 0, isMatte: false,
            fx: false, styles: false, fxRefs: [], exprs: [], exprAt: [], exprPath: [], exprType: [], box: null, full: false, selected: L.selected, type: ""
        };
        o.t0 = Math.max(o.inP, 0); o.t1 = Math.min(o.outP, sc.dur);
        o.type = typeKey(L, o.kind);
        if (o.kind != "camera" && o.kind != "light") {
            try { o.guide = L.guideLayer; } catch (e) {}
            try { o.hasVideo = L.hasVideo; } catch (e) {}
            try { o.threeD = L.threeDLayer; } catch (e) {}
            try { o.adj = L.adjustmentLayer; } catch (e) {}
            try { o.blendOk = (L.blendingMode == BlendingMode.NORMAL); } catch (e) {}
            try { o.presTrans = L.preserveTransparency; } catch (e) {}
            try { o.collapse = L.collapseTransformation; } catch (e) {}
            try { o.mb = L.motionBlur; } catch (e) {}
            try { o.isMatte = L.isTrackMatte; } catch (e) {}
            try {
                if (L.hasTrackMatte) {
                    var m = null;
                    try { m = L.trackMatteLayer; } catch (e1) {}
                    o.matte = m ? m.index : (L.index > 1 ? L.index - 1 : 0);
                }
            } catch (e) {}
        }
        // effects (enabled ones make the box full frame) + layer references inside effects
        var fx = null;
        try { fx = L.property("ADBE Effect Parade"); } catch (e) {}
        if (fx) {
            for (var i = 1; i <= fx.numProperties; i++) {
                var ef = fx.property(i);
                try { if (ef.enabled && !SAFE_FX[ef.matchName] && ef.matchName.indexOf("Pseudo/") !== 0) { /* Pseudo/ = preset controls (Animation Composer etc.), draw nothing */ o.fx = true; if (!o.fullWhy) o.fullWhy = q(o.name) + " has the effect " + q(ef.name); } } catch (e) {}
                walkProps(ef, o, 1, ef.name, [fx.propertyIndex, i]);
            }
        }
        try {
            var ls = L.property("ADBE Layer Styles");
            if (ls) for (var s = 1; s <= ls.numProperties; s++) {
                var st = ls.property(s);
                if (st.matchName != "ADBE Blend Options Group" && st.canSetEnabled && st.enabled) o.styles = true;
            }
        } catch (e) {}
        // expressions everywhere else
        for (var k = 1; k <= L.numProperties; k++) {
            var top = null;
            try { top = L.property(k); } catch (e) {}
            if (!top || top.matchName == "ADBE Effect Parade") continue;
            if (top.propertyType == PropertyType.PROPERTY) {
                try { if (top.canSetExpression && top.expressionEnabled && top.expression !== "") { o.exprs.push(top.expression); o.exprAt.push(top.name); o.exprPath.push([k]); o.exprType.push(top.propertyValueType); } } catch (e) {}
            } else walkProps(top, o, 1, null, [k]);
        }
        // on-screen box over the layer's life
        if (o.kind == "camera" || o.kind == "light" || o.kind == "null" || !o.hasVideo) o.box = null;
        else if (o.fx || o.styles) { o.full = true; if (!o.fullWhy) o.fullWhy = q(o.name) + " has layer styles"; o.box = [0, 0, sc.W, sc.H]; }
        else o.box = computeBox(L, o, sc);
        return o;
    }

    // =====================================================================  scanner (read only)
    function Scanner(comp) {
        this.comp = comp; this.compId = comp.id; this.n = comp.numLayers; this.i = 1; this.L = [];
        this.W = comp.width; this.H = comp.height; this.dur = comp.duration; this.fd = comp.frameDuration;
    }
    Scanner.prototype.step = function () {
        if (this.i > this.n) return true;
        var L = this.comp.layer(this.i);
        log("read #" + this.i + "/" + this.n + " " + q(L.name));
        this.L[this.i] = readLayer(L, this);
        this.i++;
        return this.i > this.n;
    };

    // =====================================================================  units: parents, children, mattes stay together
    function buildUnits(sc) {
        var up = [], i;
        for (i = 1; i <= sc.n; i++) up[i] = i;
        function find(x) { while (up[x] != x) { up[x] = up[up[x]]; x = up[x]; } return x; }
        function join(a, b) { if (a < 1 || b < 1 || a > sc.n || b > sc.n) return; a = find(a); b = find(b); if (a != b) up[b] = a; }
        for (i = 1; i <= sc.n; i++) { join(i, sc.L[i].parent); join(i, sc.L[i].matte); }
        var unitOf = [], members = {};
        for (i = 1; i <= sc.n; i++) {
            var r = find(i); unitOf[i] = r;
            if (!members[r]) members[r] = [];
            members[r].push(i);
        }
        return { of: unitOf, members: members };
    }
    function expand(idxs, U) {   // add the whole unit of each layer
        var out = [], seen = {};
        for (var i = 0; i < idxs.length; i++) {
            var m = U.members[U.of[idxs[i]]];
            for (var j = 0; j < m.length; j++) if (!seen[m[j]]) { seen[m[j]] = true; out.push(m[j]); }
        }
        out.sort(function (a, b) { return a - b; });
        return out;
    }

    // =====================================================================  safety checks for one group
    // What in a member's expression could give another result inside a precomp.
    // thisComp.layer("a member") still works there (same names); frameDuration / duration are the same;
    // width / height only change when the precomp is cropped (then crop is skipped for that group).
    function snip(ex, at) { var a = Math.max(0, at - 10); return ex.substr(a, 50).replace(/[\r\n\t]+/g, " "); }
    function exprProblems(ex, isMemberName, res) {
        var rx = /thisComp\s*\.\s*layer\s*\(\s*(["'])([^"']*)\1\s*\)/g, m, out = [];
        while ((m = rx.exec(ex)) !== null) if (!isMemberName[m[2]]) out.push("reads " + q(m[2]) + ", which stays outside the group");
        var e2 = ex.replace(rx, "").replace(/thisComp\s*\.\s*(frameDuration|duration|pixelAspect)\b/g, "");
        if (/thisComp\s*\.\s*(width|height)\b/.test(e2)) { res.sizeUse = true; e2 = e2.replace(/thisComp\s*\.\s*(width|height)\b/g, ""); }
        var k = e2.search(/thisComp/);
        if (k >= 0) out.push("uses thisComp (\"" + snip(e2, k) + "\")");
        k = ex.search(/\bindex\b/);
        if (k >= 0) out.push("uses index, which changes inside a precomp (\"" + snip(ex, k) + "\")");
        m = ex.match(/\b(wiggle|random|gaussRandom|seedRandom)\s*\(/);
        if (m) res.warn.push(m[1] + "() will move differently (its seed comes from the layer number)");   // Panos 14 Dec: warn, do not refuse
        return out;
    }
    function exprReadsName(ex, name) {
        if (ex.indexOf("layer(") < 0 && ex.indexOf("layer (") < 0) return false;
        return ex.indexOf('"' + name + '"') >= 0 || ex.indexOf("'" + name + "'") >= 0;
    }
    function checkGroup(idxs, sc) {
        var reasons = [], isM = {}, isName = {}, res = { sizeUse: false, warn: [], exprR: [], bake: [] }, i, j, o, top = idxs[0], bottom = idxs[idxs.length - 1];
        for (i = 0; i < idxs.length; i++) { isM[idxs[i]] = true; isName[sc.L[idxs[i]].name] = true; }
        for (i = 0; i < idxs.length; i++) {
            o = sc.L[idxs[i]];
            if (o.kind == "camera") reasons.push("camera " + q(o.name));
            else if (o.kind == "light") reasons.push("light " + q(o.name));
            if (o.locked) reasons.push(q(o.name) + " is locked");
            if (o.adj) reasons.push(q(o.name) + " is an adjustment layer");
            // a blending mode keeps working when the new precomp layer has Collapse Transformations on:
            // the inner layers then blend with the layers below in this comp (makeOne turns it on)
            if (o.presTrans) reasons.push(q(o.name) + " has Preserve Transparency on");
            // Collapse Transformations: on footage (.ai/.pdf/.eps) it is Continuously Rasterize, which renders the
            // same inside a precomp at the same transform; on a comp layer the new precomp layer gets it too (makeOne).
            for (j = 0; j < o.exprs.length; j++) {
                var w0 = res.warn.length, pr = exprProblems(o.exprs[j], isName, res), canBake = bakeable(o.exprType[j]);
                for (var w = w0; w < res.warn.length; w++) res.warn[w] = q(o.name) + ", " + o.exprAt[j] + ": " + res.warn[w];
                for (var x = 0; x < pr.length; x++) (canBake ? res.exprR : reasons).push(q(o.name) + ", expression on " + o.exprAt[j] + ": " + pr[x]);
                if (canBake && (pr.length || res.warn.length > w0)) res.bake.push({ idx: o.idx, j: j });
            }
            for (j = 0; j < o.fxRefs.length; j++) if (!isM[o.fxRefs[j].to]) {
                var tgt = sc.L[o.fxRefs[j].to];
                reasons.push("effect " + q(o.fxRefs[j].fx) + " on " + q(o.name) + " uses " + q(tgt ? tgt.name : "#" + o.fxRefs[j].to));
                break;
            }
        }
        for (var h = 0; h < sc.refHolders.length; h++) {
            i = sc.refHolders[h];
            if (isM[i]) continue;
            o = sc.L[i];
            for (j = 0; j < o.fxRefs.length; j++) if (isM[o.fxRefs[j].to]) {
                reasons.push("effect " + q(o.fxRefs[j].fx) + " on " + q(o.name) + " uses " + q(sc.L[o.fxRefs[j].to].name)); break;
            }
            for (j = 0; j < o.exprs.length; j++) {
                var ex = o.exprs[j], hit = false, k;
                for (k = 0; k < idxs.length && !hit; k++) if (exprReadsName(ex, sc.L[idxs[k]].name)) {
                    reasons.push("an expression on " + q(o.name) + " reads " + q(sc.L[idxs[k]].name) + " by its name"); hit = true;
                }
                var mm = ex.match(/layer\s*\(\s*(\d+)\s*\)/g);
                if (!hit && mm) for (k = 0; k < mm.length && !hit; k++) {
                    var num = parseInt(mm[k].replace(/[^\d]/g, ""), 10);
                    if (num >= top) { reasons.push("an expression on " + q(o.name) + " reads layer " + num + " by number"); hit = true; }
                }
                if (hit) break;
            }
        }
        // Panos 14 Dec (2.3): 3D groups are allowed when every visible member is 3D. The precomp keeps the comp
        // size (no crop) and its layer is made 3D with Collapse on, so the inner layers use this comp's camera
        // and lights. 2D + 3D mixed stays refused (the 2D layers would become part of the 3D scene).
        var n3 = null, n2 = null;
        for (i = 0; i < idxs.length; i++) {
            o = sc.L[idxs[i]];
            if (o.kind == "null" || o.kind == "camera" || o.kind == "light" || !o.hasVideo) continue;
            if (o.threeD) { if (!n3) n3 = o; } else if (!n2) n2 = o;
        }
        if (n3 && n2) reasons.push("mixes 3D and 2D layers (" + q(n3.name) + " is 3D, " + q(n2.name) + " is 2D)");
        res.three = n3 ? "3D layers: the precomp layer is made 3D with Collapse on and keeps the comp size. Check depth order, shadows and intersections with the other 3D layers (one Ctrl+Z if anything changed)" : "";
        // a visible layer between the members that touches a member below it (same time, same place)
        for (i = top + 1; i < bottom; i++) {
            if (isM[i]) continue;
            o = sc.L[i];
            if (!o.enabled || o.guide || !o.hasVideo || o.kind == "camera" || o.kind == "light" || !o.box) continue;
            for (j = 0; j < idxs.length; j++) {
                var m = sc.L[idxs[j]];
                if (m.idx < i || !m.box || !m.enabled) continue;
                if (timeHit(m, o) && boxHit(m.box, o.box, 0)) {
                    reasons.push("visible layer " + q(o.name) + " between them touches " + q(m.name)); break;
                }
            }
        }
        var all = reasons.concat(res.exprR);   // hard reasons first, then the ones baking would remove
        all.sizeUse = res.sizeUse; all.warn = res.warn; all.hard = reasons; all.exprR = res.exprR; all.bake = res.bake; all.three = res.three;
        return all;
    }
    function groupBox(idxs, sc) {   // null = nothing visible; {full:true} = cannot crop
        var bb = null;
        for (var i = 0; i < idxs.length; i++) {
            var o = sc.L[idxs[i]];
            if (!o.enabled || o.guide || !o.box) continue;
            if (o.full) return { full: true, why: o.fullWhy || q(o.name) + " fills the frame" };
            bb = boxUnion(bb, o.box);
        }
        return bb ? { full: false, box: bb } : null;
    }

    // =====================================================================  Auto Group: find
    var KIND_LABEL = { sel: "your selection", ai: "Illustrator group", parent: "parent + children",
        prefix: "same name", time: "same in/out", label: "same label colour", near: "close together" };
    var DEFAULT_NAMES = /^(shape layer|null|adjustment layer|camera|light|text|.* solid)$/i;

    function baseName(n) { return trimStr(String(n).replace(/[\s_\-.]*(copy)?[\s_\-.]*\d*$/i, "")); }

    function buildGroups(sc, selIdx) {
        var U = buildUnits(sc), claimed = {}, plan = [], i, k, key, o;
        function unitsOf(idxs) { var u = {}, c = 0; for (var x = 0; x < idxs.length; x++) if (!u[U.of[idxs[x]]]) { u[U.of[idxs[x]]] = true; c++; } return c; }
        function offer(kind, idxs, name) {
            var full = expand(idxs, U), rest = [];
            for (var x = 0; x < full.length; x++) if (!claimed[U.of[full[x]]]) rest.push(full[x]);
            if (rest.length < 2) return;
            if ((kind == "prefix" || kind == "time" || kind == "label" || kind == "near" || kind == "ai") && unitsOf(rest) < 2) return;
            for (x = 0; x < rest.length; x++) claimed[U.of[rest[x]]] = true;
            plan.push({ kind: kind, name: name, idxs: rest });
        }
        function weak(o) { return o.kind == "camera" || o.kind == "light"; }

        // 1. selection
        if (selIdx && selIdx.length) offer("sel", selIdx, sc.L[selIdx[0]].name);

        // 2. Illustrator names "Layer 1 / Logo / shape", deepest level first
        var maxDepth = 0, parts = [];
        for (i = 1; i <= sc.n; i++) {
            var nm = sc.L[i].name;
            parts[i] = nm.indexOf("/") >= 0 ? nm.split("/") : null;
            if (parts[i]) { for (k = 0; k < parts[i].length; k++) parts[i][k] = trimStr(parts[i][k]); if (parts[i].length - 1 > maxDepth) maxDepth = parts[i].length - 1; }
        }
        for (var d = maxDepth; d >= 1; d--) {
            var byKey = {}, order = [];
            for (i = 1; i <= sc.n; i++) {
                if (!parts[i] || parts[i].length <= d) continue;
                key = parts[i].slice(0, d).join(" / ");
                if (!byKey[key]) { byKey[key] = []; order.push(key); }
                byKey[key].push(i);
            }
            for (k = 0; k < order.length; k++) if (byKey[order[k]].length >= 2) {
                var segs = order[k].split(" / ");
                offer("ai", byKey[order[k]], segs[segs.length - 1] || order[k]);
            }
        }

        // 3. parent + children
        var roots = [];
        for (i = 1; i <= sc.n; i++) if (sc.L[i].parent) roots.push(U.of[i]);
        var doneU = {};
        for (i = 0; i < roots.length; i++) {
            if (doneU[roots[i]]) continue; doneU[roots[i]] = true;
            var mem = U.members[roots[i]], top = mem[0];
            for (k = 0; k < mem.length; k++) if (!sc.L[mem[k]].parent) { top = mem[k]; break; }
            offer("parent", mem, sc.L[top].name);
        }

        // 4..6. same name prefix / same in-out / same label colour
        function byAttr(kind, keyFn) {
            var map = {}, keys = [];
            for (var x = 1; x <= sc.n; x++) {
                if (claimed[U.of[x]]) continue;
                if (kind != "prefix" && weak(sc.L[x])) continue;
                var kk = keyFn(sc.L[x]);
                if (kk === null) continue;
                if (!map[kk]) { map[kk] = []; keys.push(kk); }
                map[kk].push(x);
            }
            keys.sort(function (a, b) { return map[b].length - map[a].length; });
            for (var y = 0; y < keys.length; y++) if (map[keys[y]].length >= 2)
                offer(kind, map[keys[y]], kind == "prefix" ? keys[y] : sc.L[map[keys[y]][0]].name);
        }
        byAttr("prefix", function (o) {
            var b = baseName(o.name);
            if (b.length < 2 || DEFAULT_NAMES.test(b) || o.name.indexOf("/") >= 0) return null;
            return b;
        });
        var fps = 1 / sc.fd;
        byAttr("time", function (o) {
            if (o.inP <= 0 && o.outP >= sc.dur) return null;
            return Math.round(o.inP * fps) + "_" + Math.round(o.outP * fps);
        });
        var common = {}, cnt = {};
        for (i = 1; i <= sc.n; i++) {
            o = sc.L[i]; key = o.type + "_" + o.label;
            cnt[key] = (cnt[key] || 0) + 1;
            if (!common[o.type] || cnt[key] > cnt[o.type + "_" + common[o.type]]) common[o.type] = o.label;
        }
        byAttr("label", function (o) {
            if (o.label <= 0 || o.label == common[o.type]) return null;
            return "L" + o.label;
        });

        // 7. close together in the frame (and in time)
        var gap = 0.04 * Math.min(sc.W, sc.H), free = [];
        for (i = 1; i <= sc.n; i++) {
            o = sc.L[i];
            if (claimed[U.of[i]] || weak(o) || !o.enabled || o.guide || !o.box || o.full) continue;
            if ((o.box[2] - o.box[0]) * (o.box[3] - o.box[1]) > 0.5 * sc.W * sc.H) continue;   // backgrounds are not "close"
            free.push(i);
        }
        if (free.length > 400) { log("find: " + free.length + " loose layers, 'close together' skipped (limit 400)"); free = []; }
        var cl = [];
        for (i = 0; i < free.length; i++) cl[i] = i;
        function cf(x) { while (cl[x] != x) { cl[x] = cl[cl[x]]; x = cl[x]; } return x; }
        for (i = 0; i < free.length; i++) for (k = i + 1; k < free.length; k++) {
            var A = sc.L[free[i]], B = sc.L[free[k]];
            if (timeHit(A, B) && boxHit(A.box, B.box, gap)) { var ra = cf(i), rb = cf(k); if (ra != rb) cl[rb] = ra; }
        }
        var clusters = {}, ck = [];
        for (i = 0; i < free.length; i++) { var r = cf(i); if (!clusters[r]) { clusters[r] = []; ck.push(r); } clusters[r].push(free[i]); }
        for (i = 0; i < ck.length; i++) if (clusters[ck[i]].length >= 2) offer("near", clusters[ck[i]], sc.L[clusters[ck[i]][0]].name);

        plan.sort(function (a, b) { return a.idxs[0] - b.idxs[0]; });
        return plan;
    }
    function checkPlanItem(g, sc) {   // safety checks + default tick for one group
        log("check " + q(g.name) + " (" + g.idxs.length + " layers)");
        var all = checkGroup(g.idxs, sc);
        g.all = all; g.warnAll = all.warn || []; g.bakeList = all.bake || [];
        for (var w = 0; w < g.warnAll.length; w++) log("  warning " + q(g.name) + ": " + g.warnAll[w]);
        g.noCrop = all.three ? "3D layers keep the comp size" : (all.sizeUse ? "an expression reads the comp width / height" : "");
        g.three = all.three || "";
        if (g.three) log("  3D " + q(g.name) + ": allowed, precomp layer 3D + Collapse, no crop");
        for (var r = 0; r < all.length; r++) log("  refused " + q(g.name) + ": " + all[r] + (r >= all.hard.length ? " (gone if expressions are baked)" : ""));
        g.big = g.idxs.length > sc.n * 0.75;
        applyBake(g, BAKE.on);
        g.ids = [];
        for (var k = 0; k < g.idxs.length; k++) g.ids.push(sc.L[g.idxs[k]].id);
    }

    // "Bake expressions to keyframes first": expression reasons and wiggle warnings go away for the
    // expressions that can be baked (numbers, points, colours); the rest stay as they are.
    var BAKE = { on: false };
    function applyBake(g, on) {
        g.reasons = on ? g.all.hard : g.all;
        g.warn = on ? [] : g.warnAll;
        g.blocked = g.reasons.length > 0;
        g.on = !g.blocked && !g.big;
    }
    function bakeable(t) {
        try {
            return t == PropertyValueType.OneD || t == PropertyValueType.TwoD || t == PropertyValueType.TwoD_SPATIAL ||
                t == PropertyValueType.ThreeD || t == PropertyValueType.ThreeD_SPATIAL || t == PropertyValueType.COLOR;
        } catch (e) { return false; }
    }
    // one value per frame over the layer's time in the comp, then the expression is switched off (its text stays)
    function bakeProp(comp, lay, path, pr) {
        var p = lay, i;
        for (i = 0; i < path.length; i++) p = p.property(path[i]);
        if (!p || !p.expressionEnabled) return 0;
        var fd = comp.frameDuration, t0 = Math.max(lay.inPoint, 0), t1 = Math.min(lay.outPoint, comp.duration);
        var times = [], vals = [], t;
        for (t = t0; t < t1 - fd / 2; t += fd) { times.push(t); vals.push(p.valueAtTime(t, false)); }
        if (!times.length) { times.push(t0); vals.push(p.valueAtTime(t0, false)); }
        p.expressionEnabled = false;
        while (p.numKeys > 0) p.removeKey(1);
        p.setValuesAtTimes(times, vals);
        if (pr) pr.set(pr.bar.value, "Baking " + lay.name + " \u00b7 " + p.name);
        return times.length;
    }
    function bakeGroup(comp, sc, list, pr) {
        var map = idMap(comp), n = 0;
        for (var k = 0; k < list.length; k++) {
            var o = sc.L[list[k].idx], at = map[o.id];
            if (!at) continue;
            log("make: bake " + q(o.name) + " " + o.exprAt[list[k].j]);
            if (bakeProp(comp, comp.layer(at), o.exprPath[list[k].j], pr)) n++;
        }
        return n;
    }

    // =====================================================================  making a precomp (inside an open undo group)
    function uniqueCompName(base, names) {
        var n = base, c = 2;
        while (names[n]) { n = base + " " + c; c++; }
        names[n] = true;
        return n;
    }
    function projectNames() {
        var names = {};
        for (var i = 1; i <= app.project.numItems; i++) names[app.project.item(i).name] = true;
        return names;
    }
    function shiftValue(prop, dx, dy, dims) {
        function sh(v) {
            if (dims == 1) return v + (dx !== null ? dx : dy);
            var c = v.slice(0); c[0] += dx; c[1] += dy; return c;
        }
        if (prop.numKeys > 0) { for (var k = 1; k <= prop.numKeys; k++) prop.setValueAtKey(k, sh(prop.keyValue(k))); }
        else prop.setValue(sh(prop.value));
    }
    // An expression that only adds to the keyframed value (wiggle, loopOut...) moves with it when the
    // keyframes are shifted, so the crop is still exact. Anything else: no crop.
    function badPosExpr(p) {
        if (!p.expressionEnabled || p.expression === "") return false;
        var e = trimStr(p.expression.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, ""));
        return !/^(wiggle|temporalWiggle|loopOut|loopIn|loopOutDuration|loopInDuration)\s*\([^()]*\)\s*;?$/.test(e);
    }
    function cropComp(nc, outer, bb, margin, W, H) {
        var L = Math.floor(Math.max(0, bb[0] - margin)), T = Math.floor(Math.max(0, bb[1] - margin));
        var R = Math.ceil(Math.min(W, bb[2] + margin)), B = Math.ceil(Math.min(H, bb[3] + margin));
        var w = R - L, h = B - T, i, tr, pos;
        if (w < 4 || h < 4) return "the content is outside the frame";
        if (w * h > 0.8 * W * H) return "it covers most of the frame";
        for (i = 1; i <= nc.numLayers; i++) {
            var ly = nc.layer(i);
            if (ly.parent) continue;
            tr = ly.property("ADBE Transform Group"); pos = tr.property("ADBE Position");
            if (pos.dimensionsSeparated) {
                if (badPosExpr(tr.property("ADBE Position_0")) || badPosExpr(tr.property("ADBE Position_1"))) return q(ly.name) + " has a position expression that does not follow its keyframes";
            } else if (badPosExpr(pos)) return q(ly.name) + " has a position expression that does not follow its keyframes";
        }
        for (i = 1; i <= nc.numLayers; i++) {
            var y2 = nc.layer(i);
            if (y2.parent) continue;
            log("crop: shift " + q(y2.name) + " by " + (-L) + "," + (-T));
            tr = y2.property("ADBE Transform Group"); pos = tr.property("ADBE Position");
            if (pos.dimensionsSeparated) {
                shiftValue(tr.property("ADBE Position_0"), -L, null, 1);
                shiftValue(tr.property("ADBE Position_1"), null, -T, 1);
            } else shiftValue(pos, -L, -T, 2);
        }
        nc.width = w; nc.height = h;
        var otr = outer.property("ADBE Transform Group");
        otr.property("ADBE Anchor Point").setValue([w / 2, h / 2]);
        var op = otr.property("ADBE Position");
        if (op.dimensionsSeparated) {
            otr.property("ADBE Position_0").setValue(L + w / 2);
            otr.property("ADBE Position_1").setValue(T + h / 2);
        } else op.setValue([L + w / 2, T + h / 2]);
        CROP_OFF = [L, T];
        return w + "x" + h + " at " + L + "," + T;
    }
    var CROP_OFF = [0, 0];
    function esc(s) { return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"'); }
    // anchor x,y - position x,y - scale x,y - rotation, after expressions
    function xfAt(ly, t) {
        var tr = ly.property("ADBE Transform Group"), pos = tr.property("ADBE Position"), p;
        if (pos.dimensionsSeparated) p = [tr.property("ADBE Position_0").valueAtTime(t, false), tr.property("ADBE Position_1").valueAtTime(t, false)];
        else p = pos.valueAtTime(t, false);
        var a = tr.property("ADBE Anchor Point").valueAtTime(t, false), sc = tr.property("ADBE Scale").valueAtTime(t, false);
        return [a[0], a[1], p[0], p[1], sc[0], sc[1], tr.property("ADBE Rotate Z").valueAtTime(t, false)];
    }
    // dst gets src's keys / value (+dx, dy on the first two numbers); keys rebuilt so counts match
    function copyVals(src, dst, dx, dy) {
        function add(v) {
            if (typeof v == "number") return v + (dx || 0);
            var c = v.slice(0); c[0] += dx || 0; if (c.length > 1) c[1] += dy || 0; return c;
        }
        try { dst.expressionEnabled = false; } catch (e) {}
        while (dst.numKeys > 0) dst.removeKey(1);
        if (src.numKeys > 0) {
            var ts = [], vs = [];
            for (var k = 1; k <= src.numKeys; k++) { ts.push(src.keyTime(k)); vs.push(add(src.keyValue(k))); }
            dst.setValuesAtTimes(ts, vs);
            for (k = 1; k <= src.numKeys; k++) {
                try { dst.setInterpolationTypeAtKey(k, src.keyInInterpolationType(k), src.keyOutInterpolationType(k)); } catch (e1) {}
                try { dst.setTemporalEaseAtKey(k, src.keyInTemporalEase(k), src.keyOutTemporalEase(k)); } catch (e2) {}
                try { if (src.isSpatial) dst.setSpatialTangentsAtKey(k, src.keyInSpatialTangent(k), src.keyOutSpatialTangent(k)); } catch (e3) {}
            }
        } else dst.setValue(add(src.value));
    }
    function hasAnyExpr(ly) { var o = { exprs: [], exprAt: [], idx: -1, fxRefs: [] }; walkProps(ly, o, 0, null); return o.exprs.length > 0; }
    function hasFx(ly) { var fx = ly.property("ADBE Effect Parade"); return fx && fx.numProperties > 0; }
    // Panos 14 Dec: nulls stay in the main comp. The null is copied back to the main comp (above the precomp
    // layer); the null left inside the precomp loses its keys and follows that copy by expression
    // (minus the crop offset), so its children move exactly as before.
    function keepNullsOutside(comp, nc, outer, off) {
        var done = [], kept = [], i, k;
        var mainNames = {};
        for (i = 1; i <= comp.numLayers; i++) mainNames[comp.layer(i).name] = (mainNames[comp.layer(i).name] || 0) + 1;
        var nulls = [];
        for (i = 1; i <= nc.numLayers; i++) { var ly = nc.layer(i); if (ly.nullLayer && !ly.parent) nulls.push(ly); }
        for (k = 0; k < nulls.length; k++) {
            var N = nulls[k];
            if (hasAnyExpr(N)) { kept.push(q(N.name) + " (has expressions)"); continue; }
            if (hasFx(N)) { kept.push(q(N.name) + " (has effects / controls)"); continue; }
            if (N.threeDLayer) { kept.push(q(N.name) + " (3D null)"); continue; }
            log("make: null " + q(N.name) + " to the main comp");
            var tr = N.property("ADBE Transform Group"), pos = tr.property("ADBE Position");
            var nT0 = Math.max(N.inPoint, 0), nT1 = Math.min(N.outPoint, comp.duration), probe = [], pv = [], pj;
            for (pj = 0; pj <= 4; pj++) probe.push(nT0 + (nT1 - nT0) * pj / 4.0001);
            for (pj = 0; pj < probe.length; pj++) pv.push(xfAt(N, probe[pj]));   // the inner null as it is now
            // AE puts the copy above the selected layer (the new precomp layer is selected after Make), not
            // always at index 1: find it as the one layer whose id was not there before (2.2.2).
            var before = {}, M = null, nb = comp.numLayers;
            for (i = 1; i <= comp.numLayers; i++) { before[comp.layer(i).id] = 1; try { comp.layer(i).selected = false; } catch (eS) {} }
            N.copyToComp(comp);
            for (i = 1; i <= comp.numLayers; i++) if (!before[comp.layer(i).id]) { M = comp.layer(i); break; }
            if (!M || comp.numLayers != nb + 1 || !M.nullLayer) {
                log("make: copyToComp check failed: layers " + nb + " -> " + comp.numLayers + ", new " + (M ? q(M.name) + " null=" + M.nullLayer : "none"));
                throw new Error("copying null " + q(N.name) + " to the main comp failed");
            }
            M.moveBefore(outer);
            if (mainNames[M.name]) {   // the link reads the null by name, so its name must be unique in the main comp
                var base = N.name + " (null)", nm = base, c2 = 2;
                while (mainNames[nm]) { nm = base + " " + c2; c2++; }
                M.name = nm;
            }
            mainNames[M.name] = 1;
            // set the main null's transform from the inner one (+ crop offset), whatever copyToComp did with it
            var mtr = M.property("ADBE Transform Group");
            copyVals(tr.property("ADBE Anchor Point"), mtr.property("ADBE Anchor Point"), 0, 0);
            copyVals(tr.property("ADBE Scale"), mtr.property("ADBE Scale"), 0, 0);
            copyVals(tr.property("ADBE Rotate Z"), mtr.property("ADBE Rotate Z"), 0, 0);
            if (pos.dimensionsSeparated) {
                copyVals(tr.property("ADBE Position_0"), mtr.property("ADBE Position_0"), off[0], null);
                copyVals(tr.property("ADBE Position_1"), mtr.property("ADBE Position_1"), off[1], null);
            } else copyVals(pos, mtr.property("ADBE Position"), off[0], off[1]);
            var ref = 'comp("' + esc(comp.name) + '").layer("' + esc(M.name) + '").transform.';
            var links = [["ADBE Anchor Point", "anchorPoint"], ["ADBE Scale", "scale"], ["ADBE Rotate Z", "rotation"], ["ADBE Opacity", "opacity"]];
            if (pos.dimensionsSeparated) {
                links.push(["ADBE Position_0", "xPosition", " - " + off[0]]);
                links.push(["ADBE Position_1", "yPosition", " - " + off[1]]);
            } else links.push(["ADBE Position", "position", " - [" + off[0] + ", " + off[1] + "]"]);
            for (var j = 0; j < links.length; j++) {
                var pr = tr.property(links[j][0]);
                if (!pr) continue;
                while (pr.numKeys > 0) pr.removeKey(1);
                pr.expression = ref + links[j][1] + (links[j][2] || "");
            }
            // check: the inner null must sit exactly where it was; otherwise stop (one Ctrl+Z undoes Make)
            for (pj = 0; pj < probe.length; pj++) {
                var now1 = xfAt(N, probe[pj]), d = 0;
                for (var z = 0; z < now1.length; z++) d = Math.max(d, Math.abs(now1[z] - pv[pj][z]));
                if (d > 0.05) {
                    log("make: NULL LINK MISMATCH " + q(N.name) + " at " + sec(probe[pj]) + ": before " + pv[pj].join(",") + " after " + now1.join(",") +
                        " (main null " + q(M.name) + " pos " + mtr.property("ADBE Position").valueAtTime(probe[pj], false) + ", offset " + off.join(",") + ")");
                    throw new Error("the null " + q(N.name) + " would move (" + Math.round(d) + " px). Nothing should stay: press Ctrl+Z once, turn off 'Keep nulls in the main comp' and send me the log");
                }
            }
            try { N.comment = "PrecompKit: follows " + q(M.name) + " in " + q(comp.name) + ". Animate that one."; } catch (e) {}
            done.push(q(M.name));
        }
        var t = "";
        if (done.length) t += "nulls in the main comp: " + done.join(", ");
        if (kept.length) t += (t ? "; " : "") + "nulls left inside: " + kept.join(", ");
        return t;
    }
    // ids: layer ids in comp; returns a short text of what happened
    // Layer.id exists in AE 2022+, but CompItem has no layerByID: build one id -> index map per step.
    function idMap(comp) {
        var m = {};
        for (var i = 1; i <= comp.numLayers; i++) m[comp.layer(i).id] = i;
        return m;
    }
    function makeOne(comp, sc, ids, name, crop, margin, names, noCrop, keepNulls) {
        var map = idMap(comp);
        var idx = [], i, t0 = 1e9, t1 = -1e9, anyMB = false, anyCollapsedComp = false, any3D = false, bb, lay, oi;
        for (i = 0; i < ids.length; i++) {
            lay = map[ids[i]] ? comp.layer(map[ids[i]]) : null;
            if (!lay) throw new Error("a layer of " + q(name) + " is gone. Press Find again.");
            idx.push(lay.index);
            oi = sc.L[sc.byId[ids[i]]];
            if (oi && oi.enabled && !oi.guide && oi.hasVideo && oi.t1 > oi.t0) { t0 = Math.min(t0, oi.t0); t1 = Math.max(t1, oi.t1); }
            if (oi && oi.mb) anyMB = true;
            if (oi && oi.collapse && oi.type == "comp") anyCollapsedComp = true;
            if (oi && !oi.blendOk) anyCollapsedComp = true;
            if (oi && oi.threeD && oi.kind != "null") any3D = true;
        }
        idx.sort(function (a, b) { return a - b; });
        var cname = uniqueCompName(name, names);
        log("make: precompose " + q(cname) + " layers [" + idx.join(",") + "]");
        var nc = comp.layers.precompose(idx, cname, true);
        var outer = null;
        for (i = 1; i <= comp.numLayers; i++) { var c = comp.layer(i); try { if (c.source && c.source.id == nc.id) { outer = c; break; } } catch (e) {} }
        if (!outer) throw new Error("precompose of " + q(cname) + " gave no layer");
        log("make: settings " + q(cname));
        try { nc.motionBlur = comp.motionBlur; nc.shutterAngle = comp.shutterAngle; nc.shutterPhase = comp.shutterPhase; } catch (e) {}
        try { if (anyMB) outer.motionBlur = true; } catch (e) {}
        if (anyCollapsedComp) { log("make: collapse on " + q(cname) + " (blending mode or collapsed comp layer inside)"); try { outer.collapseTransformation = true; } catch (e) {} }
        if (any3D) {   // same size as this comp, layer at identity: 3D + Collapse renders the inner 3D layers here
            log("make: 3D + collapse on " + q(cname));
            try { nc.renderer = comp.renderer; } catch (e) {}
            outer.threeDLayer = true;
            outer.collapseTransformation = true;
            noCrop = "3D layers keep the comp size";
        }
        var note = "";
        CROP_OFF = [0, 0];
        if (crop && noCrop) note = "not cropped: " + noCrop;
        else if (crop) {
            var gb = groupBox(sc.idxOfIds(ids), sc);
            if (!gb) note = "not cropped: nothing visible";
            else if (gb.full) note = "not cropped: " + gb.why + " (its size cannot be known, so full frame)";
            else {
                log("make: crop " + q(cname));
                var res = cropComp(nc, outer, gb.box, margin, sc.W, sc.H);
                note = /^\d+x\d+ at/.test(res) ? "cropped to " + res : "not cropped: " + res;
            }
        }
        if (keepNulls) {
            var nn = keepNullsOutside(comp, nc, outer, /^cropped/.test(note) ? CROP_OFF : [0, 0]);
            if (nn) note += (note ? " \u00b7 " : "") + nn;
        }
        if (t1 > t0) {
            log("make: trim " + q(cname) + " " + sec(t0) + "-" + sec(t1));
            try { outer.inPoint = t0; outer.outPoint = t1; } catch (e) {}
        }
        log("make: done " + q(cname) + (note ? " (" + note + ")" : ""));
        return q(cname) + (note ? " \u00b7 " + note : "");
    }
    function finishScanner(sc) {
        sc.byId = {}; sc.refHolders = [];
        for (var i = 1; i <= sc.n; i++) {
            sc.byId[sc.L[i].id] = i;
            if (sc.L[i].exprs.length || sc.L[i].fxRefs.length) sc.refHolders.push(i);
        }
        sc.idxOfIds = function (ids) { var r = []; for (var k = 0; k < ids.length; k++) if (sc.byId[ids[k]]) r.push(sc.byId[ids[k]]); return r; };
    }
    function scanSync(comp, title) {
        var sc = new Scanner(comp), pr = new Progress(title, sc.n, true);
        try {
            while (!sc.step()) {
                pr.set(sc.i - 1, "Reading layer " + (sc.i - 1) + " of " + sc.n);
                if (pr.stopped) { log("stopped by user while reading"); return null; }
            }
        } finally { pr.close(); }
        finishScanner(sc);
        return sc;
    }

    // =====================================================================  UI
    function activeComp() { var c = app.project ? app.project.activeItem : null; return (c && c instanceof CompItem) ? c : null; }
    function readMargin(et) { var v = parseInt(et.text, 10); return (isNaN(v) || v < 0) ? MARGIN_DEFAULT : v; }

    function buildUI(host) {
        var win = (host instanceof Panel) ? host : new Window("palette", TITLE, undefined, { resizeable: true });
        win.orientation = "column"; win.alignChildren = ["fill", "fill"]; win.spacing = 6; win.margins = 8;
        var tp = win.add("tabbedpanel");
        tp.alignChildren = ["fill", "fill"];
        tp.preferredSize = [340, 430];

        // ---------------------------------------------------------- tab 1: Precompose
        var t1 = tp.add("tab", undefined, "Precompose");
        t1.orientation = "column"; t1.alignChildren = ["fill", "top"]; t1.margins = 10; t1.spacing = 8;
        t1.add("statictext", undefined, "Selected layers become one precomp at the size of their content. Nothing moves on screen.", { multiline: true }).preferredSize.height = 34;
        var g1 = t1.add("group"); g1.alignChildren = ["left", "center"];
        g1.add("statictext", undefined, "Name:");
        var etName = g1.add("edittext", undefined, ""); etName.characters = 22;
        etName.helpTip = "Empty = the name of the top selected layer.";
        var g2 = t1.add("group"); g2.alignChildren = ["left", "center"];
        var cbCrop1 = g2.add("checkbox", undefined, "Crop to content"); cbCrop1.value = true;
        g2.add("statictext", undefined, "Margin:");
        var etM1 = g2.add("edittext", undefined, String(MARGIN_DEFAULT)); etM1.characters = 4;
        g2.add("statictext", undefined, "px");
        cbCrop1.onClick = function () { etM1.enabled = cbCrop1.value; };
        var cbNull1 = t1.add("checkbox", undefined, "Keep nulls in the main comp (linked copy inside)"); cbNull1.value = true;
        cbNull1.helpTip = "Nulls without parent, expressions or effects stay in this comp; the precomp gets a copy that follows them, so their children move as before.";
        var cbBake1 = t1.add("checkbox", undefined, "Bake expressions to keyframes first"); cbBake1.value = false;
        var bPre = t1.add("button", undefined, "Precompose selected");
        var st1 = t1.add("edittext", undefined, "Select layers in a comp, then press the button.", { multiline: true, readonly: true });
        st1.preferredSize.height = 90;

        // ---------------------------------------------------------- tab 2: Auto Group
        var t2 = tp.add("tab", undefined, "Auto Group");
        t2.orientation = "column"; t2.alignChildren = ["fill", "top"]; t2.margins = 10; t2.spacing = 6;
        var gF = t2.add("group"); gF.alignChildren = ["left", "center"];
        var bFind = gF.add("button", undefined, "Find");
        bFind.helpTip = "Reads the active comp and suggests groups. Changes nothing in the project.";
        var stCount = gF.add("statictext", undefined, "Open a comp and press Find."); stCount.characters = 30;
        var listHost = t2.add("group");
        listHost.orientation = "column"; listHost.alignChildren = ["fill", "fill"]; listHost.alignment = ["fill", "fill"];
        listHost.minimumSize = [220, 120];
        listHost.add("statictext", undefined, "The list appears here after Find.");
        var detail = t2.add("edittext", undefined, "Double-click a line to tick / untick it. A line with \u2014 is refused; the reason is shown here.", { multiline: true, readonly: true });
        detail.preferredSize.height = 96;
        var g3 = t2.add("group"); g3.alignChildren = ["left", "center"];
        var cbCrop2 = g3.add("checkbox", undefined, "Crop to content"); cbCrop2.value = false;
        g3.add("statictext", undefined, "Margin:");
        var etM2 = g3.add("edittext", undefined, String(MARGIN_DEFAULT)); etM2.characters = 4; etM2.enabled = false;
        g3.add("statictext", undefined, "px");
        cbCrop2.onClick = function () { etM2.enabled = cbCrop2.value; };
        var cbNull2 = t2.add("checkbox", undefined, "Keep nulls in the main comp (linked copy inside)"); cbNull2.value = true;
        cbNull2.helpTip = cbNull1.helpTip; cbNull2.maximumSize.height = 24;
        var cbBake2 = t2.add("checkbox", undefined, "Bake expressions to keyframes first"); cbBake2.value = false;
        cbBake2.helpTip = "Expressions that would change inside a precomp (thisComp, index, wiggle, random) become one keyframe per frame before Make; the expression is switched off, its text stays.";
        cbBake2.maximumSize.height = 24;
        cbBake2.onClick = function () {
            BAKE.on = cbBake2.value;
            if (!S.plan.length) return;
            for (var i = 0; i < S.plan.length; i++) applyBake(S.plan[i], BAKE.on);
            stCount.text = countText();
            log("bake option " + (BAKE.on ? "on" : "off") + ": " + stCount.text);
            showList();
        };
        var bMake = t2.add("button", undefined, "Make"); bMake.enabled = false;
        bMake.alignment = ["fill", "top"]; bMake.maximumSize.height = 30; g3.maximumSize.height = 30;
        gF.maximumSize.height = 34;
        // the list keeps a fixed height; the reasons box takes all the rest, so a taller panel = a taller box
        listHost.alignment = ["fill", "top"]; listHost.maximumSize.height = 240;
        detail.alignment = ["fill", "fill"]; detail.minimumSize.height = 96;
        bMake.helpTip = "Precomposes every ticked group. One Ctrl+Z (Cmd+Z) undoes it all.";

        var foot = win.add("statictext", undefined, TITLE + " \u00b7 log: Documents/" + LOG_NAME);
        foot.alignment = ["fill", "bottom"];

        var S = { plan: [], sc: null, lb: null, listWin: null, run: null };

        // ---------- list (created fresh each time; never removeAll on an old list)
        function mark(g) { return g.blocked ? "\u2014" : (g.on ? "\u2713" : "   "); }
        function lineText(g) {
            return mark(g) + "  " + g.name + "  (" + g.idxs.length + " layers) \u00b7 " + KIND_LABEL[g.kind] +
                (g.blocked ? " \u00b7 refused: " + g.reasons[0] + (g.reasons.length > 1 ? " (+" + (g.reasons.length - 1) + " more)" : "") :
                 (g.big && !g.on ? " \u00b7 most of the comp" : "") + (g.warn && g.warn.length ? " \u00b7 warning: wiggle/random will change (" + g.warn.length + ")" : "") + (g.three ? " \u00b7 3D, check after Make" : "") +
                (BAKE.on && !g.blocked && g.bakeList.length ? " \u00b7 bakes " + g.bakeList.length + " expressions" : ""));
        }
        function detailText(g) {
            var names = [], i;
            for (i = 0; i < g.idxs.length && i < 12; i++) names.push(S.sc.L[g.idxs[i]].name);
            var t = g.name + " \u00b7 " + KIND_LABEL[g.kind] + " \u00b7 layers " + g.idxs[0] + "-" + g.idxs[g.idxs.length - 1] + "\n";
            if (g.blocked) t += "Refused because:\n- " + g.reasons.slice(0, 8).join("\n- ") + (g.reasons.length > 8 ? "\n- ... (" + (g.reasons.length - 8) + " more in the log)" : "") + "\n";
            else if (g.big) t += "Unticked: the group is more than 3/4 of the comp.\n";
            if (BAKE.on && g.bakeList.length) t += "Expressions baked to keyframes before Make: " + g.bakeList.length + "\n";
            if (g.three && !g.blocked) t += g.three + ".\n";
            if (g.warn && g.warn.length) t += "Warning (made anyway if ticked):\n- " + g.warn.slice(0, 8).join("\n- ") + (g.warn.length > 8 ? "\n- ... (" + (g.warn.length - 8) + " more in the log)" : "") + "\n";
            return t + names.join(", ") + (g.idxs.length > 12 ? ", ..." : "");
        }
        function countText() {
            var on = 0, bl = 0;
            for (var i = 0; i < S.plan.length; i++) { if (S.plan[i].blocked) bl++; else if (S.plan[i].on) on++; }
            return S.plan.length + " groups \u00b7 " + on + " ticked \u00b7 " + bl + " refused";
        }
        function updateMake() {
            var any = false;
            for (var i = 0; i < S.plan.length; i++) if (S.plan[i].on && !S.plan[i].blocked) any = true;
            bMake.enabled = any;
        }
        function wireList(lb, det) {
            lb.onChange = function () {
                if (!lb.selection) return;
                var g = S.plan[lb.selection.index];
                if (g) det.text = detailText(g);
            };
            lb.onDoubleClick = function () {
                if (!lb.selection) return;
                var at = lb.selection.index, g = S.plan[at];
                if (!g || g.blocked) return;
                g.on = !g.on;
                try { lb.items[at].text = lineText(g); } catch (e) { log("list text update failed: " + e); }
                det.text = detailText(g);
                updateMake();
            };
        }
        function openListWindow(items) {
            try { if (S.listWin) S.listWin.close(); } catch (e) {}
            var w = new Window("palette", "PrecompKit \u00b7 Auto Group list", undefined, { resizeable: true });
            w.orientation = "column"; w.alignChildren = ["fill", "fill"]; w.margins = 10;
            w.add("statictext", undefined, "The panel was too small for the list, so it opened here. Make is still in the panel.", { multiline: true });
            var lb = w.add("listbox", undefined, items);
            lb.preferredSize = [460, 320];
            var det = w.add("edittext", undefined, "", { multiline: true, readonly: true });
            det.preferredSize.height = 64;
            wireList(lb, det);
            try { if (S.plan.length) { lb.selection = 0; det.text = detailText(S.plan[0]); } } catch (e5) {}
            w.onResizing = w.onResize = function () { this.layout.resize(); };
            w.show();
            S.listWin = w; S.lb = lb;
        }
        function showList() {
            var items = [], i;
            for (i = 0; i < S.plan.length; i++) items.push(lineText(S.plan[i]));
            if (!items.length) items.push("(no groups found)");
            while (listHost.children.length) listHost.remove(listHost.children[0]);
            var lb = null, ok = false;
            try {
                lb = listHost.add("listbox", undefined, items);
                lb.alignment = ["fill", "top"];
                lb.preferredSize = [320, Math.min(240, Math.max(120, items.length * 22 + 8))];
                lb.minimumSize = [200, 120]; lb.maximumSize.height = 240;
                win.layout.layout(true);
                win.layout.resize();
                ok = (lb.items.length === items.length);
            } catch (e) { log("list: panel list failed: " + e); ok = false; }
            if (ok) {
                try { if (S.listWin) { S.listWin.close(); S.listWin = null; } } catch (e2) {}
                S.lb = lb; wireList(lb, detail);
                try { if (S.plan.length) { lb.selection = 0; detail.text = detailText(S.plan[0]); } } catch (e4) {}
                log("list: shown in panel, " + items.length + " lines");
            } else {
                log("list: opening the list window");
                openListWindow(items);
            }
            updateMake();
        }

        // ---------- Find (read only, in slices)
        function setBusy(b) { bFind.enabled = !b; bPre.enabled = !b; if (b) bMake.enabled = false; }
        function endFind(sc, why) {
            var run = S.run; S.run = null;
            if (run && run.pr) run.pr.close();
            setBusy(false);
            if (why) { S.plan = []; S.sc = null; stCount.text = why; log("find: " + why); updateMake(); return; }
            S.sc = sc;
            S.plan = run.plan;
            stCount.text = countText();
            log("find: " + stCount.text + " (" + (now() - run.start) + " ms)");
            detail.text = LOG.off ? "Log is off: turn on Edit > Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network." :
                "Double-click a line to tick / untick it. Select a line to see its layers or why it is refused.";
            showList();
        }
        function tick() {
            var run = S.run;
            if (!run) return;
            if (findSlice(run)) { endFind(run.sc, null); return; }
            if (S.run === run) schedule();
        }
        // one slice of Find: read layers, then group, then check the groups. true = finished
        function findSlice(run) {
            var sc = run.sc, t = now(), done = false;
            try {
                if (sc.comp.numLayers != sc.n) { endFind(null, "The comp changed during Find. Press Find again."); return false; }
                if (run.phase == "read") {
                    while (!done && now() - t < SLICE_MS) done = sc.step();
                    run.pr.set(sc.i - 1, "Reading layer " + (sc.i - 1) + " of " + sc.n);
                    if (done) {
                        finishScanner(sc);
                        log("find: grouping");
                        run.plan = buildGroups(sc, run.sel);
                        log("find: " + run.plan.length + " groups to check");
                        run.phase = "check"; run.ci = 0;
                        try { run.pr.bar.maxvalue = Math.max(1, run.plan.length); run.pr.bar.value = 0; } catch (e0) {}
                    }
                } else {
                    while (run.ci < run.plan.length && now() - t < SLICE_MS) { checkPlanItem(run.plan[run.ci], sc); run.ci++; }
                    run.pr.set(run.ci, "Checking group " + run.ci + " of " + run.plan.length);
                    if (run.ci >= run.plan.length) return true;
                }
            } catch (e) { endFind(null, "Find stopped: " + e.toString() + (e.line ? " (line " + e.line + ")" : "")); return false; }
            if (run.pr.stopped) { endFind(null, "Find stopped. Nothing was changed."); return false; }
            return false;
        }
        function schedule() {
            G.__PrecompKit_tick = tick;
            app.scheduleTask("try{$.global.__PrecompKit_tick();}catch(e){}", 10, false);
        }
        bFind.onClick = function () {
            var comp = activeComp();
            if (!comp) { alert("Open a comp first (click in its timeline), then press Find.", TITLE); return; }
            logStart("Find", comp);
            var sel = [], s = comp.selectedLayers;
            for (var i = 0; i < s.length; i++) sel.push(s[i].index);
            sel.sort(function (a, b) { return a - b; });
            S.plan = []; S.sc = null;
            setBusy(true);
            stCount.text = "Reading " + comp.numLayers + " layers...";
            S.run = { sc: new Scanner(comp), pr: new Progress("PrecompKit \u00b7 Find", comp.numLayers, true), sel: sel, start: now(), phase: "read" };
            try { schedule(); }
            catch (e) {   // no scheduleTask: run the same slices in one go, with the progress palette
                log("find: scheduleTask failed (" + e + "), running in one go");
                var run = S.run;
                while (S.run === run) { if (findSlice(run)) { endFind(run.sc, null); break; } }
            }
        };

        // ---------- Make (one undo group)
        bMake.onClick = function () {
            var comp = activeComp(), sc = S.sc, i, k;
            log("make: button pressed (" + S.plan.length + " groups in the list, comp " + (comp ? q(comp.name) : "none") + ")");
            if (!sc) { alert("Press Find first. (Make works on the list of the last Find.)", TITLE); return; }
            if (!comp || comp.id != sc.compId) { alert("Open the comp you ran Find on, then press Make.", TITLE); return; }
            if (comp.numLayers != sc.n) { alert("The comp changed after Find. Press Find again.", TITLE); return; }
            var now0 = idMap(comp);
            for (i = 1; i <= sc.n; i++) if (!now0[sc.L[i].id]) { alert("The comp changed after Find. Press Find again.", TITLE); return; }
            var todo = [];
            for (i = 0; i < S.plan.length; i++) if (S.plan[i].on && !S.plan[i].blocked) todo.push(S.plan[i]);
            if (!todo.length) { alert("No line is ticked. Double-click a line to tick it (lines with \u2014 are refused).", TITLE); return; }
            var crop = cbCrop2.value, margin = readMargin(etM2), out = [], err = null;
            logStart("Make " + todo.length + " groups" + (crop ? ", crop margin " + margin : ""), comp);
            var pr = new Progress("PrecompKit \u00b7 Make", todo.length, true);
            app.beginUndoGroup("PrecompKit: Make precomps");
            try {
                var names = projectNames();
                for (i = 0; i < todo.length; i++) {
                    if (pr.stopped) { out.push("Stopped by you after " + i + " of " + todo.length + "."); log("make: stopped by user"); break; }
                    pr.set(i, "Group " + (i + 1) + " of " + todo.length + ": " + todo[i].name);
                    var baked = (BAKE.on && todo[i].bakeList.length) ? bakeGroup(comp, sc, todo[i].bakeList, pr) : 0;
                    out.push(makeOne(comp, sc, todo[i].ids, todo[i].name, crop, margin, names, todo[i].noCrop, cbNull2.value) +
                        (baked ? " \u00b7 " + baked + " expressions baked to keyframes" : ""));
                }
                if (i == todo.length) pr.set(todo.length, "Done");
            } catch (e) {
                err = e.toString() + (e.line ? " (line " + e.line + ")" : "");
                log("make: ERROR " + err);
            } finally {
                app.endUndoGroup();
                pr.close();
            }
            S.plan = []; S.sc = null; bMake.enabled = false;
            while (listHost.children.length) listHost.remove(listHost.children[0]);
            listHost.add("statictext", undefined, "Made. Press Find for a new list.");
            try { if (S.listWin) { S.listWin.close(); S.listWin = null; } } catch (e3) {}
            win.layout.layout(true);
            stCount.text = out.length + " made" + (err ? " \u00b7 error" : "");
            detail.text = (err ? "Error: " + err + "\nWhat was made before it stays; one Ctrl+Z undoes it all.\n" : "One Ctrl+Z (Cmd+Z) undoes all of it.\n") + out.join("\n");
            if (err) alert("Make stopped: " + err + "\n\nPlease send the message, a screenshot of the whole panel and the last lines of Documents/" + LOG_NAME + ".", TITLE);
        };

        // ---------- Precompose selected (one undo group)
        bPre.onClick = function () {
            var comp = activeComp();
            if (!comp) { alert("Open a comp and select layers first.", TITLE); return; }
            var s = comp.selectedLayers;
            if (!s.length) { alert("Select the layers to precompose.", TITLE); return; }
            logStart("Precompose " + s.length + " selected", comp);
            var sc = null, i;
            try { sc = scanSync(comp, "PrecompKit \u00b7 Reading"); }
            catch (e) { st1.text = "Reading stopped: " + e + (e.line ? " (line " + e.line + ")" : ""); log("precompose: ERROR " + st1.text); return; }
            if (!sc) { st1.text = "Stopped. Nothing was changed."; return; }
            var U = buildUnits(sc), sel = [];
            for (i = 0; i < s.length; i++) sel.push(s[i].index);
            var idxs = expand(sel, U), added = idxs.length - sel.length;
            var reasons = checkGroup(idxs, sc), bakeNow = cbBake1.value && reasons.bake.length > 0;
            if (cbBake1.value) { var r2 = reasons.hard.slice(0); r2.sizeUse = reasons.sizeUse; r2.three = reasons.three; r2.warn = []; r2.bake = reasons.bake; reasons = r2; }
            log("precompose: " + idxs.length + " layers (" + added + " added: parents / children / mattes), " + reasons.length + " warnings");
            if (reasons.length) {
                var msg = "The picture could change:\n- " + reasons.slice(0, 8).join("\n- ") + (reasons.length > 8 ? "\n- ..." : "") + "\n\nPrecompose anyway?";
                if (!confirm(msg, true, TITLE)) { st1.text = "Cancelled. Nothing was changed.\n" + reasons.join("\n"); log("precompose: cancelled"); return; }
            }
            var ids = [];
            for (i = 0; i < idxs.length; i++) ids.push(sc.L[idxs[i]].id);
            var name = trimStr(etName.text) || sc.L[idxs[0]].name;
            var res = "", err = null;
            app.beginUndoGroup("PrecompKit: Precompose");
            try { if (bakeNow) log("precompose: baked " + bakeGroup(comp, sc, reasons.bake, null) + " expressions"); res = makeOne(comp, sc, ids, name, cbCrop1.value, readMargin(etM1), projectNames(), reasons.sizeUse ? "an expression reads the comp width / height" : "", cbNull1.value); }
            catch (e2) { err = e2.toString() + (e2.line ? " (line " + e2.line + ")" : ""); log("precompose: ERROR " + err); }
            finally { app.endUndoGroup(); }
            if (err) { st1.text = "Error: " + err; alert("Precompose stopped: " + err + "\n\nPlease send the message, a screenshot of the whole panel and the last lines of Documents/" + LOG_NAME + ".", TITLE); return; }
            st1.text = "Made " + res + "\n" + idxs.length + " layers" + (added ? " (" + added + " added so parents, children and mattes stay together)" : "") +
                ". One Ctrl+Z undoes it." + (reasons.length ? "\nWarnings: " + reasons.join("; ") : "") + (reasons.warn.length ? "\nWill move differently: " + reasons.warn.join("; ") : "") + (reasons.three ? "\n" + reasons.three + "." : "");
        };

        // every button: an error is always shown and logged, never swallowed by the panel
        function safe(fn, what) {
            return function () {
                try { fn(); }
                catch (e) {
                    var m = e.toString() + (e.line ? " (line " + e.line + ")" : "");
                    log(what + ": UNCAUGHT " + m);
                    alert(what + " stopped: " + m + "\n\nPlease send this message, a screenshot of the whole panel and the last lines of Documents/" + LOG_NAME + ".", TITLE);
                }
            };
        }
        bFind.onClick = safe(bFind.onClick, "Find");
        bMake.onClick = safe(bMake.onClick, "Make");
        bPre.onClick = safe(bPre.onClick, "Precompose");
        win.onResizing = win.onResize = function () { try { this.layout.resize(); } catch (e) {} };
        tp.selection = t1;
        win.layout.layout(true);
        return win;
    }

    var ui = buildUI(thisObj);
    if (ui instanceof Window) { ui.center(); ui.show(); }

})(this);
