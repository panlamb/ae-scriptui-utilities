/*
 * Social Formats Pro v3.1 (After Effects, ExtendScript, ScriptUI panel)
 * Panos Lambrakis - panlamb.github.io/portfolio
 *
 * Two tabs in one panel:
 *  Formats    - copies the main comp into 9:16, 4:5, 1:1, 3:4, 16:9, 2:3, 1.91:1, 4:3 or a custom size. Layers named
 *               bg / logo / disclaimer get their own rule (fill the frame, safe-area
 *               corner, safe-area bottom); everything else hangs on one null in the
 *               centre. Optional: platform UI overlay on the 9:16, a check of text,
 *               logo and disclaimer layers, Render Queue.
 *  Safe Zones - the TikTok / Instagram Reels / Instagram Stories / YouTube Shorts (and Meta ads)
 *               interface as a guide-layer overlay, view switch, check of selected
 *               layers. (Was the separate SafeZoneOverlay panel, v1.1.)
 * One PLATFORMS table feeds both tabs and the Illustrator twin SocialFormatsPro_AI.jsx.
 *
 * INSTALL
 *   Docked:  copy into  .../Adobe After Effects <version>/Scripts/ScriptUI Panels/
 *            restart AE, then Window > SocialFormatsPro.jsx
 *   One-off: File > Scripts > Run Script File... (floating window)
 *
 * v3.1 (17 Dec 2026): Instagram Stories added as its own platform (Safe Zones, Organic safe area, check).
 * v3.0 (17 Dec 2026): merged with SafeZoneOverlay 1.1; English UI; scale modes Fit / Fill /
 *   Fit safe area / 100 %; 8 known formats + custom W x H; 9:16 safe area House rule or Organic; re-runs get numbered names;
 *   rule bounds over the whole layer time; warnings for parents and expressions; spatial
 *   tangents scaled; progress + Esc; check after converting.
 * v2.0: name rules, our own safe zones, unlock before parenting, independent precomps,
 *   all formats button, optional Render Queue.
 *
 * Free to use in personal and commercial projects. Do not resell or re-upload the script.
 */

