//@target illustrator
/*
    AI → AE Prep  ·  Illustrator script by Panos Lambrakis (panlamb.github.io/portfolio)

    Turns an Illustrator storyboard into files that After Effects can animate.
    For every artboard it saves a clean .ai where every object sits on its own named layer,
    in the original stacking order, ready for File > Import > Composition – Retain Layer Sizes.

    Your original file is never changed: the script works on a copy.
    Guide: AI_to_AE_Prep_GUIDE.txt (next to this file).

    Free to use in personal and commercial projects. Please don't resell or re-upload it;
    link to panlamb.github.io/portfolio/tools/ instead.
*/
(function () {
    var SCRIPT_NAME = "AI → AE Prep";
    var VERSION = "3.21";

    var PROG = null, BATCH = "";

    var CANCEL = false, CANCEL_ERR = "__AI2AE_CANCEL__";
    function isCancel(e) { return CANCEL || (e && e.message === CANCEL_ERR); }
    function checkCancel() {
        if (!CANCEL) {
            try { if (ScriptUI.environment.keyboardState.keyName === "Escape") CANCEL = true; } catch (e) {}
        }
        if (CANCEL) {
            if (PROG) { try { PROG.hint.text = "Stopping\u2026"; PROG.t2.text = "Stopping… closing the current file without saving"; PROG.w.update(); } catch (e) {} }
            throw new Error(CANCEL_ERR);
        }
    }
    function progOpen(total) {
        try {
            var w = new Window("palette", "AI \u2192 AE Prep  v" + VERSION, undefined, { closeButton: false });
            w.alignChildren = "fill";
            var t1 = w.add("statictext", undefined, " "); t1.preferredSize.width = 420;
            var bar = w.add("progressbar", undefined, 0, Math.max(1, total)); bar.preferredSize.width = 420;
            var t2 = w.add("statictext", undefined, " "); t2.preferredSize.width = 420;
            // v3.16: no Stop button. Illustrator does not deliver clicks to this window while the script works (Panos's
            // test), so the button did nothing. The Esc key is read directly from the keyboard and works.
            var hint = w.add("statictext", undefined, "To stop: press and hold the Esc key for a second.");
            try { hint.graphics.font = ScriptUI.newFont(hint.graphics.font.name, "BOLD", hint.graphics.font.size); } catch (eF) {}
            w.show();
            PROG = { w: w, t1: t1, t2: t2, bar: bar, stop: null, hint: hint, total: Math.max(1, total), last: 0, t0: new Date().getTime() };
        } catch (e) { PROG = null; }
    }
    function progStep(i, label) {           
        if (PROG) {
            PROG.bar.value = i;
            var pc = Math.round(100 * i / PROG.total);
            PROG.t1.text = BATCH + label + "  \u00B7  " + pc + "%"; PROG.t2.text = " ";
            try { PROG.w.update(); } catch (e) {}
        }
        checkCancel();
    }
    function progTick(label) {              
        checkCancel();                      // v3.16: Esc is read on every call, not only on screen refreshes
        if (!PROG) return;
        var now = new Date().getTime();
        if (now - PROG.last < 200) return;
        PROG.last = now;
        var sec = Math.round((now - PROG.t0) / 1000);
        PROG.t2.text = Math.floor(sec / 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60) + "  \u00B7  " + label;
        try { PROG.w.update(); } catch (e) {}
        checkCancel();
    }
    function progClose() { if (PROG) { try { PROG.w.close(); } catch (e) {} PROG = null; } }

    var SETTINGS_FILE = new File(Folder.userData.fsName + "/AI_to_AE_Prep_settings.txt");
    function loadSettings() {
        var f = SETTINGS_FILE;
        if (!f.exists) return {};
        try {
            f.encoding = "UTF-8";
            if (!f.open("r")) return {};
            var txt = f.read(); f.close();
            var o = eval("(" + txt + ")");   
            return (o && typeof o === "object") ? o : {};
        } catch (e) { return {}; }
    }
    function saveSettings(o) {
        try {
            var keep = {};
            for (var k in o) if (o.hasOwnProperty(k) && k !== "outPath") keep[k] = o[k];
            var f = SETTINGS_FILE;
            f.encoding = "UTF-8";
            if (f.open("w")) { f.write(jsonStr(keep)); f.close(); }
        } catch (e) {}
    }

    var MAX_DIR = 235, MAX_FILE = 250;
    // v3.8: default output = the source file's own folder (users asked for it); the names end in "_AE".
    // Only when that folder's path leaves no room for file names under the Windows limit, a "<name>_AE" folder on the
    // Desktop is proposed instead.
    function defaultOutFolder(src) {
        var dir = src.parent;
        if (dir.fsName.length <= MAX_DIR && MAX_FILE - dir.fsName.length - 1 >= 24) return dir;
        return new Folder(Folder.desktop.fsName + "/" + shortBase(baseName(src), 30) + "_AE");
    }

    // File name that fits the limit: <file>_01_<artboard>_AE.ai (several artboards) or <file>_AE.ai (one).
    // The artboard name shortens first, then the file name. "_01" (artboard number) and "_AE.ai" always stay.
    function fitName(base, num, abName, room) {
        var fixed = (num ? "_" + num : "") + "_AE.ai";
        var abPart = num && abName ? "_" + abName : "";
        if (base.length + abPart.length + fixed.length <= room) return base + (num ? "_" + num + abPart : "") + "_AE.ai";
        var left = room - fixed.length;
        var b = shortBase(base, Math.max(4, Math.ceil(left * 0.6)));
        var aLen = left - b.length - 1;
        var ab = num && abName && aLen >= 3 ? "_" + shortBase(abName, aLen) : "";
        if (b.length + ab.length + fixed.length > room) b = shortBase(b, Math.max(1, room - fixed.length - ab.length));
        return b + (num ? "_" + num + ab : "") + "_AE.ai";
    }

    function shortBase(s, n) { s = String(s); return s.length > n ? s.substr(0, n).replace(/[\s_\-\.]+$/, "") : s; }

    // ------------------------------------------------------------------ helpers

    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

    function sanitize(s, maxLen) {

        s = trim(String(s).replace(/[\r\n\t\u0003]+/g, " ").replace(/\s{2,}/g, " ").replace(/\[/g, "(").replace(/\]/g, ")"));
        if (maxLen && s.length > maxLen) s = trim(s.substr(0, maxLen));
        return s;
    }

    function fileSafe(s) {
        return sanitize(s, 50).replace(/[\/\\:\*\?"<>\|]+/g, "-");
    }

    function baseName(f) {
        var n = decodeURI(f.name);
        var i = n.lastIndexOf(".");
        return i > 0 ? n.substr(0, i) : n;
    }

    function ext(f) {
        var n = f.name;
        var i = n.lastIndexOf(".");
        return i > 0 ? n.substr(i) : ".ai";
    }

    function pad(n) { return (n < 10 ? "0" : "") + n; }

    var TAG = "__ai2ae__";
    var TAG_DEL = TAG + "del";
    var TAG_ORIG = TAG + "orig";
    var TAG_LEAF = TAG + "leaf_";
    var TAG_FX = TAG + "fx";        
    var TAG_FXSRC = TAG + "fxsrc";  

    var SPLIT_BLEND = false;

    function blendTag(m) {
        switch (m) {
            case BlendModes.MULTIPLY: return "multiply";
            case BlendModes.SCREEN: return "screen";
            case BlendModes.OVERLAY: return "overlay";
            case BlendModes.SOFTLIGHT: return "soft-light";
            case BlendModes.HARDLIGHT: return "hard-light";
            case BlendModes.COLORDODGE: return "color-dodge";
            case BlendModes.COLORBURN: return "color-burn";
            case BlendModes.DARKEN: return "darken";
            case BlendModes.LIGHTEN: return "lighten";
            case BlendModes.DIFFERENCE: return "difference";
            case BlendModes.EXCLUSION: return "exclusion";
            case BlendModes.HUE: return "hue";
            case BlendModes.SATURATIONBLEND: return "saturation";
            case BlendModes.COLORBLEND: return "color";
            case BlendModes.LUMINOSITY: return "luminosity";
            default: return "";
        }
    }

    function hasBlendedDescendant(g) {
        for (var i = 0; i < g.pageItems.length; i++) {
            var it = g.pageItems[i];
            if (it.blendingMode !== BlendModes.NORMAL) return true;
            if (it.typename === "GroupItem" && !it.clipped && hasBlendedDescendant(it)) return true;
        }
        return false;
    }

    function sweepTagged(doc, tag) {
        var n = 0;
        for (var i = doc.pageItems.length - 1; i >= 0; i--) {
            var it = doc.pageItems[i];
            if (safe(function () { return it.note; }, "") === tag) {
                if (safe(function () { it.remove(); return true; }, false)) n++;
            }
        }
        return n;
    }

    function removeEmptyGroups(doc) {
        for (var pass = 0; pass < 20; pass++) {
            var removed = 0;
            for (var i = doc.groupItems.length - 1; i >= 0; i--) {
                var g = doc.groupItems[i];
                if (g.pageItems.length === 0) { g.remove(); removed++; }
            }
            if (!removed) break;
        }
    }

    function collectAll(doc, markExists) {
        var leaves = [];
        for (var i = 0; i < doc.layers.length; i++) {
            collectLeaves(doc.layers[i], rootContext(doc.layers[i], markExists), leaves);
        }
        return leaves;
    }

    function intersects(b, r) {
        // bounds/rect: [left, top, right, bottom] — y grows upwards
        return b[0] < r[2] && b[2] > r[0] && b[1] > r[3] && b[3] < r[1];
    }

    function safe(fn, fallback) {
        try { return fn(); } catch (e) { if (isCancel(e)) throw e; return fallback; }
    }

    function clipPathOf(g) {
        for (var i = 0; i < g.pageItems.length; i++) {
            var p = g.pageItems[i];
            if (p.typename === "PathItem" && p.clipping) return p;
            if (p.typename === "CompoundPathItem" && safe(function () { return p.pathItems.length > 0 && p.pathItems[0].clipping; }, false)) return p;
        }
        return null;
    }

    function artBounds(it) {
        if (it.typename === "GroupItem" && it.clipped) {
            var cp = clipPathOf(it);
            if (cp) { var cb = safe(function () { return cp.geometricBounds; }, null); if (cb) return cb; }
        }
        return safe(function () { return it.visibleBounds; }, null);
    }

    var OFF_MIN = 0.02;      
    var OFF_MIN_FAR = 0.15;  
    function isOffArtboard(b, r) {
        var f = overlapFrac(b, r);
        if (f < OFF_MIN) return true;
        var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        var centerIn = cx >= r[0] && cx <= r[2] && cy <= r[1] && cy >= r[3];
        return !centerIn && f < OFF_MIN_FAR;
    }
    function overlapFrac(b, r) {
        var bw = Math.max(b[2] - b[0], 0.5), bh = Math.max(b[1] - b[3], 0.5); 
        var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        var l = cx - bw / 2, rt = cx + bw / 2, t = cy + bh / 2, bt = cy - bh / 2;
        var w = Math.min(rt, r[2]) - Math.max(l, r[0]);
        var h = Math.min(t, r[1]) - Math.max(bt, r[3]);
        if (w <= 0 || h <= 0) return 0;
        return (w * h) / (bw * bh);
    }

    function groupHasOwnEffect(g) {
        if (g.clipped || g.pageItems.length === 0) return false;
        var gb = safe(function () { return g.visibleBounds; }, null);
        if (!gb) return false;
        var u = null;
        for (var i = 0; i < g.pageItems.length; i++) {
            var b = safe(function () { return g.pageItems[i].visibleBounds; }, null);
            if (!b) return false;
            if (!u) u = [b[0], b[1], b[2], b[3]];
            else { u[0] = Math.min(u[0], b[0]); u[1] = Math.max(u[1], b[1]); u[2] = Math.max(u[2], b[2]); u[3] = Math.min(u[3], b[3]); }
        }
        return Math.max(u[0] - gb[0], gb[1] - u[1], gb[2] - u[2], u[3] - gb[3]) > 1;
    }

    var ORDER_WARN = false;
    function layerChildren(L) {
        var items = [], subs = [], i;
        for (i = 0; i < L.pageItems.length; i++) items.push({ obj: L.pageItems[i], isLayer: false, k: i });
        for (i = 0; i < L.layers.length; i++) subs.push({ obj: L.layers[i], isLayer: true, k: i });
        if (!items.length || !subs.length) return items.concat(subs);
        var all = items.concat(subs), seen = {}, ok = true;
        for (i = 0; i < all.length; i++) {
            var o = all[i].obj;
            all[i].z = safe(function () { return o.zOrderPosition; }, null);
            if (all[i].z === null || seen[all[i].z]) { ok = false; break; }
            seen[all[i].z] = true;
        }
        if (ok) {

            var dir = 0;
            if (items.length > 1) dir = items[0].z > items[items.length - 1].z ? 1 : -1;
            else if (subs.length > 1) dir = subs[0].z > subs[subs.length - 1].z ? 1 : -1;
            else dir = 1; 
            all.sort(function (a, b) { return dir * (b.z - a.z); });
            var li = -1, ls = -1;
            for (i = 0; i < all.length; i++) {
                if (all[i].isLayer) { if (all[i].k < ls) ok = false; ls = all[i].k; }
                else { if (all[i].k < li) ok = false; li = all[i].k; }
            }
            if (ok) return all;
        }
        ORDER_WARN = true;
        return items.concat(subs);
    }

    function isAxisRect(p) {
        if (p && p.typename === "CompoundPathItem") {
            if (safe(function () { return p.pathItems.length; }, 0) !== 1) return false;
            p = p.pathItems[0];
        }
        if (!p || p.typename !== "PathItem" || !p.closed) return false;
        var n = p.pathPoints.length;
        if (n < 4) return false;
        for (var i = 0; i < n; i++) {
            var a = p.pathPoints[i], b = p.pathPoints[(i + 1) % n];
            var A = a.anchor, B = b.anchor;
            if (Math.abs(a.leftDirection[0] - A[0]) + Math.abs(a.leftDirection[1] - A[1]) +
                Math.abs(a.rightDirection[0] - A[0]) + Math.abs(a.rightDirection[1] - A[1]) > 0.01) return false;
            if (Math.abs(A[0] - B[0]) > 0.05 && Math.abs(A[1] - B[1]) > 0.05) return false;
        }
        return true;
    }

    function coversArtboard(ab, cb) {
        var tx = Math.max(2, (ab[2] - ab[0]) * 0.015), ty = Math.max(2, (ab[1] - ab[3]) * 0.015);
        return cb[0] <= ab[0] + tx && cb[2] >= ab[2] - tx && cb[1] >= ab[1] - ty && cb[3] <= ab[3] + ty;
    }

    function fillsBounds(p, b) {
        var box = (b[2] - b[0]) * (b[1] - b[3]);
        if (!(box > 0)) return false;
        var a = safe(function () {
            if (p.typename === "PathItem") return Math.abs(p.area);
            var t = 0;
            for (var k = 0; k < p.pathItems.length; k++) t += p.pathItems[k].area;
            return Math.abs(t);
        }, -1);
        return a < 0 ? true : a >= 0.95 * box;
    }

    function inside(b, r) { return b[0] >= r[0] - 0.5 && b[2] <= r[2] + 0.5 && b[1] <= r[1] + 0.5 && b[3] >= r[3] - 0.5; }

    function liftTextsFromClipGroups(doc) {
        var n = 0;
        for (var gi = doc.groupItems.length - 1; gi >= 0; gi--) {
            var g = doc.groupItems[gi];
            if (!g.clipped || g.opacity < 99.9 || g.blendingMode !== BlendModes.NORMAL) continue;
            var cp = clipPathOf(g);
            if (!isAxisRect(cp)) continue;
            var cb = cp.geometricBounds, run = [];
            for (var k = 0; k < g.pageItems.length; k++) {
                var c = g.pageItems[k];
                if (c === cp || (c.typename === "PathItem" && c.clipping)) continue;
                if (c.typename !== "TextFrame") break;   
                var vb = safe(function () { return c.visibleBounds; }, null);
                if (!vb || !inside(vb, cb)) break;
                run.push(c);
            }
            for (var r = 0; r < run.length; r++) {      
                if (safe(function () { run[r].move(g, ElementPlacement.PLACEBEFORE); return true; }, false)) n++;
            }
        }
        return n;
    }

    var RE_MATTE_PAIR = /^M\d+ /;
    var RE_MATTE_CONTENT = /^M\d+ .* \u00B7 content \u2192 /;

    function isMatteContent(it) {
        return RE_MATTE_CONTENT.test(safe(function () { return it.name; }, ""));
    }

    function inClipGroup(it) {
        var p = safe(function () { return it.parent; }, null);
        while (p && p.typename === "GroupItem") {
            if (p.clipped) return true;
            p = safe(function () { return p.parent; }, null);
        }
        return false;
    }

    function paintMatte(m) {
        var white = new RGBColor(); white.red = 255; white.green = 255; white.blue = 255;
        var paths = [], k;
        if (m.typename === "CompoundPathItem") { for (k = 0; k < m.pathItems.length; k++) paths.push(m.pathItems[k]); }
        else paths.push(m);
        for (k = 0; k < paths.length; k++) {
            var q = paths[k];
            safe(function () { q.clipping = false; });
            q.filled = true; q.fillColor = white; q.stroked = false;
        }
        safe(function () { m.opacity = 100; m.blendingMode = BlendModes.NORMAL; });
    }

    function unclip(g, cp) {
        if (!safe(function () { g.clipped = false; return true; }, false)) return false;
        safe(function () { cp.remove(); });
        return true;
    }

    // v3.19: an M pair is made only where the clipping group becomes its own layer: directly on a layer that is split,
    // or in a group that opens (TAG_ORIG). Anywhere else (a layer kept as one piece, a group that stays a group) the
    // mask stays a mask: a white MATTE there would show and could not be hidden (Panos's test of 3.17).
    function atSplitSpot(it, keepSet) {
        if (keepSet && keepSet[rootLayerName(it)] === true) return false;
        var p = safe(function () { return it.parent; }, null);
        if (!p) return false;
        if (p.typename === "Layer") return true;
        return p.typename === "GroupItem" && safe(function () { return p.note; }, "") === TAG_ORIG;
    }

    function handleClipGroups(doc, abRect, mode, stats, keepSet) {
        if (mode === "keep") return;
        var list = [], i;
        for (i = 0; i < doc.groupItems.length; i++) if (doc.groupItems[i].clipped) list.push(doc.groupItems[i]);
        for (i = 0; i < list.length; i++) {
            var g = list[i];
            var cp = clipPathOf(g);
            if (!cp) continue;                       
            var cb = safe(function () { return cp.geometricBounds; }, null);
            if (!cb) continue;

            if (coversArtboard(abRect, cb) && (isAxisRect(cp) || fillsBounds(cp, cb))) {
                if (unclip(g, cp)) {
                    stats.clipReleased = (stats.clipReleased || 0) + 1;
                    // v3.19: now a plain group; on a split layer (level 1) it opens like any small group
                    var gp = safe(function () { return g.parent; }, null);
                    if (gp && gp.typename === "Layer" && gp.parent && gp.parent.typename === "Document" &&
                        atSplitSpot(g, keepSet) && g.pageItems.length <= SPLIT_LIMIT) g.note = TAG_ORIG;
                }
                continue;
            }
            if (mode !== "matte" || inClipGroup(g)) continue;
            if (!atSplitSpot(g, keepSet)) { stats.clipKeptInWhole = (stats.clipKeptInWhole || 0) + 1; continue; }   // v3.19
            var abA = (abRect[2] - abRect[0]) * (abRect[1] - abRect[3]);
            var ix = Math.min(cb[2], abRect[2]) - Math.max(cb[0], abRect[0]), iy = Math.min(cb[1], abRect[1]) - Math.max(cb[3], abRect[3]);

            if (ix > 0 && iy > 0 && ix * iy > 0.8 * abA) {
                stats.bigKept = stats.bigKept || [];
                stats.bigKept.push(Math.round(cb[2] - cb[0]) + "x" + Math.round(cb[1] - cb[3]));
                continue;
            }
            stats.matteInfo = stats.matteInfo || [];
            stats.matteInfo.push(Math.round(cb[2] - cb[0]) + "x" + Math.round(cb[1] - cb[3]) + " " + cp.typename.replace("Item", "") +
                (cp.typename === "PathItem" ? " " + cp.pathPoints.length + "pt" : ""));
            var base = sanitize(safe(function () { return g.name; }, ""), 30);
            if (base === "") base = "mask " + (i + 1);
            var m = safe(function () { return cp.duplicate(g, ElementPlacement.PLACEBEFORE); }, null); 
            if (!m) continue;
            paintMatte(m);
            if (!unclip(g, cp)) { safe(function () { m.remove(); }); continue; }
            stats.clipMatte = (stats.clipMatte || 0) + 1;
            var mid = "M" + stats.clipMatte;
            m.name = mid + " MATTE \u00B7 " + base;
            g.name = mid + " " + base + " \u00B7 content \u2192 Alpha Matte: " + mid + " MATTE";
        }
    }

    function growArtboard(doc, stats) {
        var ab = doc.artboards[0], r = ab.artboardRect;
        var W = r[2] - r[0], H = r[1] - r[3];
        var u = null;
        for (var i = 0; i < doc.layers.length; i++) {
            var L = doc.layers[i];
            for (var j = 0; j < L.pageItems.length; j++) {
                var b = artBounds(L.pageItems[j]);
                if (!b) continue;
                if (!u) u = [b[0], b[1], b[2], b[3]];
                else { u[0] = Math.min(u[0], b[0]); u[1] = Math.max(u[1], b[1]); u[2] = Math.max(u[2], b[2]); u[3] = Math.min(u[3], b[3]); }
            }
        }
        if (!u) return;

        var L0 = Math.ceil(Math.max(0, r[0] - u[0])), T0 = Math.ceil(Math.max(0, u[1] - r[1]));
        var R0 = Math.ceil(Math.max(0, u[2] - r[2])), B0 = Math.ceil(Math.max(0, r[3] - u[3]));
        if (L0 + T0 + R0 + B0 < 1) return;

        var w0 = Math.round(W), h0 = Math.round(H);
        var GL = doc.layers.add();
        GL.name = "frame · guides";
        var g = GL.pathItems.rectangle(r[1], r[0], W, H);
        g.filled = false; g.stroked = false;
        safe(function () { g.guides = true; });
        GL.locked = true;

        var FL = doc.layers.add(); 
        var fr = FL.pathItems.rectangle(r[1], r[0], W, H);
        var mag = new RGBColor(); mag.red = 255; mag.green = 0; mag.blue = 255;
        fr.filled = false; fr.stroked = true; fr.strokeWidth = 2; fr.strokeColor = mag;
        fr.name = "frame " + w0 + "x" + h0;
        FL.name = "FRAME " + w0 + "x" + h0 + " @" + L0 + "," + T0 + " · the frame: Composition Settings " + w0 + "x" + h0;
        ab.artboardRect = [r[0] - L0, r[1] + T0, r[2] + R0, r[3] - B0];
        FL.visible = false;
        stats.grow = [L0, T0, R0, B0];
        stats.frameW = w0; stats.frameH = h0;
        stats.compW = Math.round(W + L0 + R0); stats.compH = Math.round(H + T0 + B0);
    }

    function whereIs(tf) {
        var p = safe(function () { return tf.parent; }, null);
        if (!p) return "?";
        if (p.typename === "Layer") return "on the same layer as " + (p.pageItems.length - 1) + " other objects";
        if (p.typename === "GroupItem") return p.clipped ? "inside a clipping group" : "inside a group";
        return "inside " + p.typename;
    }

    // v3.19: inside an expand result (group with its own effect) only the first level opens, and only small groups.
    function markOrigOne(g) {
        for (var i = 0; i < g.pageItems.length; i++) {
            var c = g.pageItems[i];
            if (c.typename === "GroupItem" && !c.clipped && c.pageItems.length <= SPLIT_LIMIT) c.note = TAG_ORIG;
        }
    }

    function missingLinks(doc) {
        var out = [];
        for (var i = 0; i < doc.placedItems.length; i++) {
            var p = doc.placedItems[i];
            var f = safe(function () { return p.file; }, null);
            if (!f || !f.exists) out.push(p.name !== "" ? p.name : (f ? decodeURI(f.name) : "linked image " + (i + 1)));
        }
        return out;
    }

    // ------------------------------------------------------------------ dialog

    // v3.19 (Panos, after 3.18: "it got confusing"): split like Illustrator's "Release to Layers (Sequence)", two
    // levels at most.
    //   level 1: each object of a layer gets its own layer (dialog: ticked; layers with more than SPLIT_LIMIT objects
    //            on the artboard start unticked = ONE layer; the user changes the ticks).
    //   level 2: a group (or sublayer) among them opens once more, only if it has up to SPLIT_LIMIT objects.
    //   deeper:  never. Groups stay groups; finer splits are the motion designer's job, by hand.
    var SPLIT_LIMIT = 10;
    function thousands(n) {
        var t = String(n), out = "";
        while (t.length > 3) { out = "," + t.substr(t.length - 3) + out; t = t.substr(0, t.length - 3); }
        return t + out;
    }
    function layerHas(L, r) {                    // visible layer L (or a sublayer) has something on artboard r (null: anywhere)
        var k;
        try { if (!L.visible) return false; } catch (eV) {}
        for (k = 0; k < L.pageItems.length; k++) {
            if (!r) return true;
            var hit = safe(function () { return intersects(L.pageItems[k].geometricBounds, r); }, false);
            if (hit) return true;
        }
        for (k = 0; k < L.layers.length; k++) if (layerHas(L.layers[k], r)) return true;
        return false;
    }
    function objectsOn(L, r) {                   // level-1 objects of layer L on artboard r
        var out = [], k;
        for (k = 0; k < L.pageItems.length; k++) {
            var it = L.pageItems[k];
            if (!r || safe(function () { return intersects(it.geometricBounds, r); }, false)) out.push(it);
        }
        for (k = 0; k < L.layers.length; k++) if (layerHas(L.layers[k], r)) out.push(L.layers[k]);
        return out;
    }
    function piecesOf(o) {                       // how many AE layers one level-1 object gives when its layer is split
        var n;
        if (o.typename === "Layer") { n = o.pageItems.length + o.layers.length; return (n >= 1 && n <= SPLIT_LIMIT) ? n : 1; }
        if (o.typename === "GroupItem") {
            if (o.clipped) return 2;             // M pair: content + hidden MATTE
            n = o.pageItems.length;
            return (n >= 1 && n <= SPLIT_LIMIT) ? n : 1;
        }
        return 1;
    }
    // v3.20: live texts that get their own layer although their piece does not split (not inside clipping groups)
    function boundsOf(it) { return safe(function () { return it.geometricBounds; }, null); }
    function opens(o) {                          // does this level-1 object open once more?
        var n = o.typename === "Layer" ? o.pageItems.length + o.layers.length : (o.typename === "GroupItem" && !o.clipped ? o.pageItems.length : 0);
        return n >= 1 && n <= SPLIT_LIMIT;
    }
    function textsIn(c, out, r) {                // bounds of the texts inside c (groups and sublayers, not clipping groups)
        var k, it, b;
        for (k = 0; k < c.pageItems.length; k++) {
            it = c.pageItems[k];
            if (it.typename === "TextFrame") { b = boundsOf(it); if (b && (!r || intersects(b, r))) out.push(b); }
            else if (it.typename === "GroupItem" && !it.clipped) textsIn(it, out, r);
        }
        if (c.typename === "Layer") for (k = 0; k < c.layers.length; k++) textsIn(c.layers[k], out, r);
        return out;
    }
    function deepTexts(o, out, r) {              // texts in a level-1 object that the split itself does not reach
        var k, c;
        if (o.typename === "GroupItem" && o.clipped) return out;
        if (o.typename !== "GroupItem" && o.typename !== "Layer") return out;
        if (!opens(o)) return textsIn(o, out, r);
        for (k = 0; k < o.pageItems.length; k++) { c = o.pageItems[k]; if (c.typename === "GroupItem" && !c.clipped) textsIn(c, out, r); }
        if (o.typename === "Layer") for (k = 0; k < o.layers.length; k++) textsIn(o.layers[k], out, r);
        return out;
    }
    function unionB(a, b) { return !a ? [b[0], b[1], b[2], b[3]] : [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), Math.min(a[3], b[3])]; }
    function layerBox(L) {                       // union of everything in a layer (sublayers too)
        var u = null, k, b;
        for (k = 0; k < L.pageItems.length; k++) { b = boundsOf(L.pageItems[k]); if (b) u = unionB(u, b); }
        for (k = 0; k < L.layers.length; k++) { b = layerBox(L.layers[k]); if (b) u = unionB(u, b); }
        return u;
    }
    function pieceBoxes(o, out) {                // the boxes of the layers a level-1 object gives when split
        var k, b;
        if (opens(o)) {
            for (k = 0; k < o.pageItems.length; k++) { b = boundsOf(o.pageItems[k]); if (b) out.push(b); }
            if (o.typename === "Layer") for (k = 0; k < o.layers.length; k++) { b = layerBox(o.layers[k]); if (b) out.push(b); }
        } else {
            b = o.typename === "Layer" ? layerBox(o) : boundsOf(o);
            if (b) out.push(b);
        }
        return out;
    }

    // v3.20 (Panos agreed): every live text gets its own layer, also inside a group that stays a group or in an
    // unticked layer. It moves just above the piece it was in (so AE_TextFromAI can make it editable). Not out of
    // clipping groups or M contents: the mask cuts it there.
    function liftTextsToOwnLayer(doc, keepSet, stats) {
        var list = [], i, t, cur, par, top, blocked;
        for (i = 0; i < doc.textFrames.length; i++) list.push(doc.textFrames[i]);
        for (i = 0; i < list.length; i++) {
            t = list[i]; cur = t; top = null; blocked = false;
            if (atSplitSpot(t, keepSet)) continue;                    // already its own layer
            while (true) {
                par = safe(function () { return cur.parent; }, null);
                if (!par || par.typename !== "GroupItem") break;
                if (par.clipped || isMatteContent(par)) { blocked = true; break; }
                top = par;
                if (atSplitSpot(par, keepSet)) break;                 // par is one layer: the text goes right above it
                cur = par;
            }
            if (blocked || !top) continue;
            if (safe(function () { t.move(top, ElementPlacement.PLACEBEFORE); return true; }, false)) stats.txtOwn = (stats.txtOwn || 0) + 1;
        }
        if (stats.txtOwn) removeEmptyGroups(doc);
    }

    // working copy: a sublayer that does not open becomes one group with its name (one AE layer)
    function wrapLayer(S) {
        var k, items = [], g;
        for (k = 0; k < S.layers.length; k++) wrapLayer(S.layers[k]);
        if (!S.pageItems.length) return null;
        for (k = 0; k < S.pageItems.length; k++) items.push(S.pageItems[k]);
        g = S.groupItems.add();
        g.name = parseLayerName(S).name;
        for (k = 0; k < items.length; k++) { var mv = items[k]; safe(function () { mv.move(g, ElementPlacement.PLACEATEND); }); }
        return g;
    }
    function markLevel(L, level, stats) {
        var k, it, S, n;
        for (k = 0; k < L.layers.length; k++) {
            S = L.layers[k];
            n = S.pageItems.length + S.layers.length;
            if (level >= 2 || n > SPLIT_LIMIT) { if (wrapLayer(S)) stats.wholeGroups = (stats.wholeGroups || 0) + 1; }
            else markLevel(S, 2, stats);
        }
        if (level !== 1) return;
        for (k = 0; k < L.pageItems.length; k++) {
            it = L.pageItems[k];
            if (it.typename !== "GroupItem" || it.clipped || isMatteContent(it)) continue;
            if (it.pageItems.length <= SPLIT_LIMIT) it.note = TAG_ORIG;
            else stats.wholeGroups = (stats.wholeGroups || 0) + 1;
        }
    }
    function markSplitLevels(doc, keepSet, stats) {
        for (var i = 0; i < doc.layers.length; i++) {
            var L = doc.layers[i];
            var root = L.name.indexOf("__ai2ae_old__") === 0 ? L.name.substr(13) : L.name;
            if (keepSet && keepSet[root] === true) continue;          // one piece: nothing opens
            markLevel(L, 1, stats);
        }
    }

    function showDialog(doc, src) {
        // v3.15 (Panos: as friendly and good-looking as possible for less advanced users): header, three numbered
        // cards (your file · keep in one piece · extras), grey help lines, Help button, one clear main button.
        var w = new Window("dialog", SCRIPT_NAME + "  v" + VERSION);
        w.orientation = "column";
        w.alignChildren = "fill";
        w.spacing = 12;
        w.margins = [18, 16, 18, 16];
        function grey(st) {
            try { st.graphics.foregroundColor = st.graphics.newPen(st.graphics.PenType.SOLID_COLOR, [0.62, 0.62, 0.62, 1], 1); } catch (eG) {}
            return st;
        }
        function bold(st, size) {
            try { st.graphics.font = ScriptUI.newFont(st.graphics.font.name, "BOLD", size || st.graphics.font.size); } catch (eB) {}
            return st;
        }
        function card(title) {
            var p = w.add("panel", undefined, title);
            p.alignChildren = "left";
            p.margins = [14, 18, 14, 12];
            p.spacing = 6;
            return p;
        }

        // header
        var gHead = w.add("group");
        gHead.orientation = "column"; gHead.alignChildren = "left"; gHead.spacing = 2;
        bold(gHead.add("statictext", undefined, "AI → AE Prep"), 20);
        grey(gHead.add("statictext", undefined, "Gets your Illustrator file ready for After Effects: every object on its own layer, ready to animate."));

        // 1 · your file (v3.13/3.14: open file only, results next to it, the original never changes)
        var p0 = card("1   Your file");
        var outF = defaultOutFolder(src), nAb = doc.artboards.length;
        bold(p0.add("statictext", undefined, decodeURI(src.name)));
        p0.add("statictext", undefined, nAb + (nAb > 1 ? " artboards  →  " + nAb + " files" : " artboard  →  1 file") + " for After Effects");
        grey(p0.add("statictext", undefined, "Saved " + (outF.fsName === src.parent.fsName ? "next to the original" : "in " + outF.fsName) + " as " +
            (nAb > 1 ? baseName(src) + "_01_…_AE.ai" : baseName(src) + "_AE.ai") + ". Your original is not changed."));

        // 2 · how each layer comes out. v3.19 (Panos: "it got confusing"): one list per artboard, one row per layer.
        // Ticked = split (two levels at most), unticked = ONE layer; each row says how many layers it gives.
        // Default: ticked if the layer has up to SPLIT_LIMIT objects on the artboard. A small layer the user unticked
        // last time starts unticked again (settings "keepWhole", by name).
        var remembered = (function () { var o = loadSettings(); return (o.keepWhole instanceof Array) ? o.keepWhole : []; })();
        function wasKept(n) {
            for (var r = 0; r < remembered.length; r++) if (String(remembered[r]).toLowerCase() === String(n).toLowerCase()) return true;
            return false;
        }
        var layerNames = [], li;
        for (li = 0; li < doc.layers.length; li++) layerNames.push(doc.layers[li].name);
        var pL = card("2   How should each layer come out?");
        pL.alignChildren = "fill";
        grey(pL.add("statictext", undefined, "Ticked: each object in the layer becomes its own layer in After Effects."));
        grey(pL.add("statictext", undefined, "Unticked: the whole layer stays ONE layer. Layers with more than " + SPLIT_LIMIT + " objects start unticked."));
        var abSel = null, gStack = null, sets = [], ticked = [], pv = null;
        if (nAb > 1) {
            var gAb = pL.add("group");
            gAb.add("statictext", undefined, "Artboard:");
            abSel = gAb.add("dropdownlist", undefined, []);
            abSel.preferredSize.width = 340;
        }
        var gBody = pL.add("group");                       // v3.20: list left, preview right
        gBody.orientation = "row"; gBody.alignChildren = ["left", "top"]; gBody.spacing = 20;
        if (nAb > 1) {
            gStack = gBody.add("group");
            gStack.orientation = "stack"; gStack.alignChildren = ["left", "top"];
        }
        function rowText(set, z, on) {
            var tx = set.texts[z] ? "  + " + set.texts[z] + (set.texts[z] === 1 ? " text" : " texts") : "";
            if (on) return "\u2192  " + set.pieces[z] + (set.pieces[z] === 1 ? " layer" : " layers") + tx;
            return "\u2192  1 layer" + tx + (set.counts[z] > 1 && !tx ? "  (" + set.counts[z] + " objects)" : "");
        }
        function isOn(set, z) { return set.list ? !!set.list.items[z].selected : set.boxes[z].value; }
        function refresh(set) {
            var tot = 0, z;
            for (z = 0; z < set.names.length; z++) {
                var on = isOn(set, z);
                if (set.infos[z]) set.infos[z].text = rowText(set, z, on);
                tot += (on ? set.pieces[z] : 1) + set.texts[z];
            }
            redraw();
            if (set.total) set.total.text = "About " + tot + " layers in After Effects" + (nAb > 1 ? " for this artboard." : ".");
        }
        for (var ai = 0; ai < nAb; ai++) {
            var rAb = nAb > 1 ? doc.artboards[ai].artboardRect : null;
            var host = nAb > 1 ? gStack.add("group") : gBody.add("group");
            host.orientation = "column"; host.alignChildren = "left";
            var set = { names: [], counts: [], pieces: [], texts: [], boxes: [], infos: [], list: null, host: host, total: null,
                        rect: doc.artboards[ai].artboardRect, ab: ai, split: [], whole: [], tboxes: [], hi: -1, img: undefined };
            for (li = 0; li < doc.layers.length; li++) {
                if (!layerHas(doc.layers[li], rAb)) continue;
                var objs = objectsOn(doc.layers[li], rAb), pc = 0, sb = [], tb = [], ub = null;
                for (var oq = 0; oq < objs.length; oq++) {
                    pc += piecesOf(objs[oq]);
                    if (sb.length < 300) pieceBoxes(objs[oq], sb);
                    deepTexts(objs[oq], tb, rAb);
                    var ob = objs[oq].typename === "Layer" ? layerBox(objs[oq]) : boundsOf(objs[oq]);
                    if (ob) ub = unionB(ub, ob);
                }
                set.names.push(layerNames[li]); set.counts.push(objs.length); set.pieces.push(Math.max(pc, 1));
                set.texts.push(tb.length); set.split.push(sb); set.tboxes.push(tb); set.whole.push(ub);
            }
            var names = set.names;
            if (!names.length) grey(host.add("statictext", undefined, "No visible layers on this artboard."));
            else if (names.length <= 30) {
                var ROWS = 10, cols = Math.ceil(names.length / ROWS);
                var gCols = host.add("group");
                gCols.orientation = "row"; gCols.alignChildren = "top"; gCols.spacing = 28;
                for (var cI = 0; cI < cols; cI++) {
                    var col = gCols.add("group");
                    col.orientation = "column"; col.alignChildren = "left"; col.spacing = 4;
                    for (var rI = 0; rI < ROWS; rI++) {
                        var z0 = cI * ROWS + rI;
                        if (z0 >= names.length) break;
                        var nm0 = names[z0], row = col.add("group");
                        row.spacing = 6;
                        var cb = row.add("checkbox", undefined, nm0.length > 26 ? nm0.substr(0, 24) + "…" : nm0);
                        cb.preferredSize.width = 190;
                        cb.helpTip = "Ticked: each object in \"" + nm0 + "\" gets its own layer. Unticked: \"" + nm0 + "\" is ONE layer.";
                        cb.value = set.counts[z0] <= SPLIT_LIMIT && !wasKept(nm0);
                        if (set.counts[z0] <= SPLIT_LIMIT && wasKept(nm0)) ticked.push(nm0);
                        var inf = grey(row.add("statictext", undefined, ""));
                        inf.preferredSize.width = 150;
                        cb.onClick = (function (st, zz) { return function () { st.hi = zz; refresh(st); }; })(set, z0);
                        set.boxes.push(cb); set.infos.push(inf);
                    }
                }
            } else {
                grey(host.add("statictext", undefined, names.length + " layers. Selected = split. Ctrl+click (Cmd+click on Mac) to change."));
                var shown = [];
                for (li = 0; li < names.length; li++) shown.push(names[li] + "   (" + set.counts[li] + " objects)");
                set.list = host.add("listbox", undefined, shown, { multiselect: true });
                set.list.preferredSize = [480, 220];
                for (li = 0; li < names.length; li++) {
                    if (set.counts[li] <= SPLIT_LIMIT && !wasKept(names[li])) set.list.items[li].selected = true;
                    if (set.counts[li] <= SPLIT_LIMIT && wasKept(names[li])) ticked.push(names[li]);
                }
                set.list.onChange = (function (st) { return function () { refresh(st); }; })(set);
            }
            if (names.length) { set.total = bold(host.add("statictext", undefined, "")); set.total.preferredSize.width = 420; }
            refresh(set);
            sets.push(set);
            if (abSel) abSel.add("item", pad(ai + 1) + "  ·  " + doc.artboards[ai].name + "  (" + names.length + " layer" + (names.length === 1 ? "" : "s") + ")");
        }
        // v3.20 (Panos): preview of the artboard, boxes drawn on top. The picture is taken once per artboard
        // (Document.imageCapture, small, in the temp folder), only when that artboard is shown.
        var PW = 320, PH = 220, shots = [], stamp = String(new Date().getTime());
        function curSet() { return sets[abSel && abSel.selection ? abSel.selection.index : 0] || null; }
        function fitOf(set) {
            var r = set.rect, W = r[2] - r[0], H = r[1] - r[3], sc = Math.min(PW / W, PH / H);
            return { r: r, sc: sc, w: W * sc, h: H * sc };
        }
        // v3.21: 3.20 used Document.imageCapture only and showed no picture in Panos's Illustrator (Windows). Now:
        // 1) Export PNG24 of the artboard, scaled to the preview size (artboard clipping, the artboard made active for
        //    a moment, then back); 2) imageCapture as a fallback. The picture comes at the right size, so it is drawn
        //    as is (drawImage with no size), with a scaled draw only as a fallback.
        function shoot(set) {
            if (set.img !== undefined) return;
            set.img = null; set.exact = false;
            var f = fitOf(set), n = shots.length, base = Folder.temp.fsName + "/ai2ae_preview_" + stamp + "_" + n;
            var pf = null, okShot = false;
            okShot = safe(function () {
                pf = new File(base + ".png");
                var before = doc.artboards.getActiveArtboardIndex();
                doc.artboards.setActiveArtboardIndex(set.ab);
                var eo = new ExportOptionsPNG24();
                eo.artBoardClipping = true; eo.antiAliasing = true; eo.transparency = false; eo.saveAsHTML = false;
                eo.horizontalScale = f.sc * 100; eo.verticalScale = f.sc * 100;
                try { doc.exportFile(pf, ExportType.PNG24, eo); } finally { doc.artboards.setActiveArtboardIndex(before); }
                if (!pf.exists) {                                  // some versions add a suffix to the name
                    var got = Folder.temp.getFiles("ai2ae_preview_" + stamp + "_" + n + "*.png");
                    if (got && got.length) pf = got[0];
                }
                return pf.exists;
            }, false);
            if (okShot) set.exact = true;
            else okShot = safe(function () {
                pf = new File(base + "_c.png");
                var io = new ImageCaptureOptions();
                io.resolution = 72; io.antiAliasing = true; io.transparency = false;
                doc.imageCapture(pf, f.r, io);
                return pf.exists;
            }, false);
            if (okShot) { shots.push(pf); set.img = safe(function () { return ScriptUI.newImage(pf); }, null); }
            else shots.push(null);
        }
        function redraw() { if (pv) safe(function () { pv.hide(); pv.show(); return true; }, false); }
        var gPv = gBody.add("group");
        gPv.orientation = "column"; gPv.alignChildren = "left"; gPv.spacing = 4;
        pv = gPv.add("group");
        pv.preferredSize = [PW, PH];
        pv.onDraw = function () {
            var set = curSet();
            if (!set) return;
            var g = this.graphics, f = fitOf(set);
            var ox = Math.round((PW - f.w) / 2), oy = Math.round((PH - f.h) / 2);
            function pen(c, wd) { return g.newPen(g.PenType.SOLID_COLOR, c, wd); }
            function box(b, p) {
                var x0 = Math.max(b[0], f.r[0]), x1 = Math.min(b[2], f.r[2]), y0 = Math.min(b[1], f.r[1]), y1 = Math.max(b[3], f.r[3]);
                if (x1 <= x0 || y0 <= y1) return;
                g.newPath();
                g.rectPath(ox + (x0 - f.r[0]) * f.sc, oy + (f.r[1] - y0) * f.sc, Math.max(2, (x1 - x0) * f.sc), Math.max(2, (y0 - y1) * f.sc));
                g.strokePath(p);
            }
            try {
                g.newPath(); g.rectPath(ox, oy, f.w, f.h);
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [1, 1, 1, 1]));
                if (set.img) {
                    var drew = false;
                    if (set.exact) { try { g.drawImage(set.img, ox, oy); drew = true; } catch (eI1) {} }
                    if (!drew) { try { g.drawImage(set.img, ox, oy, f.w, f.h); } catch (eI2) {} }
                } else {
                    try { g.drawString("No preview picture (the boxes still show the layers)", pen([0.5, 0.5, 0.5, 1], 1), ox + 8, oy + 8); } catch (eS) {}
                }
                var pBlue = pen([0.1, 0.45, 1, 1], 1), pGrey = pen([0.45, 0.45, 0.45, 1], 2), pOr = pen([1, 0.5, 0, 1], 2), z, q, lst;
                for (z = 0; z < set.names.length; z++) {
                    if (isOn(set, z)) for (q = 0; q < set.split[z].length; q++) box(set.split[z][q], pBlue);
                    else if (set.whole[z]) box(set.whole[z], pGrey);
                    for (q = 0; q < set.tboxes[z].length; q++) box(set.tboxes[z][q], pBlue);
                }
                if (set.hi >= 0) {
                    lst = isOn(set, set.hi) ? set.split[set.hi].concat(set.tboxes[set.hi]) : [set.whole[set.hi]];
                    for (q = 0; q < lst.length; q++) if (lst[q]) box(lst[q], pOr);
                }
                g.newPath(); g.rectPath(ox, oy, f.w, f.h); g.strokePath(pen([0.6, 0.6, 0.6, 1], 1));
            } catch (eDraw) {}
        };
        function tint(st, c) {
            try { st.graphics.foregroundColor = st.graphics.newPen(st.graphics.PenType.SOLID_COLOR, c, 1); } catch (eT) {}
            return st;
        }
        tint(gPv.add("statictext", undefined, "■  blue: its own layer in After Effects"), [0.1, 0.45, 1, 1]);
        tint(gPv.add("statictext", undefined, "■  grey: stays one layer"), [0.45, 0.45, 0.45, 1]);
        tint(gPv.add("statictext", undefined, "■  orange: the layer you clicked last"), [1, 0.5, 0, 1]);
        w.onShow = function () { var st0 = curSet(); if (st0) { shoot(st0); redraw(); } };

        function keptOf(set) {                           // unticked names = ONE layer
            var out = [], z;
            for (z = 0; z < set.names.length; z++) if (!isOn(set, z)) out.push(set.names[z]);
            return out;
        }
        function setTicks(set, fn) {                     // fn(name) → true (split) / false (one layer) / null (as is)
            var z, v;
            for (z = 0; z < set.names.length; z++) {
                v = fn(set.names[z]);
                if (v === null) continue;
                if (set.list) set.list.items[z].selected = v; else set.boxes[z].value = v;
            }
            refresh(set);
        }
        if (abSel) {
            abSel.onChange = function () {
                var k = abSel.selection ? abSel.selection.index : 0;
                for (var z = 0; z < sets.length; z++) sets[z].host.visible = (z === k);
                if (sets[k]) { shoot(sets[k]); redraw(); }
            };
            abSel.selection = 0;
            abSel.onChange();
        }
        var gLB = pL.add("group");
        gLB.alignChildren = "center";
        var btAll = gLB.add("button", undefined, "Tick all");
        btAll.helpTip = "Split every layer, on every artboard.";
        btAll.onClick = function () { for (var z = 0; z < sets.length; z++) setTicks(sets[z], function () { return true; }); };
        var btNone = gLB.add("button", undefined, "Untick all");
        btNone.helpTip = "Every layer stays ONE layer, on every artboard.";
        btNone.onClick = function () { for (var z = 0; z < sets.length; z++) setTicks(sets[z], function () { return false; }); };
        if (nAb > 1) {
            var btCopy = gLB.add("button", undefined, "Same ticks on all artboards");
            btCopy.helpTip = "Copies this artboard's ticks to every artboard that has the same layers.";
            btCopy.onClick = function () {
                var cur = sets[abSel.selection ? abSel.selection.index : 0], on = {}, z;
                for (z = 0; z < cur.names.length; z++) on[String(cur.names[z]).toLowerCase()] = isOn(cur, z);
                for (z = 0; z < sets.length; z++) setTicks(sets[z], function (n) { var k = String(n).toLowerCase(); return on.hasOwnProperty(k) ? on[k] : null; });
            };
        }
        if (ticked.length) {
            var uniq = [], seen = {};
            for (li = 0; li < ticked.length; li++) if (!seen[ticked[li]]) { seen[ticked[li]] = true; uniq.push(ticked[li]); }
            grey(pL.add("statictext", undefined, "Unticked, as last time: " + uniq.join(", ")));
        }

        // 3 · extras
        var pX = card("3   Extras  (optional)");
        var cbJson = pX.add("checkbox", undefined, "Editable text in After Effects");
        cbJson.value = false;
        cbJson.helpTip = "Writes a small .text.json file next to each result. In After Effects run AE_TextFromAI to turn the texts into editable text layers.";
        grey(pX.add("statictext", undefined, "Needs the AE_TextFromAI script in After Effects. Leave it off if you don't use it."));

        // v3.10-3.12 (Panos): clean-up, layer names, blend modes, masks and artboard growth always run, no options.

        // buttons: Help left, Cancel + main action right
        var btns = w.add("group");
        btns.alignment = "fill";
        var btHelp = btns.add("button", undefined, "Help");
        btHelp.helpTip = "Open the guide (AI_to_AE_Prep_GUIDE.txt next to this script).";
        btHelp.onClick = function () {
            var gf = null;
            try { gf = new File(new File($.fileName).parent.fsName + "/AI_to_AE_Prep_GUIDE.txt"); } catch (eH) {}
            if (gf && gf.exists) gf.execute();
            else alert("The guide AI_to_AE_Prep_GUIDE.txt is not next to the script.\nDownload it from panlamb.github.io/portfolio/tools/", SCRIPT_NAME);
        };
        var gR = btns.add("group");
        gR.alignment = ["right", "center"];
        gR.add("button", undefined, "Cancel", { name: "cancel" });
        var btGo = gR.add("button", undefined, "Prepare for After Effects", { name: "ok" });
        btGo.preferredSize.width = 200;
        w.defaultElement = btGo;

        var S0 = loadSettings();
        function setIf(ctrl, key) { if (typeof S0[key] === "boolean") ctrl.value = S0[key]; }
        setIf(cbJson, "writeJson");

        var shown1 = w.show();
        for (var sq = 0; sq < shots.length; sq++) { var sf = shots[sq]; if (sf) safe(function () { sf.remove(); }); }   // v3.20: preview files
        if (shown1 !== 1) return null;
        var chosen = {
            rgb: true,             // v3.10: always (no Clean-up panel; old saved "false" values are ignored)
            cleanHidden: true,
            offArtboard: true,
            breakSymbols: true,
            expand: true,
            outlineText: false,    // v3.11: never (text stays live)
            prefix: true,          // v3.11: always
            aeBlend: true,
            openResults: true,     // v3.13: up to 10 results open in Illustrator, more → the folder opens
            writeJson: cbJson.value,
            clipMode: "matte",     // v3.12: always
            growArt: true,
            outPath: outF.fsName,  // v3.13: next to the source
            batchDir: "",          // v3.14: folder mode removed
            inPlace: false,        // v3.13: "In the same file" removed (results are <name>_AE.ai next to it)
            backup: false,
            keepByAb: (function () { var a = [], z; for (z = 0; z < sets.length; z++) a.push(keptOf(sets[z])); return a; })(),
            keepWhole: (function () {          // all names kept on any artboard (memory; single-artboard files)
                var out = [], seen = {}, z, y, k;
                for (z = 0; z < sets.length; z++) {
                    k = keptOf(sets[z]);
                    for (y = 0; y < k.length; y++) if (!seen[k[y]]) { seen[k[y]] = true; out.push(k[y]); }
                }
                return out;
            })()
        };
        // remember: small layers (would split by default) that the user unticked, + names from other files
        var mem = [], memSeen = {}, inFile = {}, m, z3;
        for (m = 0; m < sets.length; m++) for (z3 = 0; z3 < sets[m].names.length; z3++) {
            var n3 = sets[m].names[z3];
            if (sets[m].counts[z3] <= SPLIT_LIMIT && !isOn(sets[m], z3) && !memSeen[n3]) { memSeen[n3] = true; mem.push(n3); }
        }
        for (m = 0; m < layerNames.length; m++) inFile[String(layerNames[m]).toLowerCase()] = true;
        for (m = 0; m < remembered.length && mem.length < 60; m++) if (!inFile[String(remembered[m]).toLowerCase()]) mem.push(remembered[m]);
        var toSave = {}, k2;
        for (k2 in chosen) if (chosen.hasOwnProperty(k2) && k2 !== "keepByAb") toSave[k2] = chosen[k2];
        toSave.keepWhole = mem;
        saveSettings(toSave);
        return chosen;
    }

    // ------------------------------------------------------------------ cleanup passes

    function removeHiddenLayers(container) {
        var n = 0;
        for (var i = container.layers.length - 1; i >= 0; i--) {
            var L = container.layers[i];
            if (!L.visible) {
                L.locked = false;
                L.visible = true;
                L.remove();
                n++;
            } else {
                n += removeHiddenLayers(L);
            }
        }
        return n;
    }

    function unlockLayers(container) {
        for (var i = 0; i < container.layers.length; i++) {
            var L = container.layers[i];
            L.locked = false;
            if (!L.visible) {
                L.visible = true;
                L.name = "__ai2ae_hidden__" + L.name; 
            }
            unlockLayers(L);
        }
    }

    function unlockItems(doc) {
        for (var i = 0; i < doc.pageItems.length; i++) {
            var it = doc.pageItems[i];
            if (it.locked) safe(function () { it.locked = false; });
        }
    }

    function removeJunkItems(doc, stats) {
        for (var i = doc.pageItems.length - 1; i >= 0; i--) {
            var it = safe(function () { return doc.pageItems[i]; }, null);
            if (!it) continue;
            var kill = false;
            var why = "";
            if (it.hidden) { kill = true; why = "hidden"; }
            else if (it.typename === "PathItem" && it.guides) { kill = true; why = "guides"; }
            else if (it.typename === "PathItem" && it.pathPoints.length < 2 && !it.clipping) { kill = true; why = "stray"; }
            else if (it.typename === "TextFrame" && trim(it.contents) === "") { kill = true; why = "emptyText"; }
            if (kill) {
                if (safe(function () { it.remove(); return true; }, false)) stats[why] = (stats[why] || 0) + 1;
            }
        }
    }

    function breakSymbols(doc, stats) {

        for (var pass = 0; pass < 10 && doc.symbolItems.length > 0; pass++) {
            for (var i = doc.symbolItems.length - 1; i >= 0; i--) {
                var s = doc.symbolItems[i];
                if (safe(function () { s.breakLink(); return true; }, false)) stats.symbols = (stats.symbols || 0) + 1;
            }
        }
    }

    // ------------------------------------------------------------------ leaf collection

    function collectLeaves(container, ctx, out) {
        var isLayer = container.typename === "Layer";
        var i, it, kids;

        if (isLayer) kids = layerChildren(container);
        else { kids = []; for (i = 0; i < container.pageItems.length; i++) kids.push({ obj: container.pageItems[i], isLayer: false }); }

        for (i = 0; i < kids.length; i++) {
            if (kids[i].isLayer) {
                var L = kids[i].obj;
                var pl = parseLayerName(L);
                collectLeaves(L, {
                    markExists: ctx.markExists,
                    layerName: pl.name,
                    groupName: "",
                    opacity: ctx.opacity * (L.opacity / 100),
                    blend: (L.blendingMode !== BlendModes.NORMAL) ? L.blendingMode : ctx.blend,
                    hidden: ctx.hidden || pl.hidden
                }, out);
                continue;
            }
            it = kids[i].obj;

            if (it.typename === "GroupItem" && !it.clipped &&
                !isMatteContent(it) &&
                (!ctx.markExists || it.note === TAG_ORIG || (SPLIT_BLEND && hasBlendedDescendant(it)))) {
                var gname = sanitize(it.name, 40);
                collectLeaves(it, {
                    markExists: ctx.markExists,
                    layerName: ctx.layerName,
                    groupName: gname !== "" ? gname : ctx.groupName,
                    opacity: ctx.opacity * (it.opacity / 100),
                    blend: (it.blendingMode !== BlendModes.NORMAL) ? it.blendingMode : ctx.blend,
                    hidden: ctx.hidden || it.hidden
                }, out);
            } else {
                out.push({
                    item: it,
                    layerName: ctx.layerName,
                    groupName: ctx.groupName,
                    opacity: ctx.opacity,
                    blend: ctx.blend,
                    hidden: ctx.hidden
                });
            }
        }
        return out;
    }

    function parseLayerName(L) {
        var n = L.name;
        return {
            hidden: n.indexOf("__ai2ae_hidden__") >= 0,
            name: sanitize(n.replace(/__ai2ae_[a-z]+__/g, ""), 40)
        };
    }

    function rootContext(L, markExists) {
        var pl = parseLayerName(L);
        return {
            markExists: !!markExists,
            layerName: pl.name,
            groupName: "",
            opacity: L.opacity / 100,
            blend: safe(function () { return L.blendingMode; }, BlendModes.NORMAL),
            hidden: pl.hidden
        };
    }

    // ------------------------------------------------------------------ naming

    function describe(it) {
        var raw = safe(function () { return it.name; }, "");
        var n = sanitize(raw, RE_MATTE_PAIR.test(raw) ? 100 : 40);
        if (n !== "") return n;
        switch (it.typename) {
            case "TextFrame":
                var c = sanitize(safe(function () { return it.contents; }, ""), 24);
                return c !== "" ? "txt " + c : "text";
            case "PathItem": return "shape";
            case "CompoundPathItem": return "compound";
            case "GroupItem": return it.clipped ? "clipgroup" : "group";
            case "PlacedItem":
                var f = safe(function () { return baseName(it.file); }, "");
                return f !== "" ? "img " + sanitize(f, 30) : "image";
            case "RasterItem": return "raster";
            case "SymbolItem": return "symbol " + sanitize(safe(function () { return it.symbol.name; }, ""), 30);
            case "MeshItem": return "mesh";
            case "PluginItem": return "plugin";
            default: return it.typename.replace(/Item$/, "").toLowerCase();
        }
    }

    function makeNamer() {
        var used = {};
        return function (leaf, usePrefix) {
            var parts = [];
            var own = describe(leaf.item);
            if (usePrefix && !RE_MATTE_PAIR.test(own)) {
                if (leaf.layerName) parts.push(leaf.layerName);
                if (leaf.groupName) parts.push(leaf.groupName);
            }
            parts.push(own);
            var base = parts.join(" / ");
            var key = base.toLowerCase();
            if (!used[key]) { used[key] = 1; return base; }
            used[key]++;
            return base + " " + pad(used[key]);
        };
    }

    // ------------------------------------------------------------------ per artboard

    function rootLayerName(it) {
        var p = safe(function () { return it.parent; }, null), last = null;
        while (p) {
            if (p.typename === "Layer") last = p;
            var pp = safe(function () { return p.parent; }, null);
            if (!pp || pp.typename === "Document") break;
            p = pp;
        }
        var nm = last ? last.name : "";
        return nm.indexOf("__ai2ae_old__") === 0 ? nm.substr(13) : nm;
    }

    function prepArtboard(doc, abIndex, opts, warnings, abLabel) {
        var abNo = (abLabel !== undefined) ? abLabel : abIndex + 1;   
        var stats = {};
        doc.selection = null;

        if (opts.rgb && doc.documentColorSpace !== DocumentColorSpace.RGB) {
            app.executeMenuCommand("doc-color-rgb");
        }

        var abRect = doc.artboards[abIndex].artboardRect;
        SPLIT_BLEND = false;   // v3.19: groups open only by the two-level rule (no deep split for blend modes)

        safe(function () {
            var rs = doc.rasterEffectSettings;
            rs.transparency = true;
            if (rs.resolution < 300) rs.resolution = 300;
            doc.rasterEffectSettings = rs;
        });

        if (opts.cleanHidden) stats.hiddenLayers = removeHiddenLayers(doc);
        unlockLayers(doc);
        unlockItems(doc);

        if (opts.cleanHidden) removeJunkItems(doc, stats);

        // 3. symbols
        if (opts.breakSymbols) breakSymbols(doc, stats);

        for (var j = doc.artboards.length - 1; j >= 0; j--) {
            if (j !== abIndex) doc.artboards.remove(j);
        }

        var i, leaves;

        for (i = 0; i < doc.layers.length; i++) doc.layers[i].name = "__ai2ae_old__" + doc.layers[i].name;

        if (opts.offArtboard) {
            leaves = collectAll(doc, false);
            for (i = 0; i < leaves.length; i++) {
                if ((i & 15) === 0) progTick("outside the artboard " + i + "/" + leaves.length);
                var b = artBounds(leaves[i].item);
                if (b && isOffArtboard(b, abRect)) leaves[i].item.note = TAG_DEL;
            }
            stats.offArtboard = sweepTagged(doc, TAG_DEL);
        }
        removeEmptyGroups(doc);

        stats.txtLifted = liftTextsFromClipGroups(doc);

        var keepSet = {};                                    // layers kept as ONE layer on this artboard (unticked)
        if (opts.keepWhole) for (i = 0; i < opts.keepWhole.length; i++) keepSet[opts.keepWhole[i]] = true;
        // v3.19: which groups open (TAG_ORIG): two levels at most, small groups only. Before the masks, so that
        // M pairs are made only where an object gets its own layer.
        markSplitLevels(doc, keepSet, stats);
        handleClipGroups(doc, abRect, opts.clipMode, stats, keepSet);
        liftTextsToOwnLayer(doc, keepSet, stats);           // v3.20

        if (opts.expand) {
            for (i = 0; i < doc.groupItems.length; i++) {
                var gi = doc.groupItems[i];
                if (gi.note === TAG_ORIG && groupHasOwnEffect(gi)) { gi.note = TAG_FX; stats.fxGroups = (stats.fxGroups || 0) + 1; }
            }
        }

        stats.txtStart = doc.textFrames.length; 

        if (opts.outlineText) {
            var skip = 0;
            while (doc.textFrames.length > skip) {
                var tf = doc.textFrames[skip];
                var tname = tf.name !== "" ? tf.name : "txt " + sanitize(tf.contents, 24);
                var og = safe(function () { return tf.createOutline(); }, null);
                if (og) { og.name = tname; stats.outlined = (stats.outlined || 0) + 1; }
                else skip++;
            }
        }

        if (opts.expand) {
            var TAG_EXP = TAG + "exp_";
            leaves = collectAll(doc, true);
            for (i = 0; i < leaves.length; i++) {
                var it = leaves[i].item;
                var t = it.typename;
                if (t === "TextFrame" || t === "PlacedItem" || t === "RasterItem" || it.hidden) continue;
                it.note = TAG_EXP + (it.note === TAG_FX ? "fx|" : "-|") + it.name;
            }
            var nExp = doc.pageItems.length;
            for (i = doc.pageItems.length - 1; i >= 0; i--) {
                var pi = doc.pageItems[i];
                var nt = safe(function () { return pi.note; }, "");
                if (nt.indexOf(TAG_EXP) !== 0) continue;
                var rest = nt.substr(TAG_EXP.length);
                var isFx = rest.indexOf("fx|") === 0;
                var keepName = rest.substr(3);
                if (!isFx && keepName === "") continue;            // v3.16: plain unnamed objects, all at once below
                progTick("expand " + (nExp - i) + "/" + nExp);
                pi.note = isFx ? TAG_FXSRC : ""; 
                doc.selection = null;
                if (!safe(function () { pi.selected = true; return true; }, false)) continue;
                app.executeMenuCommand("expandStyle");
                var sel = doc.selection;
                if (sel && sel.length === 1) {
                    if (sel[0].name === "" && keepName !== "") sel[0].name = keepName;
                    if (sel[0].typename === "GroupItem") {
                        if (isFx) {

                            sel[0].note = TAG_ORIG;
                            markOrigOne(sel[0]);      // v3.19: one level only
                        } else {
                            sel[0].note = "";
                        }
                    }
                }
            }
            doc.selection = null;

            // v3.16: every plain, unnamed object (most of a detailed illustration) in ONE Expand Appearance command
            // instead of one command per object (thousands of menu commands took minutes). Same result: nothing to
            // rename, nothing to mark; objects without an appearance stay as they are. Fallback: one by one.
            var batch = [];
            for (i = 0; i < doc.pageItems.length; i++) {
                var bi = doc.pageItems[i];
                if (safe(function () { return bi.note; }, "") === TAG_EXP + "-|") { bi.note = ""; batch.push(bi); }
                if (i % 200 === 0) progTick("expand: reading " + i + "/" + doc.pageItems.length);
            }
            if (batch.length) {
                progTick("expand: " + batch.length + " objects in one step (Esc works after it)");
                var okBatch = safe(function () { doc.selection = batch; app.executeMenuCommand("expandStyle"); return true; }, false);
                doc.selection = null;
                if (!okBatch) {
                    for (i = batch.length - 1; i >= 0; i--) {
                        progTick("expand " + (batch.length - i) + "/" + batch.length);
                        var b1 = batch[i];
                        doc.selection = null;
                        if (safe(function () { b1.selected = true; return true; }, false)) app.executeMenuCommand("expandStyle");
                    }
                    doc.selection = null;
                }
                stats.expandedBatch = batch.length;
            }
        }

        if (typeof $.global.AI2AE_TEST_AFTER_EXPAND === "function") $.global.AI2AE_TEST_AFTER_EXPAND(doc); 

        stats.txtAfterExpand = doc.textFrames.length;

        ORDER_WARN = false;
        leaves = collectAll(doc, true);
        if (ORDER_WARN) {
            warnings.push("artboard " + abNo + ": a layer mixes objects and sublayers — check the stacking order.");
        }

        var namer = makeNamer();
        var lnames = [];
        for (i = 0; i < leaves.length; i++) {
            lnames[i] = namer(leaves[i], opts.prefix);
            leaves[i].item.note = TAG_LEAF + i;
        }
        var lookup = null;
        function findLeaf(k) {
            var ref = leaves[k].item;
            if (safe(function () { return ref.note; }, "") === TAG_LEAF + k) return ref;
            if (!lookup) {
                lookup = {};
                for (var q = 0; q < doc.pageItems.length; q++) {
                    var n = safe(function () { return doc.pageItems[q].note; }, "");
                    if (n.indexOf(TAG_LEAF) === 0) lookup[n] = doc.pageItems[q];
                }
            }
            return lookup[TAG_LEAF + k] || null;
        }

        var keepWhole = {}, anyKeep = false, roots = [];
        if (opts.keepWhole) for (i = 0; i < opts.keepWhole.length; i++) { keepWhole[opts.keepWhole[i]] = true; anyKeep = true; }
        if (anyKeep) for (i = 0; i < leaves.length; i++) roots[i] = rootLayerName(leaves[i].item);
        var lastKeepRoot = null, lastKeepLayer = null, madeLayers = 0, keptParts = {};

        var blendLost = 0, missing = 0, lostNames = [];
        for (i = leaves.length - 1; i >= 0; i--) {
            if ((i & 7) === 0) progTick("layers " + (leaves.length - i) + "/" + leaves.length);
            var leaf = leaves[i];
            var item = findLeaf(i);
            if (!item) { missing++; continue; }
            // v3.20: a live text in an unticked layer gets its own layer (the rest of the layer stays together,
            // in one layer above and one below it if needed: "Logo", "Logo 02")
            var NL, whole = anyKeep && keepWhole[roots[i]] === true && item.typename !== "TextFrame";
            if (whole) {
                if (lastKeepRoot === roots[i] && lastKeepLayer) NL = lastKeepLayer;    
                else {
                    NL = doc.layers.add();
                    keptParts[roots[i]] = (keptParts[roots[i]] || 0) + 1;
                    NL.name = roots[i] + (keptParts[roots[i]] > 1 ? " " + pad(keptParts[roots[i]]) : "");
                    lastKeepLayer = NL; lastKeepRoot = roots[i];
                    if (keptParts[roots[i]] === 1) stats.keptWhole = (stats.keptWhole || 0) + 1;
                    madeLayers++;
                }
            } else {
                NL = doc.layers.add();
                NL.name = lnames[i];
                lastKeepRoot = null; lastKeepLayer = null; madeLayers++;
            }
            item.move(NL, ElementPlacement.PLACEATBEGINNING);
            item.note = "";
            lookup = null; 
            if (leaf.opacity < 0.999) item.opacity = item.opacity * leaf.opacity;
            var effBlend = item.blendingMode;
            if (leaf.blend !== BlendModes.NORMAL) {
                if (effBlend === BlendModes.NORMAL) effBlend = leaf.blend;
                else if (effBlend !== leaf.blend) { blendLost++; lostNames.push(lnames[i]); }
            }

            item.blendingMode = effBlend;
            var tag = blendTag(effBlend);
            if (tag && !whole) {
                stats.blended = (stats.blended || 0) + 1;
                if (opts.aeBlend) NL.name = lnames[i] + " [" + tag + "]";
            }
            if (leaf.hidden && !whole) NL.visible = false;
        }
        if (blendLost) warnings.push("artboard " + abNo + ": " + blendLost + " objects had a blend mode on both their group and themselves — their own was kept (check them in AE): " + lostNames.join(", "));

        for (i = 0; i < doc.pageItems.length; i++) {
            var pn = doc.pageItems[i];
            if (safe(function () { return pn.note; }, "").indexOf(TAG) === 0) safe(function () { pn.note = ""; });
        }

        for (i = doc.layers.length - 1; i >= 0; i--) {
            var OL = doc.layers[i];
            if (OL.name.indexOf("__ai2ae_old__") !== 0) continue;
            var leftovers = collectLeaves(OL, rootContext(OL, false), []);
            if (leftovers.length === 0) {
                OL.remove();
            } else {
                OL.name = "⚠ leftovers — " + parseLayerName(OL).name;
                warnings.push("artboard " + abNo + ": some objects could not be moved (layer '⚠ leftovers').");
            }
        }
        if (missing) warnings.push("artboard " + abNo + ": " + missing + " objects could not be found to move.");

        stats.layers = madeLayers;

        stats.txtAlone = 0;
        stats.txtWhere = [];
        for (i = 0; i < doc.textFrames.length; i++) {
            var tfi = doc.textFrames[i];
            var par = safe(function () { return tfi.parent; }, null);
            if (par && par.typename === "Layer" && par.pageItems.length === 1) { stats.txtAlone++; continue; }
            if (stats.txtWhere.length < 6) stats.txtWhere.push('"' + sanitize(safe(function () { return tfi.contents; }, ""), 18) + '" ' + whereIs(tfi));
        }

        if (opts.growArt) growArtboard(doc, stats);

        // v3.12: the white "M1 MATTE" layers are saved hidden (eye off), so the artboard looks like the original in
        // Illustrator. After Effects imports them switched off; a hidden layer still works as a Track Matte (AE_Setup).
        stats.mattesHidden = 0;
        for (var mh = 0; mh < doc.layers.length; mh++) {
            if (/^M\d+ MATTE /.test(doc.layers[mh].name)) { try { doc.layers[mh].visible = false; stats.mattesHidden++; } catch (eMH) {} }
        }

        return stats;
    }

    function jsonStr(v) {
        if (v === null || v === undefined) return "null";
        var t = typeof v;
        if (t === "number") return isFinite(v) ? String(Math.round(v * 1000) / 1000) : "null";
        if (t === "boolean") return v ? "true" : "false";
        if (t === "string") {
            return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\t/g, "\\t") + '"';
        }
        var i, out = [];
        if (v instanceof Array) {
            for (i = 0; i < v.length; i++) out.push(jsonStr(v[i]));
            return "[" + out.join(",") + "]";
        }
        for (var k in v) if (v.hasOwnProperty(k)) out.push(jsonStr(k) + ":" + jsonStr(v[k]));
        return "{" + out.join(",") + "}";
    }

    // v3.7: one record per text in the format of AI_TextExport.jsx, so AE_TextFromAI.jsx (After Effects) rebuilds it
    // as a LIVE text layer and switches off the vector layer of the same name. Only texts that sit alone on their own
    // top-level layer are written; the rest stay vector, with the reason in "skipped".
    function txtRGB(c) {
        if (!c) return null;
        try {
            switch (c.typename) {
                case "RGBColor": return [c.red / 255, c.green / 255, c.blue / 255];
                case "CMYKColor":
                    var k = c.black / 100;
                    return [(1 - c.cyan / 100) * (1 - k), (1 - c.magenta / 100) * (1 - k), (1 - c.yellow / 100) * (1 - k)];
                case "GrayColor": var g = 1 - c.gray / 100; return [g, g, g];
                case "SpotColor":
                    var b = txtRGB(c.spot.color), t = c.tint / 100;
                    return b ? [1 - (1 - b[0]) * t, 1 - (1 - b[1]) * t, 1 - (1 - b[2]) * t] : null;
                case "GradientColor": return txtRGB(c.gradient.gradientStops[0].color);
                case "NoColor": return null;
            }
        } catch (e) {}
        return null;
    }
    function txtGrad(c) {
        try {
            if (!c || c.typename !== "GradientColor") return null;
            var s = [], gs = c.gradient.gradientStops;
            for (var i = 0; i < gs.length; i++) s.push({ c: txtRGB(gs[i].color), at: gs[i].rampPoint / 100, op: gs[i].opacity / 100 });
            return { type: String(c.gradient.type).indexOf("RADIAL") >= 0 ? "radial" : "linear", angle: c.angle, stops: s };
        } catch (e) { return null; }
    }
    function txtStyle(a) {
        return {
            font: a.textFont.name, size: a.size, tracking: a.tracking,
            leading: a.autoLeading ? null : a.leading, hscale: a.horizontalScale, vscale: a.verticalScale,
            baseline: a.baselineShift, fill: txtRGB(a.fillColor), fillGrad: txtGrad(a.fillColor),
            stroke: a.stroked ? txtRGB(a.strokeColor) : null, strokeWidth: a.stroked ? a.strokeWeight : 0
        };
    }
    function txtSig(s) { return jsonStr([s.font, s.size, s.tracking, s.leading, s.hscale, s.vscale, s.baseline, s.fill, s.fillGrad, s.stroke, s.strokeWidth]); }

    function collectTexts(doc) {
        var R = doc.artboards[0].artboardRect;   // [l, t, r, b], y up
        var texts = [], skipped = [], li;
        function skip(name, why) { skipped.push({ layer: name, reason: why }); }

        // the same words on several layers = copies drawn for a look (extrusion, shadow, expanded fills): all stay vector
        var count = {};
        for (li = 0; li < doc.layers.length; li++) {
            var L0 = doc.layers[li];
            if (L0.pageItems.length === 1 && L0.pageItems[0].typename === "TextFrame") {
                var k0 = trim(safe(function () { return L0.pageItems[0].contents; }, "")).toLowerCase();
                count[k0] = (count[k0] || 0) + 1;
            }
        }

        for (li = 0; li < doc.layers.length; li++) {
            var L = doc.layers[li];
            if (L.textFrames.length === 0) continue;
            if (L.pageItems.length !== 1 || L.pageItems[0].typename !== "TextFrame" || L.layers.length) {
                skip(L.name, L.textFrames.length + " text(s) share this layer with other objects (layer not split)");
                continue;
            }
            var tf = L.pageItems[0];
            progTick("text " + (texts.length + 1) + ": " + L.name);
            var kind = String(safe(function () { return tf.kind; }, "")).replace("TextType.", "");
            var text = safe(function () { return tf.contents; }, "");
            if (!trim(text)) continue;
            if (kind === "PATHTEXT") { skip(L.name, "type on a path"); continue; }
            if (/ \[[a-z\-]+\]$/.test(L.name)) { skip(L.name, "blend mode (After Effects text would lose it)"); continue; }
            if (count[trim(text).toLowerCase()] > 1) { skip(L.name, "same words on several layers (a drawn look): kept together as vector"); continue; }
            var vb = safe(function () { return tf.visibleBounds; }, null), gb = safe(function () { return tf.geometricBounds; }, null);
            if (vb && gb && Math.max(gb[0] - vb[0], vb[1] - gb[1], vb[2] - gb[2], gb[3] - vb[3]) > 1.5) {
                skip(L.name, "effect on the text (e.g. a shadow)"); continue;
            }

            // anchor = baseline start of the first line. Area text: measured on a point-text copy, deleted again.
            var anc = safe(function () { return tf.anchor; }, null), src = tf, tmp = null;
            if (kind === "AREATEXT") {
                try {
                    tmp = tf.duplicate();
                    var conv = tmp.convertAreaObjectToPointObject();
                    if (conv) tmp = conv;
                    src = tmp; anc = src.anchor;
                } catch (eA) {}
            }
            if (!anc) { if (tmp) safe(function () { tmp.remove(); }); skip(L.name, "position could not be read"); continue; }
            var just = "LEFT";
            try { just = String(src.paragraphs[0].paragraphAttributes.justification).replace("Justification.", ""); } catch (eJ) {}
            if (tmp) safe(function () { tmp.remove(); });

            // runs of identical style
            var runs = [], chars = safe(function () { return tf.textRange.characters; }, null);
            if (chars && chars.length === text.length) {
                var cur = null, curSig = "";
                for (var c = 0; c < chars.length; c++) {
                    if (c && c % 200 === 0) progTick("text " + (texts.length + 1) + ": " + L.name + " (" + c + " characters)");
                    var st = safe(function () { return txtStyle(chars[c].characterAttributes); }, null);
                    if (!st) continue;
                    var sg = txtSig(st);
                    if (cur && sg === curSig) cur.end = c + 1;
                    else { cur = { start: c, end: c + 1, s: st }; curSig = sg; runs.push(cur); }
                }
            }
            if (!runs.length) {
                var s0 = safe(function () { return txtStyle(tf.textRange.characterAttributes); }, null);
                if (!s0) { skip(L.name, "text style could not be read"); continue; }
                runs.push({ start: 0, end: text.length, s: s0 });
            }

            // matrix -> rotation, scale, slant (Illustrator is y-up)
            var m = tf.matrix, a = m.mValueA, b = m.mValueB, cc = m.mValueC, d = m.mValueD;
            var sx = Math.sqrt(a * a + b * b), th = Math.atan2(b, a), det = a * d - b * cc;
            var sy = sx ? det / sx : 1, shear = (sx && sy) ? (a * cc + b * d) / (sx * sy) : 0;

            texts.push({
                name: tf.name || "", layer: L.name, kind: kind, text: text, justify: just,
                pos: [anc[0] - R[0], R[1] - anc[1]],
                rotation: -th * 180 / Math.PI, scale: [sx * 100, Math.abs(sy) * 100],
                skew: Math.atan(shear) * 180 / Math.PI, opacity: tf.opacity,
                style: runs[0].s, runs: runs
            });
        }
        return {
            from: SCRIPT_NAME + " " + VERSION, file: doc.name, artboard: doc.artboards[0].name,
            size: [R[2] - R[0], R[1] - R[3]], texts: texts, skipped: skipped
        };
    }

    function writeSidecar(aiFile, data) {
        var jf = new File(aiFile.fsName.replace(/\.ai$/i, "") + ".text.json");
        jf.encoding = "UTF-8";
        if (!jf.open("w")) return null;
        jf.write(jsonStr(data));
        jf.close();
        return jf;
    }

    function reportLine(outName, st, opts) {
        var extra = [];
        if (st.offArtboard) extra.push(st.offArtboard + " outside the artboard");
        if (st.hidden) extra.push(st.hidden + " hidden");
        if (st.hiddenLayers) extra.push(st.hiddenLayers + " hidden layers");
        if (st.guides) extra.push(st.guides + " guides");
        if (st.stray) extra.push(st.stray + " stray points");
        if (st.emptyText) extra.push(st.emptyText + " empty text");
        var clipInfo = [];
        if (st.clipReleased) clipInfo.push(st.clipReleased + " artboard masks removed");
        if (st.bigKept) clipInfo.push(st.bigKept.length + " large background mask kept whole (" + st.bigKept.join(", ") + ")");
        if (st.clipMatte) clipInfo.push(st.clipMatte + " masks as content + matte (M1, M2…: " + (st.matteInfo || []).join(", ") + "; MATTE layers hidden)");
        if (st.txtOwn) clipInfo.push(st.txtOwn + " text(s) moved out of a group to their own layer");
        if (st.keptWhole) clipInfo.push(st.keptWhole + " layer(s) kept as one layer (unticked)");
        if (st.wholeGroups) clipInfo.push(st.wholeGroups + " group(s) over " + SPLIT_LIMIT + " objects kept as one layer");
        if (st.grow) clipInfo.push("artboard " + st.compW + "x" + st.compH + " (frame " + st.frameW + "x" + st.frameH + " at " +
            st.grow[0] + "," + st.grow[1] + " px: guides + hidden layer FRAME)");
        return ("• " + outName + "  →  " + st.layers + " layers" +
            (st.blended ? ", " + st.blended + " with a blend mode (mode in the name, set it in AE)" : "") +
            (st.txtAlone ? ", " + st.txtAlone + " live text layers" : "") +
            (clipInfo.length ? "\n     " + clipInfo.join(", ") : "") +
            (opts.writeJson && (st.textsLive || st.textsVector) ? "\n     .text.json: " + (st.textsLive || 0) + " text(s) for live text in AE" +
                (st.textsVector ? ", " + st.textsVector + " stay vector (reasons in the file, \"skipped\")" : "") : "") +
            (extra.length ? "\n     deleted: " + extra.join(", ") : ""));
    }

    // ------------------------------------------------------------------ main

    function processInPlace(doc, opts) {
        var src = doc.fullName;
        if (doc.artboards.length !== 1) {
            throw new Error("The file has " + doc.artboards.length + " artboards. \"In the same file\" works on files with one artboard:\n" +
                "split it first (File > Save As > \"Save each artboard to a separate file\"), or choose \"New files\".");
        }
        if (!doc.saved) doc.save();
        var backup = null;
        if (opts.backup) {
            var bdir = new Folder(src.parent.fsName + "/_before AI2AE");   
            if (!bdir.exists) bdir.create();
            backup = new File(bdir.fsName + "/" + decodeURI(src.name));
            if (!src.copy(backup.fsName)) throw new Error("Could not keep a backup copy in:\n" + bdir.fsName);
        }
        var prevUIL = app.userInteractionLevel;
        app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
        var prevCS = safe(function () { return app.coordinateSystem; }, null);
        safe(function () { app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM; });
        var warnings = [], st, cancelled = false;
        try {
            progOpen(1);
            progStep(0, decodeURI(src.name));
            st = prepArtboard(doc, 0, opts, warnings);
            var tdata = opts.writeJson ? collectTexts(doc) : null;   // v3.7, before saving
            progTick("saving");
            checkCancel();
            var so = new IllustratorSaveOptions();
            so.pdfCompatible = true;      
            so.compressed = true;
            so.embedICCProfile = false;
            so.saveMultipleArtboards = false;
            doc.saveAs(src, so);
            if (tdata) {
                st.textsLive = tdata.texts.length; st.textsVector = tdata.skipped.length;
                if (!safe(function () { return writeSidecar(src, tdata); }, null)) warnings.push(decodeURI(src.name) + ": .text.json was not written (folder permissions?).");
            }
        } catch (e) {
            if (!isCancel(e)) throw e;
            cancelled = true;                                        
            try { doc.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {}
            try { app.open(src); } catch (e3) {}
        } finally {
            progClose();
            app.userInteractionLevel = prevUIL;
            if (prevCS !== null) safe(function () { app.coordinateSystem = prevCS; });
        }
        if (cancelled) {
            return { message: "Stopped. The file was not changed:\n" + src.fsName +
                (backup ? "\n\n(The backup copy is identical to the original.)" : ""), outFiles: [], outFolder: src.parent, inPlace: true, cancelled: true };
        }
        var msg = "Done! Saved in the same file:\n" + src.fsName + "\n\n" + reportLine(decodeURI(src.name), st, opts) +
            (backup ? "\n\nCopy of the original: " + backup.fsName : "");
        if (warnings.length) msg += "\n\nCheck:\n- " + warnings.join("\n- ");
        return { message: msg, outFiles: [], outFolder: src.parent, inPlace: true };
    }

    function processFile(src, opts) {
        var outFolder = new Folder(opts.outPath);
        if (outFolder.fsName.length > MAX_DIR) {
            throw new Error("The output folder path is too long for Windows (" + outFolder.fsName.length +
                " characters, limit ~" + MAX_DIR + "). Press \"Change…\" and pick a shorter folder, e.g. on the Desktop.");
        }
        if (!outFolder.exists && !outFolder.create()) throw new Error("Could not create the folder: " + opts.outPath + "\n(missing path, permissions, or OneDrive not synced yet)");

        var stamp = new Date().getTime();
        var tmp = new File(src.parent.fsName + "/.ai2ae_tmp_" + stamp + ext(src));
        if (!src.copy(tmp.fsName)) {
            tmp = new File(Folder.temp.fsName + "/ai2ae_tmp_" + stamp + ext(src));
            if (!src.copy(tmp.fsName)) throw new Error("Could not copy the file.");
        }

        var prevUIL = app.userInteractionLevel;
        app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
        var prevCS = safe(function () { return app.coordinateSystem; }, null);
        safe(function () { app.coordinateSystem = CoordinateSystem.DOCUMENTCOORDINATESYSTEM; });

        var lines = [];
        var warnings = [];
        var abNames = [];
        var outFiles = [];
        var splitDir = null, splitFiles = null;
        var openDoc = null, cancelled = false, N = 0, used = null, lineAt = null, fileAt = null;              
        try {
            var d0 = app.open(tmp);
            openDoc = d0;
            for (var a = 0; a < d0.artboards.length; a++) abNames.push(d0.artboards[a].name);
            var miss = missingLinks(d0);
            if (miss.length) warnings.push(miss.length + " linked images are missing and may come out blank: " + miss.join(", ") + ". Relink (Links panel) or Embed them and run again.");
            N = abNames.length;
            var multi = N > 1;
            progOpen(N + 1);

            if (multi) {
                progStep(0, "Splitting into " + N + " files (one per artboard)…");
                splitDir = new Folder(src.parent.fsName + "/.ai2ae_split_" + stamp);
                if (!splitDir.create()) { splitDir = new Folder(Folder.temp.fsName + "/ai2ae_split_" + stamp); splitDir.create(); }
                splitFiles = safe(function () {
                    var so0 = new IllustratorSaveOptions();
                    so0.saveMultipleArtboards = true;
                    so0.pdfCompatible = false; so0.compressed = false; so0.embedICCProfile = false;
                    var target = new File(splitDir.fsName + "/s.ai"), out = [];
                    function list() { var a = splitDir.getFiles("*.ai"), r = []; for (var z = 0; z < a.length; z++) r.push(a[z]); return r; }
                    for (var k = 0; k < N; k++) {
                        progStep(0, "Splitting: artboard " + (k + 1) + " / " + N + "  \u00B7  " + abNames[k]);
                        so0.artboardRange = String(k + 1);             
                        d0.saveAs(target, so0);

                        var now = list(), got = null;
                        for (var z = 0; z < now.length; z++) {
                            var nmz = decodeURI(now[z].name);
                            if (nmz === "s.ai" || nmz.indexOf("ab_") === 0) continue;
                            got = now[z];
                        }
                        if (!got) return null;                       
                        var newName = "ab_" + pad(k + 1) + ".ai";
                        if (!got.rename(newName)) return null;
                        out.push(new File(splitDir.fsName + "/" + newName));
                    }
                    return out.length === N ? out : null;
                }, null);
            }
            d0.close(SaveOptions.DONOTSAVECHANGES);
            openDoc = null;

            used = {}; lineAt = []; fileAt = [];
            for (var i = 0; i < N; i++) {
                var d, st, idx = i, q;
                if (opts.keepByAb) opts.keepWhole = opts.keepByAb[i] || [];   // v3.16: layers kept whole on THIS artboard
                if (splitFiles) {
                    progStep(i + 1, "artboard " + (i + 1) + " / " + N + "  \u00B7  " + decodeURI(splitFiles[i].name));
                    progTick("opening");
                    d = app.open(splitFiles[i]);
                    openDoc = d;
                    var nm = d.artboards.length ? d.artboards[0].name : "";
                    idx = i;                                         
                    var abI = 0;
                    for (q = 0; q < d.artboards.length; q++) if (d.artboards[q].name === nm) { abI = q; break; }
                    st = prepArtboard(d, abI, opts, warnings, idx + 1);
                } else {
                    progStep(i + 1, "artboard " + (i + 1) + " / " + N + "  \u00B7  " + abNames[i]);
                    progTick("opening the copy");
                    d = app.open(tmp);
                    openDoc = d;
                    st = prepArtboard(d, i, opts, warnings);
                }
                var tdata = opts.writeJson ? collectTexts(d) : null;   // before saving: the area-text copies are deleted again

                var room = MAX_FILE - outFolder.fsName.length - 1;   
                var outName = fitName(baseName(src), multi ? pad(idx + 1) : "", multi ? fileSafe(abNames[idx]) : "", room);
                var f = new File(outFolder.fsName + "/" + outName);
                var so = new IllustratorSaveOptions();
                so.pdfCompatible = true;      
                so.compressed = true;
                so.embedICCProfile = false;
                so.saveMultipleArtboards = false;
                progTick("saving " + outName);
                checkCancel();                                       
                d.saveAs(f, so);
                fileAt[idx] = f;
                d.close(SaveOptions.DONOTSAVECHANGES);
                openDoc = null;
                // v3.7: .text.json for AE_TextFromAI (live text in After Effects), only when asked
                if (tdata) {
                    st.textsLive = tdata.texts.length; st.textsVector = tdata.skipped.length;
                    var jw = safe(function () { return writeSidecar(f, tdata); }, null);
                    if (!jw) warnings.push(outName + ": .text.json was not written (folder permissions?).");
                }

                lineAt[idx] = reportLine(outName, st, opts);
            }
        } catch (e) {
            if (!isCancel(e)) throw e;
            cancelled = true;
        } finally {
            if (openDoc) { try { openDoc.close(SaveOptions.DONOTSAVECHANGES); } catch (e4) {} openDoc = null; }
            if (lineAt) for (var li = 0; li < N; li++) { if (lineAt[li]) lines.push(lineAt[li]); if (fileAt[li]) outFiles.push(fileAt[li]); }
            progClose();
            if (splitDir) safe(function () {
                var fs = splitDir.getFiles();
                for (var z = 0; z < fs.length; z++) fs[z].remove();
                splitDir.remove();
            });
            app.userInteractionLevel = prevUIL;
            if (prevCS !== null) safe(function () { app.coordinateSystem = prevCS; });
            safe(function () { tmp.remove(); });
        }

        var msg = cancelled
            ? "Stopped. " + outFiles.length + " of " + N + " artboards are done, in the folder:\n" + outFolder.fsName +
              "\n(the rest were not processed; the original is unchanged)\n\n" + lines.join("\n")
            : "Done! " + lines.length + " files in the folder:\n" + outFolder.fsName + "\n\n" + lines.join("\n");
        if (warnings.length) msg += "\n\nCheck:\n- " + warnings.join("\n- ");
        return { message: msg, files: lines.length, outFiles: outFiles, warnings: warnings, outFolder: outFolder, cancelled: cancelled };
    }

    $.global.AI2AE = { processFile: processFile, version: VERSION };
    if ($.global.AI2AE_NO_UI) return;

    function runFolder(dirPath, opts) {
        var dir = new Folder(dirPath);
        if (!dir.exists) throw new Error("The folder does not exist: " + dirPath);
        var all = dir.getFiles("*.ai"), names = [], files = [], skipped = [], i, j;
        // results (*_AE.ai) and temp files are left out of the "full file" test: with the output in the same folder (v3.8)
        // "X_AE.ai" would otherwise make "X.ai" look like the full storyboard
        for (i = 0; i < all.length; i++) {
            if (!(all[i] instanceof File)) continue;
            var n0 = decodeURI(all[i].name);
            if (n0.indexOf(".ai2ae") !== 0 && !/_AE\.ai$/i.test(n0)) names.push(n0);
        }
        for (i = 0; i < all.length; i++) {
            if (!(all[i] instanceof File)) continue;
            var nm = decodeURI(all[i].name), base = nm.replace(/\.ai$/i, "");
            if (nm.indexOf(".ai2ae") === 0 || /_AE\.ai$/i.test(nm)) continue;
            var isFull = false;
            for (j = 0; j < names.length; j++) if (names[j] !== nm && names[j].indexOf(base + "_") === 0) { isFull = true; break; }
            if (isFull) { skipped.push(nm + " (the full file)"); continue; }
            files.push(all[i]);
        }
        if (!files.length) throw new Error("No .ai files to process in the folder:\n" + dir.fsName);
        files.sort(function (a, b) { var x = decodeURI(a.name).toLowerCase(), y = decodeURI(b.name).toLowerCase(); return x < y ? -1 : (x > y ? 1 : 0); });
        var lines = [], warnings = [], outFiles = [], outFolder = null, stoppedAt = -1;
        for (i = 0; i < files.length; i++) {
            BATCH = "file " + (i + 1) + " / " + files.length + "  \u00B7  ";
            try {
                var res = processFile(files[i], opts);
                outFolder = res.outFolder;
                var body = res.message.split("\n\n");
                lines.push(body.length > 1 ? body[1].split("\nCheck:")[0] : decodeURI(files[i].name));
                for (j = 0; j < res.warnings.length; j++) warnings.push(decodeURI(files[i].name) + ": " + res.warnings[j]);
                for (j = 0; j < res.outFiles.length; j++) outFiles.push(res.outFiles[j]);
                if (res.cancelled) { stoppedAt = i; break; }
            } catch (e) {
                if (isCancel(e)) { stoppedAt = i; break; }
                warnings.push(decodeURI(files[i].name) + ": " + e.message);
            }
        }
        BATCH = "";
        var msg = (stoppedAt >= 0
            ? "Stopped at file " + (stoppedAt + 1) + " / " + files.length + " (" + decodeURI(files[stoppedAt].name) + "). " +
              outFiles.length + " files done, in the folder:\n"
            : "Done! " + outFiles.length + " files from " + files.length + " artboards in the folder:\n") +
            (outFolder ? outFolder.fsName : opts.outPath) + "\n\n" + lines.join("\n");
        if (skipped.length) msg += "\n\nSkipped: " + skipped.join(", ");
        if (warnings.length) msg += "\n\nCheck:\n- " + warnings.join("\n- ");
        return { message: msg, outFiles: outFiles, outFolder: outFolder || new Folder(opts.outPath), cancelled: stoppedAt >= 0 };
    }

    function main() {
        var doc = null, src = null;
        if (app.documents.length > 0) {
            doc = app.activeDocument;
            src = safe(function () { return doc.fullName; }, null);
            if (!src || !src.exists) { doc = null; src = null; }   
        }
        if (!doc) { alert("Open the storyboard (.ai) in Illustrator and save it, then run the script again.", SCRIPT_NAME); return; }
        var wasSaved = doc.saved;                    // v3.21: the preview switches the active artboard for a moment
        var opts = showDialog(doc, src);
        if (!opts) return;
        CANCEL = false;

        try {
            var res;
            if (opts.batchDir) res = runFolder(opts.batchDir, opts);
            else if (opts.inPlace) {
                if (!doc) { alert("Open the artboard's file first.", SCRIPT_NAME); return; }
                res = processInPlace(doc, opts);
                alert(res.message, SCRIPT_NAME);
                return;                                              
            } else {
                if (!doc) { alert("Open and save the storyboard first, or choose a folder.", SCRIPT_NAME); return; }
                if (!wasSaved) {                                     // v3.15 (v3.21: state before the dialog): offer to save instead of using the old version
                    if (!confirm("Your file has unsaved changes.\n\nSave it now and continue?", false, SCRIPT_NAME)) return;
                    doc.save();
                }
                var miss = missingLinks(doc);
                if (miss.length && !confirm("Missing: " + miss.length + " linked images:\n" + miss.slice(0, 8).join("\n") +
                    (miss.length > 8 ? "\n…" : "") + "\n\nThey may come out blank in the AE files. Relink or Embed them first.\nContinue anyway?")) return;
                res = processFile(src, opts);
            }
            alert(res.message + (res.cancelled || !res.outFiles.length ? "" :
                "\n\nNEXT, IN AFTER EFFECTS\n1. File > Import > File\u2026 > pick the _AE.ai files > Import As: Composition \u2013 Retain Layer Sizes.\n" +
                (opts.writeJson ? "2. Open each comp and run AE_TextFromAI (editable text).\n3. Run AE_Setup (blend modes, mattes, frame).\n" : "2. Run AE_Setup (blend modes, mattes, frame).\n")), SCRIPT_NAME);
            if (opts.openResults && res.outFiles.length && res.outFiles.length <= 10 && !res.cancelled) {

                for (var k = res.outFiles.length - 1; k >= 0; k--) {
                    var ff = res.outFiles[k];
                    safe(function () { app.open(ff); });
                }
            } else {
                safe(function () { res.outFolder.execute(); }); 
            }
        } catch (e) {
            alert("Error: " + e.message + (e.line ? " (line " + e.line + ")" : ""), SCRIPT_NAME, true);
        }
    }

    main();
})();