(function socialFormatsPro(thisObj) {
    var TOOL = "Social Formats Pro";
    var VERSION = "3.1";
    var TAG = "SZO:";                 // overlay layer comment tag: SZO:<platform key> (same as SafeZoneOverlay 1.x)
    var UI_FOLDER = "_UI Overlays";
    var OUT_FOLDER = "_Social_Versions";
    var NULL_NAME = "[SOCIAL_LAYOUT_MASTER]";
    var GUIDE_NAME = "[Safe Zones]";
    var REF_W = 1080, REF_H = 1920;   // reference frame for every 9:16 coordinate
    var EDGE = 60;                    // left / right edge margin for a platform's safe box
    var DOT = " \u00B7 ";

    // ============================================================ shared table
    // Keep in step with SocialFormatsPro_AI.jsx (same table, colours 0-255 there).
    // Rect = [x1, y1, x2, y2] on 1080x1920. shape: "r" rect, "e" ellipse.
    // zone: "top" | "right" | "left" | "bottom" | "bar" (full width, top or bottom by position) | "note" (drawn, not a limit)
    var PLATFORMS = [
        { key: "tiktok", name: "TikTok", color: [0.25, 0.85, 0.95], els: [
            ["Status bar",          "r", [0, 0, 1080, 70],        "bar"],
            ["LIVE",                "r", [40, 110, 140, 190],     "top"],
            ["Following / For You", "r", [300, 110, 780, 190],    "top"],
            ["Search",              "e", [970, 110, 1050, 190],   "top"],
            ["Profile +",           "e", [950, 980, 1050, 1080],  "right"],
            ["Like",                "e", [960, 1130, 1040, 1210], "right"],
            ["Comment",             "e", [960, 1270, 1040, 1350], "right"],
            ["Save",                "e", [960, 1410, 1040, 1490], "right"],
            ["Share",               "e", [960, 1550, 1040, 1630], "right"],
            ["Sound disc",          "e", [955, 1690, 1045, 1780], "right"],
            ["@username",           "r", [30, 1560, 500, 1610],   "bottom"],
            ["Caption",             "r", [30, 1620, 860, 1720],   "bottom"],
            ["Sound line",          "r", [30, 1730, 700, 1775],   "bottom"],
            ["Navigation",          "r", [0, 1800, 1080, 1920],   "bar"]
        ]},
        { key: "reels", name: "Instagram Reels", color: [0.95, 0.35, 0.75], els: [
            ["Status bar",          "r", [0, 0, 1080, 70],        "bar"],
            ["Reels",               "r", [40, 100, 240, 180],     "top"],
            ["Camera",              "e", [970, 100, 1050, 180],   "top"],
            ["Like",                "e", [965, 1180, 1045, 1260], "right"],
            ["Comment",             "e", [965, 1320, 1045, 1400], "right"],
            ["Share",               "e", [965, 1460, 1045, 1540], "right"],
            ["More",                "r", [965, 1580, 1045, 1640], "right"],
            ["Audio",               "r", [965, 1690, 1045, 1770], "right"],
            ["Profile",             "e", [30, 1540, 110, 1620],   "bottom"],
            ["Username / Follow",   "r", [125, 1555, 560, 1605],  "bottom"],
            ["Caption",             "r", [30, 1635, 880, 1705],   "bottom"],
            ["Audio line",          "r", [30, 1720, 620, 1765],   "bottom"],
            ["Navigation",          "r", [0, 1800, 1080, 1920],   "bar"]
        ]},
        { key: "stories", name: "Instagram Stories", color: [0.65, 0.45, 1.0], els: [
            // Organic Stories: keep about 250 px at the top (progress bar, profile, close) and about 340 px at the
            // bottom (Send message, like, share) clear; third-party guides Dec 2026 (no official Meta number for organic).
            ["Top 250 px: keep clear", "r", [0, 0, 1080, 250],     "bar"],
            ["Progress bar",        "r", [16, 70, 1064, 86],      "note"],
            ["Profile / name",      "r", [30, 110, 620, 200],     "note"],
            ["More / Close",        "r", [860, 110, 1050, 200],   "note"],
            ["Send message",        "r", [30, 1720, 790, 1830],   "note"],
            ["Like / Share",        "r", [820, 1720, 1050, 1830], "note"],
            ["Bottom 340 px: keep clear", "r", [0, 1580, 1080, 1920], "bar"]
        ]},
        { key: "shorts", name: "YouTube Shorts", color: [1.0, 0.8, 0.2], els: [
            ["Status bar",          "r", [0, 0, 1080, 70],        "bar"],
            ["Search",              "e", [890, 95, 970, 175],     "top"],
            ["More",                "e", [990, 95, 1060, 175],    "top"],
            ["Like",                "e", [960, 1000, 1040, 1080], "right"],
            ["Dislike",             "e", [960, 1140, 1040, 1220], "right"],
            ["Comment",             "e", [960, 1280, 1040, 1360], "right"],
            ["Share",               "e", [960, 1420, 1040, 1500], "right"],
            ["Remix",               "e", [960, 1560, 1040, 1640], "right"],
            ["Sound",               "r", [960, 1690, 1040, 1770], "right"],
            ["Channel",             "e", [30, 1560, 100, 1630],   "bottom"],
            ["Name / Subscribe",    "r", [115, 1570, 600, 1620],  "bottom"],
            ["Title",               "r", [30, 1650, 880, 1720],   "bottom"],
            ["Sound line",          "r", [30, 1735, 600, 1775],   "bottom"],
            ["Progress bar",        "r", [0, 1785, 1080, 1800],   "bar"],
            ["Navigation",          "r", [0, 1800, 1080, 1920],   "bar"]
        ]},
        { key: "metaads", name: "Meta ads", color: [1.0, 0.55, 0.15], els: [
            // Meta Stories / Reels ads guardrail: top 14 %, bottom 35 %, sides 6 % (houseofmarketers.com, Nov 2026, from Meta help)
            ["Ads: top 14%",        "r", [0, 0, 1080, 269],       "bar"],
            ["Ads: left 6%",        "r", [0, 269, 65, 1248],      "left"],
            ["Ads: right 6%",       "r", [1015, 269, 1080, 1248], "right"],
            ["Ads with disclaimer: bottom 40%", "r", [0, 1152, 1080, 1248], "note"],
            ["Ads: bottom 35%",     "r", [0, 1248, 1080, 1920],   "bar"]
        ]}
    ];
    var SAFE_COLOR = [0.3, 0.95, 0.45];

    // House rule for 9:16 text (video-tests docs/rules/delivery.md): y 270-1248, x 120-960,
    // and x <= 838 below y 840 (the right-hand buttons). Matches Meta's ads guardrail.
    var HOUSE_916 = { box: [120, 270, 960, 1248], br: 838, split: 840 };

    // Known formats. Any other size: the Custom row (W x H). Ticked by default: 9:16, 4:5, 1:1.
    var FORMATS = [
        { key: "9x16",  w: 1080, h: 1920, label: "9:16",   use: "Reels / TikTok / Shorts / Stories", on: true },
        { key: "4x5",   w: 1080, h: 1350, label: "4:5",    use: "Instagram / Facebook feed",         on: true },
        { key: "1x1",   w: 1080, h: 1080, label: "1:1",    use: "square feed",                       on: true },
        { key: "3x4",   w: 1080, h: 1440, label: "3:4",    use: "Instagram profile grid",            on: false },
        { key: "16x9",  w: 1920, h: 1080, label: "16:9",   use: "YouTube / LinkedIn / web",          on: false },
        { key: "2x3",   w: 1000, h: 1500, label: "2:3",    use: "Pinterest",                         on: false },
        { key: "191x1", w: 1200, h: 628,  label: "1.91:1", use: "LinkedIn / Facebook link ads",      on: false },
        { key: "4x3",   w: 1440, h: 1080, label: "4:3",    use: "presentations / classic",           on: false }
    ];
    var MARGIN = 0.06;   // safe margin of every non-9:16 format: 6 % of the short side (65 px at 1080)

    // Name rules (English and Greek words, lower case). Greek as \u escapes so the file stays ASCII.
    var RE_BG = /(^|[\s_\-\/\.])(bg|background|backdrop|\u03C6[\u03BF\u03CC]\u03BD\u03C4[\u03BFo])([\s_\-\/\.\d]|$)/;
    var RE_LOGO = /(logo|\u03BB\u03BF\u03B3[\u03BF\u03CC]\u03C4\u03C5\u03C0)/;
    var RE_DISC = /(disclaimer|legal|\u03BD\u03BF\u03BC\u03B9\u03BA|\u03C5\u03C0\u03B5[\u03C5\u03CD]\u03B8\u03C5\u03BD)/;

    // ============================================================ small helpers
    function inArr(a, v) { for (var i = 0; i < a.length; i++) if (a[i] === v) return true; return false; }
    function activeComp() {
        var c = app.project ? app.project.activeItem : null;
        return (c && c instanceof CompItem) ? c : null;
    }
    function platformsFor(keys) {
        var out = [], i;
        for (i = 0; i < PLATFORMS.length; i++) if (inArr(keys, PLATFORMS[i].key)) out.push(PLATFORMS[i]);
        return out;
    }
    function escPressed() {
        try { var k = ScriptUI.environment.keyboardState; return k && k.keyName === "Escape"; } catch (e) { return false; }
    }

    // safe box of one platform, in reference coordinates
    function safeBox(P) {
        var top = 0, bottom = REF_H, right = REF_W - EDGE, left = EDGE, i, r, z;
        for (i = 0; i < P.els.length; i++) {
            r = P.els[i][2]; z = P.els[i][3];
            if (z === "bar") z = (r[1] < REF_H / 2) ? "top" : "bottom";
            if (z === "top" && r[3] > top) top = r[3];
            if (z === "bottom" && r[1] < bottom) bottom = r[1];
            if (z === "right" && r[0] < right) right = r[0];
            if (z === "left" && r[2] > left) left = r[2];
        }
        return [left, top + 10, right - 10, bottom - 10];
    }
    function commonBox(list) {
        var b = [0, 0, REF_W, REF_H], i, s;
        for (i = 0; i < list.length; i++) {
            s = safeBox(list[i]);
            b = [Math.max(b[0], s[0]), Math.max(b[1], s[1]), Math.min(b[2], s[2]), Math.min(b[3], s[3])];
        }
        return b;
    }

    function isVertical(w, h) { return h > 0 && Math.abs(w / h - 0.5625) <= 0.01; }
    // the safe area a format uses, in its own pixels: { box:[l,t,r,b], br: right edge below split (or null), split }
    function formatSafe(F, mode) {
        if (isVertical(F.w, F.h)) {
            var sx = F.w / REF_W, sy = F.h / REF_H, b;
            if (mode === "organic") {
                b = commonBox(platformsFor(["tiktok", "reels", "shorts", "stories"]));
                return { box: [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy], br: null, split: null };
            }
            b = HOUSE_916.box;
            return { box: [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy], br: HOUSE_916.br * sx, split: HOUSE_916.split * sy };
        }
        var m = Math.round(MARGIN * Math.min(F.w, F.h));
        return { box: [m, m, F.w - m, F.h - m], br: null, split: null };
    }

    function findFolder(name) {
        var p = app.project, i;
        for (i = 1; i <= p.numItems; i++) if (p.item(i) instanceof FolderItem && p.item(i).name === name) return p.item(i);
        return null;
    }
    function getFolder(name) { return findFolder(name) || app.project.items.addFolder(name); }

    // every item name in the project, once per run (lookup map, not a walk per name)
    function nameIndex() {
        var m = {}, i;
        for (i = 1; i <= app.project.numItems; i++) m["n:" + app.project.item(i).name] = true;
        return m;
    }
    function uniqueName(base, idx) {
        var n = base, k = 2;
        while (idx["n:" + n]) { n = base + " " + k; k++; }
        idx["n:" + n] = true;
        return n;
    }

    // ============================================================ geometry
    function pv(p, t) { return p.valueAtTime(t, false); }
    function posAt(L, t) {
        var tr = L.property("ADBE Transform Group"), p = tr.property("ADBE Position");
        if (p.dimensionsSeparated) return [pv(tr.property("ADBE Position_0"), t), pv(tr.property("ADBE Position_1"), t)];
        return pv(p, t);
    }
    // layer space -> comp space (2D: anchor, scale, Z rotation, parents)
    function toComp(L, pt, t) {
        var tr = L.property("ADBE Transform Group");
        var a = pv(tr.property("ADBE Anchor Point"), t), p = posAt(L, t), s = pv(tr.property("ADBE Scale"), t);
        var rp = tr.property("ADBE Rotate Z"), r = (rp ? pv(rp, t) : 0) * Math.PI / 180;
        var dx = (pt[0] - a[0]) * s[0] / 100, dy = (pt[1] - a[1]) * s[1] / 100;
        var out = [p[0] + dx * Math.cos(r) - dy * Math.sin(r), p[1] + dx * Math.sin(r) + dy * Math.cos(r)];
        return L.parent ? toComp(L.parent, out, t) : out;
    }
    function boundsAt(L, t) {
        var r;
        try { r = L.sourceRectAtTime(t, true); } catch (e) { return null; }
        if (!r || r.width <= 0 || r.height <= 0) return null;
        var cs = [[r.left, r.top], [r.left + r.width, r.top], [r.left, r.top + r.height], [r.left + r.width, r.top + r.height]];
        var b = [Infinity, Infinity, -Infinity, -Infinity], c, p;
        for (c = 0; c < 4; c++) {
            p = toComp(L, cs[c], t);
            b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]);
        }
        return b; // [left, top, right, bottom]
    }
    // union of the layer's box over its time in the comp: in, out and 8 moments between
    function boundsOverTime(L, comp) {
        var tIn = Math.max(0, L.inPoint), tOut = Math.min(comp.duration, L.outPoint) - comp.frameDuration;
        if (tOut < tIn) tOut = tIn;
        var u = null, i, t, b;
        for (i = 0; i <= 9; i++) {
            t = tIn + (tOut - tIn) * i / 9;
            b = boundsAt(L, t);
            if (!b) continue;
            if (!u) u = [b[0], b[1], b[2], b[3]];
            else u = [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])];
        }
        return u;
    }
    function hasExpr(p) { try { return p && p.canSetExpression && p.expressionEnabled && p.expression !== ""; } catch (e) { return false; } }
    function posHasExpr(L) {
        var tr = L.property("ADBE Transform Group"), p = tr.property("ADBE Position");
        if (p.dimensionsSeparated) return hasExpr(tr.property("ADBE Position_0")) || hasExpr(tr.property("ADBE Position_1"));
        return hasExpr(p);
    }

    // ============================================================ formats
    function ruleOf(L) {
        var n = String(L.name).toLowerCase();
        if (RE_BG.test(n)) return "bg";
        if (RE_LOGO.test(n)) return "logo";
        if (RE_DISC.test(n)) return "disc";
        return null;
    }

    function deepDuplicate(comp, suffix, map, idx) {
        var d = comp.duplicate();
        d.name = uniqueName(comp.name + suffix, idx);
        for (var i = 1; i <= d.numLayers; i++) {
            var L = d.layer(i);
            if (!(L.source instanceof CompItem)) continue;
            var s = L.source;
            if (!map["c" + s.id]) {
                map["c" + s.id] = deepDuplicate(s, suffix, map, idx);
                map["c" + s.id].parentFolder = s.parentFolder;
            }
            var lk = L.locked;
            L.locked = false;
            L.replaceSource(map["c" + s.id], false);
            L.locked = lk;
        }
        return d;
    }

    // scale for everything the rules don't cover
    function baseScale(mode, origW, origH, F, safe) {
        if (mode === "fill") return Math.max(F.w / origW, F.h / origH);
        if (mode === "safe") {
            var b = safe.box, sw = (safe.br ? safe.br : b[2]) - b[0], sh = b[3] - b[1];
            return Math.min(sw / origW, sh / origH);
        }
        if (mode === "same") return 1;
        return Math.min(F.w / origW, F.h / origH);      // fit (whole frame visible)
    }

    // unparented layer: point B (old comp) -> T (new comp), scale x k. Keyframes and spatial tangents too.
    function mapLayer(L, B, T, k) {
        var tr = L.property("ADBE Transform Group"), pos = tr.property("ADBE Position"), sc = tr.property("ADBE Scale");
        function mp(v, axis) { return T[axis] + (v - B[axis]) * k; }
        function mapVal(v) {
            var o = [mp(v[0], 0), mp(v[1], 1)];
            if (v.length > 2) o.push(v[2]);
            return o;
        }
        function each(p, fn) {
            if (p.numKeys > 0) { for (var i = 1; i <= p.numKeys; i++) p.setValueAtKey(i, fn(p.keyValue(i))); }
            else p.setValue(fn(p.value));
        }
        if (pos.dimensionsSeparated) {
            each(tr.property("ADBE Position_0"), function (v) { return mp(v, 0); });
            each(tr.property("ADBE Position_1"), function (v) { return mp(v, 1); });
        } else {
            each(pos, mapVal);
            // motion-path handles scale with the move, or curved paths bend the wrong way
            if (pos.numKeys > 1 && k !== 1) {
                for (var i = 1; i <= pos.numKeys; i++) {
                    try {
                        var ti = pos.keyInSpatialTangent(i), to = pos.keyOutSpatialTangent(i), j;
                        var ni = [], no = [];
                        for (j = 0; j < ti.length; j++) { ni.push(j < 2 ? ti[j] * k : ti[j]); no.push(j < 2 ? to[j] * k : to[j]); }
                        pos.setSpatialTangentsAtKey(i, ni, no);
                    } catch (eT) {}
                }
            }
        }
        each(sc, function (v) { var o = [v[0] * k, v[1] * k]; if (v.length > 2) o.push(v[2] * k); return o; });
    }

    function addGuide(comp, F, safe) {
        var g = comp.layers.addShape();
        g.name = GUIDE_NAME;
        g.guideLayer = true;
        var tr = g.property("ADBE Transform Group");
        tr.property("ADBE Anchor Point").setValue([0, 0]);
        tr.property("ADBE Position").setValue([0, 0]);
        var root = g.property("ADBE Root Vectors Group");
        function band(x, y, w, h) {
            if (w <= 0 || h <= 0) return;
            var grp = root.addProperty("ADBE Vector Group");
            var cnt = grp.property("ADBE Vectors Group");
            var rect = cnt.addProperty("ADBE Vector Shape - Rect");
            rect.property("ADBE Vector Rect Size").setValue([w, h]);
            rect.property("ADBE Vector Rect Position").setValue([x + w / 2, y + h / 2]);
            var fill = cnt.addProperty("ADBE Vector Graphic - Fill");
            fill.property("ADBE Vector Fill Color").setValue([1.0, 0.2, 0.3]);
            fill.property("ADBE Vector Fill Opacity").setValue(25);
        }
        var s = safe.box, W = F.w, H = F.h;
        band(0, 0, W, s[1]);                         // top
        band(0, s[3], W, H - s[3]);                  // bottom
        band(0, s[1], s[0], s[3] - s[1]);            // left
        if (safe.br) {
            band(s[2], s[1], W - s[2], safe.split - s[1]);                    // right, above split
            band(safe.br, safe.split, W - safe.br, s[3] - safe.split);         // right, below split (wider band)
        } else {
            band(s[2], s[1], W - s[2], s[3] - s[1]);
        }
        g.locked = true;
        return g;
    }

    // which layers the after-convert check looks at: text layers + ruled logo / disclaimer
    function checkTargets(comp) {
        var out = [], i, L, r;
        for (i = 1; i <= comp.numLayers; i++) {
            L = comp.layer(i);
            if (L.guideLayer || !L.enabled || L.nullLayer) continue;
            if (String(L.comment).indexOf(TAG) === 0 || L.name === GUIDE_NAME) continue;
            r = ruleOf(L);
            if (L instanceof TextLayer || r === "logo" || r === "disc") out.push(L);
        }
        return out;
    }

    function convertToFormat(master, F, o, idx, report, progress) {
        var safe = formatSafe(F, o.safeMode);
        var vertical = isVertical(F.w, F.h);
        var origW = master.width, origH = master.height;
        var suffix = "_" + F.key;
        var newComp;
        if (o.deep) newComp = deepDuplicate(master, suffix, {}, idx);
        else { newComp = master.duplicate(); newComp.name = uniqueName(master.name + suffix, idx); }
        newComp.parentFolder = getFolder(OUT_FOLDER);

        var baseK = baseScale(o.scale, origW, origH, F, safe);
        var s = safe.box;
        var notes = [];

        // 1. rules (measured on the old positions, over the whole layer time)
        var ruled = {}, applied = { bg: 0, logo: 0, disc: 0 }, i, L, rule;
        if (o.rules) {
            for (i = 1; i <= newComp.numLayers; i++) {
                L = newComp.layer(i);
                rule = ruleOf(L);
                if (!rule) continue;
                if (i % 5 === 0) progress(F.label + ": rules " + i + " / " + newComp.numLayers);
                if (!(L instanceof AVLayer)) continue;
                if (L.parent) { notes.push(L.name + ": has a parent, rule skipped (it follows its parent)"); continue; }
                var b = boundsOverTime(L, newComp);
                if (!b) { notes.push(L.name + ": no visible box, rule skipped"); continue; }
                var bw = b[2] - b[0], bh = b[3] - b[1], k, B, T;
                if (rule === "bg") {
                    k = Math.max(F.w / bw, F.h / bh);
                    B = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
                    T = [F.w / 2, F.h / 2];
                } else if (rule === "logo") {
                    k = Math.min(baseK, ((s[2] - s[0]) * 0.4) / bw);   // at most 40 % of the safe width
                    B = [b[0], b[1]];
                    T = [s[0], s[1]];
                } else {
                    var right = safe.br ? safe.br : s[2];
                    k = Math.min(baseK, (right - s[0]) / bw);
                    B = [(b[0] + b[2]) / 2, b[3]];
                    T = [(s[0] + right) / 2, s[3]];
                }
                if (posHasExpr(L)) notes.push(L.name + ": Position has an expression, only its base value moved - check it");
                if (hasExpr(L.property("ADBE Transform Group").property("ADBE Scale"))) notes.push(L.name + ": Scale has an expression - check it");
                ruled["i" + L.index] = { layer: L, B: B, T: T, k: k };
                applied[rule]++;
            }
        }

        // 2. new size
        newComp.width = F.w;
        newComp.height = F.h;

        // 3. apply the rules
        for (var ri in ruled) {
            if (!ruled.hasOwnProperty(ri)) continue;
            var R = ruled[ri], lk = R.layer.locked;
            R.layer.locked = false;
            try { mapLayer(R.layer, R.B, R.T, R.k); } catch (e) { notes.push(R.layer.name + ": " + e.message); }
            R.layer.locked = lk;
        }

        // 4. everything else on one null in the centre
        var masterNull = newComp.layers.addNull();
        masterNull.name = NULL_NAME;
        var ntr = masterNull.property("ADBE Transform Group");
        ntr.property("ADBE Anchor Point").setValue([50, 50]);
        ntr.property("ADBE Position").setValue([origW / 2, origH / 2]);
        var nullId = masterNull.index;   // 1 after addNull: every old layer i is now i + 1
        for (var j = 2; j <= newComp.numLayers; j++) {
            if (j % 10 === 0) progress(F.label + ": layout " + j + " / " + newComp.numLayers);
            var lyr = newComp.layer(j);
            if (lyr.parent !== null || ruled["i" + (j - 1)]) continue;
            var wasLocked = lyr.locked;
            lyr.locked = false;
            try { lyr.parent = masterNull; } catch (e2) { notes.push(lyr.name + ": could not be parented to the null"); }
            lyr.locked = wasLocked;
        }
        ntr.property("ADBE Position").setValue([F.w / 2, F.h / 2]);
        if (baseK !== 1) ntr.property("ADBE Scale").setValue([baseK * 100, baseK * 100]);

        if (o.guide) addGuide(newComp, F, safe);
        if (vertical && o.overlay && o.ov.keys.length > 0) {
            try { addOverlays(newComp, o.ov); } catch (e3) { notes.push("UI overlay: " + e3.toString()); }
        }
        if (o.rq) { try { app.project.renderQueue.items.add(newComp); } catch (e4) { notes.push("could not add to the Render Queue"); } }

        report.push("== " + newComp.name + "  (" + F.w + "x" + F.h + ", scale " + Math.round(baseK * 1000) / 10 + " %, rules: " +
                    applied.bg + " bg, " + applied.logo + " logo, " + applied.disc + " disclaimer)");
        for (i = 0; i < notes.length; i++) report.push("   note: " + notes[i]);

        // 5. check text / logo / disclaimer layers against the safe area (and the platform UI on 9:16)
        if (o.check) {
            var targets = checkTargets(newComp);
            var plats = vertical ? platformsFor(o.ov.keys.length ? o.ov.keys : ["tiktok", "reels", "stories", "shorts"]) : [];
            var lines = checkLayers(newComp, targets, plats, safe, function (n, m, name) { progress(F.label + ": check " + n + " / " + m + "  " + name); });
            if (targets.length === 0) report.push("   check: no text, logo or disclaimer layers found");
            for (i = 0; i < lines.length; i++) report.push("   " + lines[i]);
        }
        return newComp;
    }

    // ============================================================ safe zones: overlay
    function taggedLayers(comp) {
        var out = [], i, L;
        for (i = 1; i <= comp.numLayers; i++) {
            L = comp.layer(i);
            if (String(L.comment).indexOf(TAG) === 0) out.push(L);
        }
        return out;
    }

    function addShape(root, kind, r, sx, sy, col, fillOp, strokeW, dashed) {
        var grp = root.addProperty("ADBE Vector Group");
        var cnt = grp.property("ADBE Vectors Group");
        var w = (r[2] - r[0]) * sx, h = (r[3] - r[1]) * sy;
        var cx = (r[0] + r[2]) / 2 * sx, cy = (r[1] + r[3]) / 2 * sy;
        var s;
        if (kind === "e") {
            s = cnt.addProperty("ADBE Vector Shape - Ellipse");
            s.property("ADBE Vector Ellipse Size").setValue([w, h]);
            s.property("ADBE Vector Ellipse Position").setValue([cx, cy]);
        } else {
            s = cnt.addProperty("ADBE Vector Shape - Rect");
            s.property("ADBE Vector Rect Size").setValue([w, h]);
            s.property("ADBE Vector Rect Position").setValue([cx, cy]);
            s.property("ADBE Vector Rect Roundness").setValue(Math.min(12 * sx, h / 2));
        }
        if (strokeW > 0) {
            var st = cnt.addProperty("ADBE Vector Graphic - Stroke");
            st.property("ADBE Vector Stroke Color").setValue(col);
            st.property("ADBE Vector Stroke Width").setValue(strokeW);
            if (dashed) {
                try {
                    var d = st.property("ADBE Vector Stroke Dashes");
                    d.addProperty("ADBE Vector Stroke Dash 1").setValue(18 * sx);
                    d.addProperty("ADBE Vector Stroke Gap 1").setValue(12 * sx);
                } catch (e1) {}
            }
        }
        if (fillOp > 0) {
            var f = cnt.addProperty("ADBE Vector Graphic - Fill");
            f.property("ADBE Vector Fill Color").setValue(col);
            f.property("ADBE Vector Fill Opacity").setValue(fillOp);
        }
        return grp;
    }

    function shapeLayer(comp, name) {
        var L = comp.layers.addShape();
        L.name = name;
        var tr = L.property("ADBE Transform Group");
        tr.property("ADBE Anchor Point").setValue([0, 0]);
        tr.property("ADBE Position").setValue([0, 0]);
        return L;
    }

    function addLabel(comp, text, x, y, size, col, just) {
        var L = comp.layers.addText(text);
        var p = L.property("ADBE Text Properties").property("ADBE Text Document");
        var td = p.value;
        try { td.resetCharStyle(); } catch (e0) {}
        td.fontSize = size;
        td.applyFill = true;
        td.fillColor = col;
        td.applyStroke = true;
        td.strokeColor = [0, 0, 0];
        td.strokeWidth = Math.max(1, size * 0.12);
        td.strokeOverFill = false;
        try { td.font = "Arial-BoldMT"; } catch (e1) {}
        td.justification = just || ParagraphJustification.LEFT_JUSTIFY;
        p.setValue(td);
        L.property("ADBE Transform Group").property("ADBE Position").setValue([x, y]);
        return L;
    }

    // one precomp: the platform's interface (P) or the common safe box (P null)
    function buildOverlayComp(target, P, list, opt) {
        var W = target.width, H = target.height;
        var sx = W / REF_W, sy = H / REF_H, s = Math.min(sx, sy);
        var name = "[UI] " + (P ? P.name : "Safe box (all)") + " " + W + "x" + H;
        var c = app.project.items.addComp(name, W, H, target.pixelAspect, target.duration, target.frameRate);
        c.parentFolder = getFolder(UI_FOLDER);
        c.bgColor = [0, 0, 0];
        var i, e, r, box, L;

        if (P) {
            L = shapeLayer(c, P.name + " interface");
            var root = L.property("ADBE Root Vectors Group");
            for (i = 0; i < P.els.length; i++) {
                e = P.els[i];
                addShape(root, e[1], e[2], sx, sy, P.color, opt.fill, 3 * s, false);
            }
            if (opt.labels) {
                for (i = 0; i < P.els.length; i++) {
                    e = P.els[i]; r = e[2];
                    if (e[0] === "Status bar" || (r[3] - r[1]) < 30 || (r[2] - r[0]) < 100) continue;
                    if (e[3] === "right") {
                        addLabel(c, e[0], (r[0] - 12) * sx, ((r[1] + r[3]) / 2 + 8) * sy, 22 * s, P.color, ParagraphJustification.RIGHT_JUSTIFY);
                    } else if (e[1] === "e" && e[3] === "bottom") {
                        continue;  // avatar next to the username: no room for a label
                    } else if (e[1] === "e") {
                        addLabel(c, e[0], (r[0] + r[2]) / 2 * sx, (r[3] + 26) * sy, 20 * s, P.color, ParagraphJustification.CENTER_JUSTIFY);
                    } else {
                        addLabel(c, e[0], (r[0] + 14) * sx, ((r[1] + r[3]) / 2 + 8) * sy, 22 * s, P.color, ParagraphJustification.LEFT_JUSTIFY);
                    }
                }
                addLabel(c, P.name, W / 2, 255 * sy, 34 * s, P.color, ParagraphJustification.CENTER_JUSTIFY);
            }
            box = safeBox(P);
        } else {
            box = commonBox(list);
            L = shapeLayer(c, "Outside safe box");
            var rt = L.property("ADBE Root Vectors Group");
            var bands = [[0, 0, REF_W, box[1]], [0, box[3], REF_W, REF_H], [0, box[1], box[0], box[3]], [box[2], box[1], REF_W, box[3]]];
            for (i = 0; i < bands.length; i++) addShape(rt, "r", bands[i], sx, sy, [1, 0.2, 0.3], 22, 0, false);
            if (opt.labels) {
                var names = [];
                for (i = 0; i < list.length; i++) names.push(list[i].name);
                addLabel(c, "Safe for: " + names.join(" + "), box[0] * sx + 8 * s, (box[1] + 34) * sy, 26 * s, SAFE_COLOR, ParagraphJustification.LEFT_JUSTIFY);
                addLabel(c, Math.round((box[2] - box[0]) * sx) + " x " + Math.round((box[3] - box[1]) * sy) + " px", box[0] * sx + 8 * s, (box[3] - 14) * sy, 22 * s, SAFE_COLOR, ParagraphJustification.LEFT_JUSTIFY);
            }
        }
        if (opt.safe || !P) {
            var SL = shapeLayer(c, "Safe box");
            addShape(SL.property("ADBE Root Vectors Group"), "r", box, sx, sy, SAFE_COLOR, 0, 3 * s, true);
        }
        for (i = 1; i <= c.numLayers; i++) c.layer(i).locked = true;
        return c;
    }

    function removeOverlays(comp) {
        var Ls = taggedLayers(comp), used = [], i, src;
        for (i = 0; i < Ls.length; i++) {
            src = Ls[i].source;
            Ls[i].locked = false;
            Ls[i].remove();
            if (src) used.push(src);
        }
        for (i = 0; i < used.length; i++) {
            try { if (used[i].usedIn.length === 0) used[i].remove(); } catch (e) {}
        }
        return Ls.length;
    }

    function addOverlays(comp, opt) {
        var list = platformsFor(opt.keys), i, c, L, made = [];
        removeOverlays(comp);
        if (opt.common && list.length > 0) {
            c = buildOverlayComp(comp, null, list, opt);
            made.push([c, "safe"]);
        }
        for (i = list.length - 1; i >= 0; i--) made.push([buildOverlayComp(comp, list[i], list, opt), list[i].key]);
        for (i = 0; i < made.length; i++) {
            L = comp.layers.add(made[i][0]);
            L.moveToBeginning();
            L.comment = TAG + made[i][1];
            L.guideLayer = !opt.render;
            L.startTime = 0;
            L.inPoint = 0;
            L.outPoint = comp.duration;
            L.property("ADBE Transform Group").property("ADBE Opacity").setValue(opt.opacity);
            L.locked = true;
        }
        applyView(comp, opt.view);
        return made.length;
    }

    function applyView(comp, view) {
        var Ls = taggedLayers(comp), i, k, on;
        for (i = 0; i < Ls.length; i++) {
            k = String(Ls[i].comment).substring(TAG.length);
            on = (view === "all") || (view === k) || (k === "safe" && view !== "none");
            Ls[i].locked = false;
            Ls[i].enabled = on;
            Ls[i].locked = true;
        }
        return Ls.length;
    }

    // ============================================================ check
    function hit(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
    function fmtT(t) { return (Math.round(t * 10) / 10) + " s"; }
    // safe area in comp pixels; 0.5 px tolerance
    function outsideSafe(r, safe) {
        var b = safe.box, e = 0.5;
        if (r[0] < b[0] - e || r[1] < b[1] - e || r[2] > b[2] + e || r[3] > b[3] + e) return true;
        if (safe.br && r[3] > safe.split + e && r[2] > safe.br + e) return true;
        return false;
    }

    // layers: AV layers to check; plats: platforms whose UI to test (may be empty); safe: safe area or null
    function checkLayers(comp, layers, plats, safe, progress) {
        var lines = [], i, j, k, P, L, t, r, rr;
        var sx = comp.width / REF_W, sy = comp.height / REF_H;
        for (i = 0; i < layers.length; i++) {
            L = layers[i];
            if (String(L.comment).indexOf(TAG) === 0) continue;
            if (L.nullLayer || L instanceof CameraLayer || L instanceof LightLayer) continue;
            if (escPressed()) { lines.push("-- check stopped with Esc at " + L.name); break; }
            progress(i + 1, layers.length, L.name);
            var hits = {}, order = [], note = "";
            if (L.threeDLayer) note = " (3D layer, checked as 2D)";
            var tIn = Math.max(0, L.inPoint), tOut = Math.min(comp.duration, L.outPoint);
            var step = Math.max(comp.frameDuration, 0.25, (tOut - tIn) / 60);   // at most ~60 samples a layer
            for (t = tIn; t < tOut; t += step) {
                r = boundsAt(L, t);
                if (!r) continue;
                if (safe) {
                    if (outsideSafe(r, safe)) {
                        if (!hits.safe) { hits.safe = [t, t]; order.push("safe"); } else { hits.safe[1] = t; }
                    }
                }
                for (j = 0; j < plats.length; j++) {
                    P = plats[j];
                    for (k = 0; k < P.els.length; k++) {
                        if (P.els[k][0] === "Status bar" || P.els[k][3] === "note") continue;
                        rr = P.els[k][2];
                        if (hit(r, [rr[0] * sx, rr[1] * sy, rr[2] * sx, rr[3] * sy])) {
                            var id = P.name + DOT + P.els[k][0];
                            if (!hits[id]) { hits[id] = [t, t]; order.push(id); } else { hits[id][1] = t; }
                        }
                    }
                }
            }
            if (order.length === 0) {
                lines.push("OK   " + L.name + note);
            } else {
                lines.push("!!   " + L.name + note);
                for (j = 0; j < order.length; j++) {
                    var what = (order[j] === "safe") ? "outside the safe area" : "under " + order[j];
                    lines.push("       " + what + "  " + fmtT(hits[order[j]][0]) + " - " + fmtT(Math.min(tOut, hits[order[j]][1] + step)));
                }
            }
        }
        return lines;
    }

    // ============================================================ progress window
    function Progress(title) {
        var w = new Window("palette", TOOL + ": " + title);
        w.alignChildren = ["fill", "top"];
        var st = w.add("statictext", undefined, "Starting...");
        st.preferredSize.width = 340;
        w.add("statictext", undefined, "Hold Esc to stop after the current step.");
        var last = 0;
        w.show();
        return {
            set: function (txt) {
                var now = new Date().getTime();
                if (now - last < 120) return;
                last = now;
                st.text = txt;
                try { w.update(); } catch (e) {}
            },
            close: function () { try { w.close(); } catch (e) {} }
        };
    }

    function showReport(title, head, lines) {
        var rep = new Window("dialog", TOOL + ": " + title);
        rep.alignChildren = ["fill", "top"];
        rep.add("statictext", undefined, head);
        var et = rep.add("edittext", undefined, lines.join("\n"), { multiline: true, readonly: true, scrolling: true });
        et.preferredSize = [560, 320];
        rep.add("button", undefined, "OK", { name: "ok" });
        rep.show();
    }

    // ============================================================ UI
    var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", TOOL + " v" + VERSION, undefined, { resizeable: true });
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 6;
    win.margins = 8;

    var tp = win.add("tabbedpanel");
    tp.alignChildren = ["fill", "top"];
    var tF = tp.add("tab", undefined, "Formats");
    var tZ = tp.add("tab", undefined, "Safe Zones");
    tF.alignChildren = tZ.alignChildren = ["fill", "top"];
    tF.spacing = tZ.spacing = 6;
    tF.margins = tZ.margins = 8;

    // ---- Formats tab
    var gSc = tF.add("group");
    gSc.add("statictext", undefined, "Scale");
    var ddScale = gSc.add("dropdownlist", undefined, ["Fit: whole frame visible", "Fill: frame covered, edges cropped", "Fit inside the safe area", "Same size (100 %), centred"]);
    ddScale.selection = 0;
    ddScale.alignment = ["fill", "center"];
    ddScale.helpTip = "For every layer the name rules don't cover.\nFit = old 'Fit Width' for landscape masters.\nFill = no empty bars, edges cropped.";
    var SCALE_KEYS = ["fit", "fill", "safe", "same"];

    var gSa = tF.add("group");
    gSa.add("statictext", undefined, "9:16 safe area");
    var ddSafe = gSa.add("dropdownlist", undefined, ["House rule (y 270-1248, ads-safe)", "Organic posts (TikTok + Reels + Stories + Shorts)"]);
    ddSafe.selection = 0;
    ddSafe.alignment = ["fill", "center"];
    ddSafe.helpTip = "House rule: x 120-960, y 270-1248, x <= 838 below y 840.\nOrganic: the box TikTok, Reels, Stories and Shorts all leave clear (x 60-940, y 260-1530).\nOther formats: 6 % of the short side on every edge.";

    var pO = tF.add("panel", undefined, "Options");
    pO.alignChildren = "left";
    pO.margins = [10, 14, 10, 8];
    var chkRules = pO.add("checkbox", undefined, "Name rules: bg / logo / disclaimer");
    chkRules.value = true;
    chkRules.helpTip = "bg, background, backdrop -> fills the frame\nlogo -> top-left corner of the safe area\ndisclaimer, legal -> bottom, inside the safe area\n(Greek names work too.)";
    var chkDeep = pO.add("checkbox", undefined, "Independent copies of the precomps");
    chkDeep.value = true;
    var chkGuide = pO.add("checkbox", undefined, "Safe area guide (red, not rendered)");
    chkGuide.value = true;
    var chkOverlay = pO.add("checkbox", undefined, "9:16: add the platform UI overlay");
    chkOverlay.value = true;
    chkOverlay.helpTip = "Uses the platforms and display settings of the Safe Zones tab.";
    var chkCheck = pO.add("checkbox", undefined, "Check text, logo, disclaimer after converting");
    chkCheck.value = true;
    var chkRQ = pO.add("checkbox", undefined, "Add to the Render Queue");
    chkRQ.value = false;

    var pB = tF.add("panel", undefined, "Formats to make from the main comp");
    pB.alignChildren = ["fill", "top"];
    pB.margins = [10, 14, 10, 8];
    pB.spacing = 2;
    var fmtChecks = [];
    for (var fi = 0; fi < FORMATS.length; fi++) {
        var cb = pB.add("checkbox", undefined, FORMATS[fi].label + "  " + FORMATS[fi].w + "x" + FORMATS[fi].h + "  " + FORMATS[fi].use);
        cb.value = FORMATS[fi].on;
        fmtChecks.push(cb);
    }
    var gCu = pB.add("group");
    gCu.spacing = 4;
    var chkCustom = gCu.add("checkbox", undefined, "Custom");
    var etW = gCu.add("edittext", undefined, "1080"); etW.characters = 5;
    gCu.add("statictext", undefined, "x");
    var etH = gCu.add("edittext", undefined, "1920"); etH.characters = 5;
    gCu.add("statictext", undefined, "px");
    chkCustom.helpTip = "Any size from 16 to 8192 px. A 9:16 size (e.g. 720x1280) gets the 9:16 safe area and overlay.";
    etW.onChanging = etH.onChanging = function () { chkCustom.value = true; };
    var gBt = pB.add("group");
    gBt.alignChildren = ["fill", "center"];
    var btnMake = gBt.add("button", undefined, "Make ticked formats");
    btnMake.preferredSize.height = 30;
    btnMake.alignment = ["fill", "center"];
    var btnTickAll = gBt.add("button", undefined, "All");
    var btnTickNone = gBt.add("button", undefined, "None");
    btnTickAll.preferredSize.width = btnTickNone.preferredSize.width = 48;

    // ---- Safe Zones tab
    var pP = tZ.add("panel", undefined, "Platforms");
    pP.alignChildren = "left";
    pP.margins = [10, 14, 10, 8];
    var chkT = pP.add("checkbox", undefined, "TikTok");
    var chkR = pP.add("checkbox", undefined, "Instagram Reels");
    var chkSt = pP.add("checkbox", undefined, "Instagram Stories");
    chkSt.helpTip = "Organic Stories: top 250 px and bottom 340 px kept clear (at 1080x1920).";
    var chkS = pP.add("checkbox", undefined, "YouTube Shorts");
    var chkM = pP.add("checkbox", undefined, "Meta ads (Stories / Reels ads)");
    chkM.helpTip = "Meta's guardrail for ads: top 14 %, bottom 35 %, sides 6 %.\nWith a disclaimer: bottom 40 %.";
    var chkC = pP.add("checkbox", undefined, "Common safe box (all ticked)");
    chkT.value = chkR.value = chkSt.value = chkS.value = chkC.value = true;
    chkM.value = false;

    var pD = tZ.add("panel", undefined, "Display");
    pD.alignChildren = "left";
    pD.margins = [10, 14, 10, 8];
    var chkLab = pD.add("checkbox", undefined, "Labels (Like, Caption...)");
    var chkSafe = pD.add("checkbox", undefined, "Each platform's safe box");
    var chkFill = pD.add("checkbox", undefined, "Tint inside the elements");
    var chkRender = pD.add("checkbox", undefined, "Show in render (review copies)");
    chkRender.helpTip = "Off: guide layer, never rendered.\nOn: rendered, for review copies to a client.";
    chkLab.value = true; chkSafe.value = true; chkFill.value = true; chkRender.value = false;
    var gOp = pD.add("group");
    gOp.add("statictext", undefined, "Opacity %");
    var etOp = gOp.add("edittext", undefined, "80");
    etOp.characters = 4;

    var btnAdd = tZ.add("button", undefined, "Add / update overlay");
    btnAdd.preferredSize.height = 30;
    var gV = tZ.add("group");
    gV.add("statictext", undefined, "View");
    var ddV = gV.add("dropdownlist", undefined, ["All", "TikTok", "Instagram Reels", "Instagram Stories", "YouTube Shorts", "Meta ads", "None"]);
    ddV.selection = 0;
    ddV.alignment = ["fill", "center"];
    var VIEW_KEYS = ["all", "tiktok", "reels", "stories", "shorts", "metaads", "none"];
    var btnCheck = tZ.add("button", undefined, "Check selected layers");
    var btnRemove = tZ.add("button", undefined, "Remove overlay");

    var ver = win.add("statictext", undefined, "v" + VERSION);
    ver.alignment = ["right", "bottom"];

    function ovOpts() {
        var keys = [];
        if (chkT.value) keys.push("tiktok");
        if (chkR.value) keys.push("reels");
        if (chkSt.value) keys.push("stories");
        if (chkS.value) keys.push("shorts");
        if (chkM.value) keys.push("metaads");
        var op = parseFloat(etOp.text);
        if (isNaN(op)) op = 80;
        op = Math.max(5, Math.min(100, op));
        etOp.text = String(op);
        return { keys: keys, common: chkC.value, labels: chkLab.value, safe: chkSafe.value,
                 fill: chkFill.value ? 12 : 0, render: chkRender.value, opacity: op,
                 view: VIEW_KEYS[ddV.selection ? ddV.selection.index : 0] };
    }
    function fmtOpts() {
        return { scale: SCALE_KEYS[ddScale.selection.index], safeMode: ddSafe.selection.index === 1 ? "organic" : "house",
                 rules: chkRules.value, deep: chkDeep.value, guide: chkGuide.value, overlay: chkOverlay.value,
                 check: chkCheck.value, rq: chkRQ.value, ov: ovOpts() };
    }

    function needComp() {
        var c = activeComp();
        if (!c) alert(TOOL + ": open a comp first (click in its timeline or viewer).");
        return c;
    }

    function customFormat() {
        var w = Math.round(parseFloat(etW.text)), h = Math.round(parseFloat(etH.text));
        if (isNaN(w) || isNaN(h) || w < 16 || h < 16 || w > 8192 || h > 8192) return null;
        etW.text = String(w); etH.text = String(h);
        return { key: w + "x" + h, w: w, h: h, label: w + "x" + h, use: "custom" };
    }
    function tickedFormats() {
        var out = [], i;
        for (i = 0; i < FORMATS.length; i++) if (fmtChecks[i].value) out.push(FORMATS[i]);
        if (chkCustom.value) {
            var c = customFormat();
            if (!c) { alert(TOOL + ": custom size must be two whole numbers from 16 to 8192 px."); return null; }
            out.push(c);
        }
        return out;
    }

    function runFormats(list) {
        var master = activeComp();
        if (!master) { alert(TOOL + ": select the main comp in the Project panel, or open it in the viewer."); return; }
        var o = fmtOpts();
        var report = [], idx = nameIndex(), made = 0, stopped = false;
        var pr = Progress("formats");
        app.beginUndoGroup(TOOL + ": formats");
        try {
            for (var i = 0; i < list.length; i++) {
                if (escPressed()) { stopped = true; break; }
                pr.set(list[i].label + ": copying " + master.name);
                convertToFormat(master, list[i], o, idx, report, function (s) { pr.set(s); });
                made++;
            }
        } catch (err) {
            report.push("ERROR: " + err.toString() + (err.line ? " (line " + err.line + ")" : ""));
        } finally {
            app.endUndoGroup();
            pr.close();
        }
        if (stopped) report.push("Stopped with Esc after " + made + " format(s).");
        showReport("done", "In the folder " + OUT_FOLDER + ". The null " + NULL_NAME + " moves and scales everything else. " +
                   "OK = inside, !! = check it (comp seconds). One undo: Edit > Undo.", report);
    }

    btnMake.onClick = function () {
        var list = tickedFormats();
        if (!list) return;
        if (list.length === 0) { alert(TOOL + ": tick at least one format."); return; }
        runFormats(list);
    };
    btnTickAll.onClick = function () { for (var i = 0; i < fmtChecks.length; i++) fmtChecks[i].value = true; };
    btnTickNone.onClick = function () { for (var i = 0; i < fmtChecks.length; i++) fmtChecks[i].value = false; chkCustom.value = false; };

    btnAdd.onClick = function () {
        var comp = needComp(); if (!comp) return;
        var o = ovOpts();
        if (o.keys.length === 0) { alert(TOOL + ": tick at least one platform."); return; }
        var ratio = comp.width * comp.pixelAspect / comp.height;
        if (Math.abs(ratio - 0.5625) > 0.01) {
            if (!confirm(TOOL + ": this comp is " + comp.width + "x" + comp.height + ", not 9:16.\n" +
                         "The apps draw their interface on a vertical 9:16 video. The overlay will be stretched to this comp.\nContinue?")) return;
        }
        app.beginUndoGroup(TOOL + ": add overlay");
        try {
            addOverlays(comp, o);
            comp.openInViewer();
        } catch (e) {
            alert(TOOL + " error: " + e.toString() + (e.line ? " (line " + e.line + ")" : ""));
        }
        app.endUndoGroup();
    };

    ddV.onChange = function () {
        var comp = activeComp(); if (!comp || !ddV.selection) return;
        app.beginUndoGroup(TOOL + ": view");
        applyView(comp, VIEW_KEYS[ddV.selection.index]);
        app.endUndoGroup();
    };

    btnRemove.onClick = function () {
        var comp = needComp(); if (!comp) return;
        app.beginUndoGroup(TOOL + ": remove overlay");
        var n = removeOverlays(comp);
        app.endUndoGroup();
        if (n === 0) alert(TOOL + ": no overlay found in this comp.");
    };

    btnCheck.onClick = function () {
        var comp = needComp(); if (!comp) return;
        var o = ovOpts();
        if (comp.selectedLayers.length === 0) { alert(TOOL + ": select the layers to check (titles, logo, subtitles...)."); return; }
        if (o.keys.length === 0) { alert(TOOL + ": tick at least one platform."); return; }
        var pr = Progress("check"), lines;
        try {
            lines = checkLayers(comp, comp.selectedLayers, platformsFor(o.keys), null, function (i, n, name) { pr.set(i + " / " + n + "  " + name); });
        } catch (e) {
            pr.close();
            alert(TOOL + " error: " + e.toString() + (e.line ? " (line " + e.line + ")" : ""));
            return;
        }
        pr.close();
        showReport("check", "OK = clear for the whole layer time.  !! = runs under the interface (comp seconds).", lines);
    };

    win.onResizing = win.onResize = function () { this.layout.resize(); };
    if (win instanceof Window) { win.center(); win.show(); } else { win.layout.layout(true); }
})(this);
