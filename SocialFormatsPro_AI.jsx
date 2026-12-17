/*
 * Social Formats Pro AI v3.1 (Illustrator, ExtendScript)
 * Panos Lambrakis - panlamb.github.io/portfolio
 *
 * Two tabs in one dialog:
 *  Formats    - copies the artwork of the active artboard onto new artboards in
 *               9:16, 4:5, 1:1, 3:4, 16:9, 2:3, 1.91:1, 4:3 or a custom size.
 *               Objects or layers named bg / logo / disclaimer get their own rule
 *               (fill the artboard, safe-area corner, safe-area bottom); the rest is
 *               scaled together around the centre. Optional: UI overlay on the 9:16,
 *               safe-area boxes, a check of texts, logo and disclaimer.
 *  Safe Zones - the TikTok / Instagram Reels / Instagram Stories / YouTube Shorts (and Meta ads)
 *               interface on every 9:16 artboard, on a locked, non-printing layer
 *               "UI Overlay"; view switch; check of the selection.
 *               (Was the separate SafeZoneOverlay_AI script, v1.1.)
 * Same PLATFORMS table and safe areas as the After Effects panel SocialFormatsPro.jsx.
 *
 * INSTALL
 *   Copy into  .../Adobe Illustrator <version>/Presets/<language>/Scripts/
 *   restart Illustrator, then File > Scripts > SocialFormatsPro_AI
 *   or run it once with File > Scripts > Other Script...
 *
 * v3.1 (17 Dec 2026): Instagram Stories added as its own platform (Safe Zones, Organic safe area, check).
 * v3.0 (17 Dec 2026): first version, built from SafeZoneOverlay_AI 1.1 + the formats of the AE panel.
 *
 * Free to use in personal and commercial projects. Do not resell or re-upload the script.
 */

(function socialFormatsProAI() {
    var TOOL = "Social Formats Pro AI";
    var VERSION = "3.1";
    var LAYER = "UI Overlay";
    var SAFE_LAYER = "Safe areas";
    var REF_W = 1080, REF_H = 1920;
    var EDGE = 60;
    var GAP = 100;      // space between new artboards (pt)

    // [name, shape r|e, [x1, y1, x2, y2] on 1080x1920 (y down), zone top|right|left|bottom|bar|note]
    // Keep in step with SocialFormatsPro.jsx (After Effects; colours 0-1 there).
    var PLATFORMS = [
        { key: "tiktok", name: "TikTok", color: [64, 217, 242], els: [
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
        { key: "reels", name: "Instagram Reels", color: [242, 89, 191], els: [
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
        { key: "stories", name: "Instagram Stories", color: [166, 115, 255], els: [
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
        { key: "shorts", name: "YouTube Shorts", color: [255, 204, 51], els: [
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
        { key: "metaads", name: "Meta ads", color: [255, 140, 38], els: [
            // Meta Stories / Reels ads guardrail: top 14 %, bottom 35 %, sides 6 % (houseofmarketers.com, Nov 2026, from Meta help)
            ["Ads: top 14%",        "r", [0, 0, 1080, 269],       "bar"],
            ["Ads: left 6%",        "r", [0, 269, 65, 1248],      "left"],
            ["Ads: right 6%",       "r", [1015, 269, 1080, 1248], "right"],
            ["Ads with disclaimer: bottom 40%", "r", [0, 1152, 1080, 1248], "note"],
            ["Ads: bottom 35%",     "r", [0, 1248, 1080, 1920],   "bar"]
        ]}
    ];
    var SAFE_COLOR = [77, 242, 115];
    var OUT_COLOR = [255, 51, 77];

    // House rule for 9:16 text: y 270-1248, x 120-960, x <= 838 below y 840 (right-hand buttons).
    var HOUSE_916 = { box: [120, 270, 960, 1248], br: 838, split: 840 };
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
    var MARGIN = 0.06;   // safe margin of every non-9:16 format: 6 % of the short side

    var RE_BG = /(^|[\s_\-\/\.])(bg|background|backdrop|\u03C6[\u03BF\u03CC]\u03BD\u03C4[\u03BFo])([\s_\-\/\.\d]|$)/;
    var RE_LOGO = /(logo|\u03BB\u03BF\u03B3[\u03BF\u03CC]\u03C4\u03C5\u03C0)/;
    var RE_DISC = /(disclaimer|legal|\u03BD\u03BF\u03BC\u03B9\u03BA|\u03C5\u03C0\u03B5[\u03C5\u03CD]\u03B8\u03C5\u03BD)/;

    if (app.documents.length === 0) { alert(TOOL + ": open a document first."); return; }
    var doc = app.activeDocument;

    // ------------------------------------------------------------ helpers
    function inArr(a, v) { for (var i = 0; i < a.length; i++) if (a[i] === v) return true; return false; }
    function rgb(c) { var k = new RGBColor(); k.red = c[0]; k.green = c[1]; k.blue = c[2]; return k; }
    function findLayer(container, name) {
        for (var i = 0; i < container.layers.length; i++) if (container.layers[i].name === name) return container.layers[i];
        return null;
    }
    function platformsFor(keys) {
        var out = [], i;
        for (i = 0; i < PLATFORMS.length; i++) if (inArr(keys, PLATFORMS[i].key)) out.push(PLATFORMS[i]);
        return out;
    }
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
    function isVerticalWH(w, h) { return h > 0 && Math.abs(w / h - 0.5625) <= 0.01; }
    function isVertical(ab) {
        var r = ab.artboardRect;
        return isVerticalWH(r[2] - r[0], r[1] - r[3]);
    }
    // artboard mapper: reference (x, y down) -> document (X, Y up)
    function mapper(ab) {
        var r = ab.artboardRect;
        var sx = (r[2] - r[0]) / REF_W, sy = (r[1] - r[3]) / REF_H;
        return { L: r[0], T: r[1], sx: sx, sy: sy, s: Math.min(sx, sy),
                 X: function (x) { return r[0] + x * sx; }, Y: function (y) { return r[1] - y * sy; } };
    }
    function targetArtboards(mode) {
        var out = [], i, ab;
        if (mode === "active") { out.push(doc.artboards[doc.artboards.getActiveArtboardIndex()]); return out; }
        for (i = 0; i < doc.artboards.length; i++) {
            ab = doc.artboards[i];
            if (mode === "all" || isVertical(ab)) out.push(ab);
        }
        return out;
    }
    // safe area of a w x h artboard, in its own units from the top-left (y down)
    function formatSafe(w, h, mode) {
        if (isVerticalWH(w, h)) {
            var sx = w / REF_W, sy = h / REF_H, b;
            if (mode === "organic") {
                b = commonBox(platformsFor(["tiktok", "reels", "shorts", "stories"]));
                return { box: [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy], br: null, split: null };
            }
            b = HOUSE_916.box;
            return { box: [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy], br: HOUSE_916.br * sx, split: HOUSE_916.split * sy };
        }
        var m = Math.round(MARGIN * Math.min(w, h));
        return { box: [m, m, w - m, h - m], br: null, split: null };
    }
    function ruleOfName(n) {
        n = String(n || "").toLowerCase();
        if (RE_BG.test(n)) return "bg";
        if (RE_LOGO.test(n)) return "logo";
        if (RE_DISC.test(n)) return "disc";
        return null;
    }
    // an object's own name first, then its layer's (a layer "Logo" makes its objects logos)
    function ruleOf(it) {
        var r = ruleOfName(it.name);
        if (r) return r;
        try { return ruleOfName(it.layer.name); } catch (e) { return null; }
    }
    function abNames() {
        var m = {}, i;
        for (i = 0; i < doc.artboards.length; i++) m["n:" + doc.artboards[i].name] = true;
        return m;
    }
    function uniqueName(base, idx) {
        var n = base, k = 2;
        while (idx["n:" + n]) { n = base + " " + k; k++; }
        idx["n:" + n] = true;
        return n;
    }
    function hit(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
    function itemName(it) {
        var n = it.name;
        if (!n && it.typename === "TextFrame") { n = String(it.contents).replace(/[\r\n]+/g, " "); if (n.length > 30) n = n.substring(0, 30) + "..."; n = "\"" + n + "\""; }
        if (!n) n = "<" + it.typename + ">";
        return n;
    }

    // ------------------------------------------------------------ formats
    function baseScale(mode, sw, sh, w, h, safe) {
        if (mode === "fill") return Math.max(w / sw, h / sh);
        if (mode === "safe") {
            var b = safe.box, ww = (safe.br ? safe.br : b[2]) - b[0], hh = b[3] - b[1];
            return Math.min(ww / sw, hh / sh);
        }
        if (mode === "same") return 1;
        return Math.min(w / sw, h / sh);
    }

    // every visible top-level object of every visible layer (sublayers too) that touches the artboard
    function collect(rect) {
        var out = [], seen = {};
        function walk(lay) {
            if (!lay.visible || lay.name === LAYER || lay.name === SAFE_LAYER) return;
            var i, it, gb;
            for (i = 0; i < lay.pageItems.length; i++) {
                it = lay.pageItems[i];
                if (it.parent.typename !== "Layer") continue;   // only objects that sit directly in a layer (not inside groups)
                if (it.hidden) continue;
                var u = null;
                try { u = it.uuid; } catch (eU) {}
                if (u) { if (seen["u" + u]) continue; seen["u" + u] = true; }
                gb = it.geometricBounds;
                if (gb[0] < rect[2] && gb[2] > rect[0] && gb[1] > rect[3] && gb[3] < rect[1]) out.push(it);
            }
            for (i = 0; i < lay.layers.length; i++) walk(lay.layers[i]);
        }
        for (var i = 0; i < doc.layers.length; i++) walk(doc.layers[i]);
        return out;
    }

    // new artboard to the right of everything; a new row below if the canvas runs out
    function placeArtboard(w, h, srcRect) {
        var i, r, right = -Infinity, bottom = Infinity, left = Infinity;
        for (i = 0; i < doc.artboards.length; i++) {
            r = doc.artboards[i].artboardRect;
            right = Math.max(right, r[2]); bottom = Math.min(bottom, r[3]); left = Math.min(left, r[0]);
        }
        var L = right + GAP, T = srcRect[1];
        try { return doc.artboards.add([L, T, L + w, T - h]); }
        catch (e) { return doc.artboards.add([left, bottom - GAP, left + w, bottom - GAP - h]); }
    }

    function unlockChain(lay, undo) {
        while (lay && lay.typename === "Layer") {
            if (lay.locked) { lay.locked = false; undo.push(lay); }
            lay = lay.parent;
        }
    }

    function safeLayer() {
        var L = findLayer(doc, SAFE_LAYER);
        if (!L) { L = doc.layers.add(); L.name = SAFE_LAYER; }
        L.locked = false; L.visible = true;
        return L;
    }

    function drawSafe(ab, safe) {
        var lay = safeLayer(), r = ab.artboardRect, b = safe.box, p;
        function rect(x1, y1, x2, y2) {
            p = lay.pathItems.rectangle(r[1] - y1, r[0] + x1, x2 - x1, y2 - y1);
            p.filled = false; p.stroked = true; p.strokeColor = rgb(SAFE_COLOR); p.strokeWidth = 2; p.strokeDashes = [12, 8];
            return p;
        }
        if (safe.br) {
            // L-shaped house area: full width above the split, narrower below
            var pts = [[b[0], b[1]], [b[2], b[1]], [b[2], safe.split], [safe.br, safe.split], [safe.br, b[3]], [b[0], b[3]]], doc_pts = [], i;
            for (i = 0; i < pts.length; i++) doc_pts.push([r[0] + pts[i][0], r[1] - pts[i][1]]);
            p = lay.pathItems.add(); p.setEntirePath(doc_pts); p.closed = true;
            p.filled = false; p.stroked = true; p.strokeColor = rgb(SAFE_COLOR); p.strokeWidth = 2; p.strokeDashes = [12, 8];
        } else rect(b[0], b[1], b[2], b[3]);
        p.name = "Safe area " + ab.name;
        lay.printable = false;
        lay.locked = true;
    }

    function makeFormats(o) {
        var srcIdx = doc.artboards.getActiveArtboardIndex(), src = doc.artboards[srcIdx];
        var sr = src.artboardRect, sw = sr[2] - sr[0], sh = sr[1] - sr[3];
        var scx = (sr[0] + sr[2]) / 2, scy = (sr[1] + sr[3]) / 2;
        var items = collect(sr), names = abNames(), report = [], checkItems = [], made = [], i, j;
        if (items.length === 0) { alert(TOOL + ": nothing on the active artboard \"" + src.name + "\" (hidden layers are skipped)."); return null; }
        var count = { bg: 0, logo: 0, disc: 0 };
        for (j = 0; j < items.length; j++) { var rr = ruleOf(items[j]); if (rr) count[rr]++; }

        for (var f = 0; f < o.formats.length; f++) {
            var F = o.formats[f];
            var safe = formatSafe(F.w, F.h, o.safeMode), s = safe.box;
            var ab = placeArtboard(F.w, F.h, sr);
            ab.name = uniqueName(src.name + "_" + F.key, names);
            var ar = ab.artboardRect, ncx = (ar[0] + ar[2]) / 2, ncy = (ar[1] + ar[3]) / 2;
            var k0 = baseScale(o.scale, sw, sh, F.w, F.h, safe), notes = [];
            made.push(ab);
            for (i = 0; i < items.length; i++) {
                var it = items[i], relock = [], rule = o.rules ? ruleOf(it) : null;
                unlockChain(it.layer, relock);
                var origLocked = it.locked;
                if (origLocked) it.locked = false;
                var c = it.duplicate();
                if (origLocked) it.locked = true;
                var wasLocked = c.locked;
                if (wasLocked) c.locked = false;
                var gb = c.geometricBounds, w = gb[2] - gb[0], h = gb[1] - gb[3], k, tx, ty, anchor;
                if (w <= 0 || h <= 0) { w = Math.max(w, 0.01); h = Math.max(h, 0.01); }
                if (rule === "bg") {
                    k = Math.max(F.w / w, F.h / h); anchor = "c"; tx = ncx; ty = ncy;
                } else if (rule === "logo") {
                    k = Math.min(k0, ((s[2] - s[0]) * 0.4) / w); anchor = "tl"; tx = ar[0] + s[0]; ty = ar[1] - s[1];
                } else if (rule === "disc") {
                    var right = safe.br ? safe.br : s[2];
                    k = Math.min(k0, (right - s[0]) / w); anchor = "bc"; tx = ar[0] + (s[0] + right) / 2; ty = ar[1] - s[3];
                } else {
                    k = k0; anchor = "c";
                    tx = ncx + ((gb[0] + gb[2]) / 2 - scx) * k; ty = ncy + ((gb[1] + gb[3]) / 2 - scy) * k;
                }
                if (Math.abs(k - 1) > 1e-6) c.resize(k * 100, k * 100, true, true, true, true, k * 100, Transformation.CENTER);
                var nb = c.geometricBounds, cx, cy;
                if (anchor === "tl") { cx = nb[0]; cy = nb[1]; }
                else if (anchor === "bc") { cx = (nb[0] + nb[2]) / 2; cy = nb[3]; }
                else { cx = (nb[0] + nb[2]) / 2; cy = (nb[1] + nb[3]) / 2; }
                c.translate(tx - cx, ty - cy);
                if (c.typename === "TextFrame" || rule === "logo" || rule === "disc") checkItems.push([c, ab, safe]);
                if (wasLocked) c.locked = true;
                for (j = 0; j < relock.length; j++) relock[j].locked = true;
            }
            if (o.safeBox) drawSafe(ab, safe);
            report.push("== " + ab.name + "  (" + F.w + "x" + F.h + " pt, scale " + Math.round(k0 * 1000) / 10 + " %)");
            for (j = 0; j < notes.length; j++) report.push("   note: " + notes[j]);
        }
        report.unshift("From artboard \"" + src.name + "\": " + items.length + " objects copied per format; rules: " +
                       count.bg + " bg, " + count.logo + " logo, " + count.disc + " disclaimer" + (o.rules ? "" : " (rules off)") + ".");
        return { report: report, made: made, checkItems: checkItems };
    }

    // check objects against their artboard's safe area (+ platform UI on 9:16 artboards)
    function checkItemsAgainst(list, plats) {
        var lines = [], bad = [], i, j, k, c, ab, safe, gb, r, ref, hitsHere, P, rr;
        for (i = 0; i < list.length; i++) {
            c = list[i][0]; ab = list[i][1]; safe = list[i][2];
            r = ab.artboardRect; gb = c.visibleBounds;
            var b = [gb[0] - r[0], r[1] - gb[1], gb[2] - r[0], r[1] - gb[3]];   // artboard units, y down
            hitsHere = [];
            if (safe) {
                var sb = safe.box, e = 0.5;
                if (b[0] < sb[0] - e || b[1] < sb[1] - e || b[2] > sb[2] + e || b[3] > sb[3] + e ||
                    (safe.br && b[3] > safe.split + e && b[2] > safe.br + e)) hitsHere.push("outside the safe area");
            }
            if (isVertical(ab)) {
                var m = mapper(ab);
                ref = [b[0] / m.sx, b[1] / m.sy, b[2] / m.sx, b[3] / m.sy];
                for (j = 0; j < plats.length; j++) {
                    P = plats[j];
                    for (k = 0; k < P.els.length; k++) {
                        if (P.els[k][0] === "Status bar" || P.els[k][3] === "note") continue;
                        rr = P.els[k][2];
                        if (hit(ref, rr)) hitsHere.push("under " + P.name + " / " + P.els[k][0]);
                    }
                }
            }
            if (hitsHere.length === 0) lines.push("OK   " + itemName(c) + "  [" + ab.name + "]");
            else {
                bad.push(c);
                lines.push("!!   " + itemName(c) + "  [" + ab.name + "]");
                for (j = 0; j < hitsHere.length; j++) lines.push("       " + hitsHere[j]);
            }
        }
        return { lines: lines, bad: bad };
    }

    function showReport(title, head, lines, bad) {
        var rep = new Window("dialog", TOOL + ": " + title);
        rep.alignChildren = ["fill", "top"];
        rep.add("statictext", undefined, head);
        var et = rep.add("edittext", undefined, lines.join("\n"), { multiline: true, readonly: true, scrolling: true });
        et.preferredSize = [560, 300];
        var g2 = rep.add("group");
        var bSel = g2.add("button", undefined, "Select only the !! (" + bad.length + ")");
        bSel.enabled = bad.length > 0;
        g2.add("button", undefined, "OK", { name: "ok" });
        bSel.onClick = function () { doc.selection = null; doc.selection = bad; rep.close(); };
        rep.show();
    }

    function drawEl(lay, kind, r, m, col, fillOp, strokeW, dashed) {
        var top = m.Y(r[1]), left = m.X(r[0]), w = (r[2] - r[0]) * m.sx, h = (r[3] - r[1]) * m.sy, p;
        if (kind === "e") p = lay.pathItems.ellipse(top, left, w, h);
        else p = lay.pathItems.roundedRectangle(top, left, w, h, Math.min(12 * m.s, h / 2), Math.min(12 * m.s, h / 2));
        p.stroked = strokeW > 0;
        if (strokeW > 0) { p.strokeColor = rgb(col); p.strokeWidth = strokeW; }
        if (dashed) p.strokeDashes = [18 * m.s, 12 * m.s];
        p.filled = false;
        if (fillOp > 0 && strokeW > 0) {
            // fill tint as its own shape so the outline stays at full strength
            var f = (kind === "e") ? lay.pathItems.ellipse(top, left, w, h)
                                   : lay.pathItems.roundedRectangle(top, left, w, h, Math.min(12 * m.s, h / 2), Math.min(12 * m.s, h / 2));
            f.stroked = false; f.filled = true; f.fillColor = rgb(col); f.opacity = fillOp;
            f.move(p, ElementPlacement.PLACEAFTER);
        } else if (fillOp > 0) {
            p.filled = true; p.fillColor = rgb(col); p.opacity = fillOp;
        }
        return p;
    }
    function label(lay, text, x, y, size, col, just) {
        var t = lay.textFrames.add();
        t.contents = text;
        var a = t.textRange.characterAttributes;
        a.size = size;
        a.fillColor = rgb(col);
        try { a.textFont = app.textFonts.getByName("Arial-BoldMT"); } catch (e) {}
        t.textRange.paragraphAttributes.justification = just;
        t.position = [x, y];  // provisional, then align by the requested edge
        var gb = t.geometricBounds, w = gb[2] - gb[0], h = gb[1] - gb[3];
        var nx = x;
        if (just === Justification.CENTER) nx = x - w / 2;
        else if (just === Justification.RIGHT) nx = x - w;
        t.position = [nx, y + h / 2];
        return t;
    }

    function drawPlatform(parent, P, abs, opt) {
        var lay = parent.layers.add();
        lay.name = P.name;
        var i, j, e, r, m, box;
        for (j = 0; j < abs.length; j++) {
            m = mapper(abs[j]);
            for (i = 0; i < P.els.length; i++) {
                e = P.els[i];
                drawEl(lay, e[1], e[2], m, P.color, opt.fill, 3 * m.s, false);
            }
            if (opt.labels) {
                for (i = 0; i < P.els.length; i++) {
                    e = P.els[i]; r = e[2];
                    if (e[0] === "Status bar" || (r[3] - r[1]) < 30 || (r[2] - r[0]) < 100) continue;
                    if (e[3] === "right") label(lay, e[0], m.X(r[0] - 12), m.Y((r[1] + r[3]) / 2), 22 * m.s, P.color, Justification.RIGHT);
                    else if (e[1] === "e" && e[3] === "bottom") continue;
                    else if (e[1] === "e") label(lay, e[0], m.X((r[0] + r[2]) / 2), m.Y(r[3] + 20), 20 * m.s, P.color, Justification.CENTER);
                    else label(lay, e[0], m.X(r[0] + 14), m.Y((r[1] + r[3]) / 2), 22 * m.s, P.color, Justification.LEFT);
                }
                label(lay, P.name, m.X(REF_W / 2), m.Y(245), 34 * m.s, P.color, Justification.CENTER);
            }
            if (opt.safe) {
                box = safeBox(P);
                drawEl(lay, "r", box, m, SAFE_COLOR, 0, 3 * m.s, true);
            }
        }
        lay.locked = true;
        return lay;
    }

    function drawCommon(parent, list, abs, opt) {
        var lay = parent.layers.add();
        lay.name = "Safe box (all)";
        var b = commonBox(list), j, i, m;
        var bands = [[0, 0, REF_W, b[1]], [0, b[3], REF_W, REF_H], [0, b[1], b[0], b[3]], [b[2], b[1], REF_W, b[3]]];
        var names = [];
        for (i = 0; i < list.length; i++) names.push(list[i].name);
        for (j = 0; j < abs.length; j++) {
            m = mapper(abs[j]);
            for (i = 0; i < bands.length; i++) drawEl(lay, "r", bands[i], m, OUT_COLOR, 22, 0, false);
            drawEl(lay, "r", b, m, SAFE_COLOR, 0, 3 * m.s, true);
            if (opt.labels) {
                label(lay, "Safe for: " + names.join(" + "), m.X(b[0] + 8), m.Y(b[1] + 24), 26 * m.s, SAFE_COLOR, Justification.LEFT);
                label(lay, Math.round((b[2] - b[0]) * m.sx) + " x " + Math.round((b[3] - b[1]) * m.sy) + " pt",
                      m.X(b[0] + 8), m.Y(b[3] - 24), 22 * m.s, SAFE_COLOR, Justification.LEFT);
            }
        }
        lay.locked = true;
        return lay;
    }

    function removeOverlay() {
        var L = findLayer(doc, LAYER);
        if (!L) return false;
        L.locked = false;
        L.visible = true;
        for (var i = 0; i < L.layers.length; i++) { L.layers[i].locked = false; L.layers[i].visible = true; }
        L.remove();
        return true;
    }

    function addOverlay(opt) {
        var abs = targetArtboards(opt.boards), list = [], i;
        if (abs.length === 0) {
            alert(TOOL + ": no vertical (9:16) artboard found.\nChoose \"All artboards\" or \"Active artboard only\".");
            return 0;
        }
        for (i = 0; i < PLATFORMS.length; i++) if (inArr(opt.keys, PLATFORMS[i].key)) list.push(PLATFORMS[i]);
        removeOverlay();
        var root = doc.layers.add();
        root.name = LAYER;
        root.zOrder(ZOrderMethod.BRINGTOFRONT);
        if (opt.common) drawCommon(root, list, abs, opt);
        for (i = list.length - 1; i >= 0; i--) drawPlatform(root, list[i], abs, opt);
        root.opacity = opt.opacity;
        root.printable = false;
        root.locked = true;
        applyView(opt.view);
        return abs.length;
    }

    function applyView(view) {
        var L = findLayer(doc, LAYER), i, S, on;
        if (!L) return false;
        L.visible = (view !== "none");
        for (i = 0; i < L.layers.length; i++) {
            S = L.layers[i];
            on = (view === "all") || (S.name === "Safe box (all)") || (S.name === view);
            S.visible = on;
        }
        return true;
    }

    // ------------------------------------------------------------ dialog
    var w = new Window("dialog", TOOL + " v" + VERSION);
    w.orientation = "column";
    w.alignChildren = ["fill", "top"];
    w.spacing = 6;
    w.margins = 12;

    var tp = w.add("tabbedpanel");
    tp.alignChildren = ["fill", "top"];
    var tF = tp.add("tab", undefined, "Formats");
    var tZ = tp.add("tab", undefined, "Safe Zones");
    tF.alignChildren = tZ.alignChildren = ["fill", "top"];
    tF.spacing = tZ.spacing = 6;
    tF.margins = tZ.margins = 8;

    // ---- Formats tab
    var gSc = tF.add("group");
    gSc.add("statictext", undefined, "Scale");
    var ddScale = gSc.add("dropdownlist", undefined, ["Fit: whole artboard visible", "Fill: artboard covered, edges cropped", "Fit inside the safe area", "Same size (100 %), centred"]);
    ddScale.selection = 0;
    var SCALE_KEYS = ["fit", "fill", "safe", "same"];
    var gSa = tF.add("group");
    gSa.add("statictext", undefined, "9:16 safe area");
    var ddSafe = gSa.add("dropdownlist", undefined, ["House rule (y 270-1248, ads-safe)", "Organic posts (TikTok + Reels + Stories + Shorts)"]);
    ddSafe.selection = 0;
    ddSafe.helpTip = "House rule: x 120-960, y 270-1248, x <= 838 below y 840.\nOrganic (TikTok + Reels + Stories + Shorts): x 60-940, y 260-1530.\nOther formats: 6 % of the short side on every edge.";

    var pO = tF.add("panel", undefined, "Options");
    pO.alignChildren = "left"; pO.margins = [10, 14, 10, 8];
    var chkRules = pO.add("checkbox", undefined, "Name rules: bg / logo / disclaimer (object or layer name)");
    chkRules.value = true;
    var chkSafeBox = pO.add("checkbox", undefined, "Safe area box on each new artboard (non-printing)");
    chkSafeBox.value = true;
    var chkOverlay = pO.add("checkbox", undefined, "9:16: draw the platform UI overlay (Safe Zones tab settings)");
    chkOverlay.value = true;
    var chkCheck = pO.add("checkbox", undefined, "Check texts, logo, disclaimer after making");
    chkCheck.value = true;

    var pB = tF.add("panel", undefined, "Formats to make from the active artboard");
    pB.alignChildren = "left"; pB.margins = [10, 14, 10, 8]; pB.spacing = 2;
    var fmtChecks = [], fi;
    for (fi = 0; fi < FORMATS.length; fi++) {
        var cb = pB.add("checkbox", undefined, FORMATS[fi].label + "  " + FORMATS[fi].w + "x" + FORMATS[fi].h + "  " + FORMATS[fi].use);
        cb.value = FORMATS[fi].on;
        fmtChecks.push(cb);
    }
    var gCu = pB.add("group"); gCu.spacing = 4;
    var chkCustom = gCu.add("checkbox", undefined, "Custom");
    var etW = gCu.add("edittext", undefined, "1080"); etW.characters = 5;
    gCu.add("statictext", undefined, "x");
    var etH = gCu.add("edittext", undefined, "1920"); etH.characters = 5;
    gCu.add("statictext", undefined, "pt (= px)");
    etW.onChanging = etH.onChanging = function () { chkCustom.value = true; };
    var bMake = tF.add("button", undefined, "Make ticked formats");

    // ---- Safe Zones tab
    var pP = tZ.add("panel", undefined, "Platforms");
    pP.alignChildren = "left"; pP.margins = [10, 14, 10, 8];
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

    var pA = tZ.add("panel", undefined, "Artboards");
    pA.alignChildren = "left"; pA.margins = [10, 14, 10, 8];
    var rbV = pA.add("radiobutton", undefined, "All vertical 9:16 artboards");
    var rbA = pA.add("radiobutton", undefined, "Active artboard only");
    var rbAll = pA.add("radiobutton", undefined, "All artboards (stretched on non-9:16)");
    rbV.value = true;

    var pD = tZ.add("panel", undefined, "Display");
    pD.alignChildren = "left"; pD.margins = [10, 14, 10, 8];
    var chkLab = pD.add("checkbox", undefined, "Labels (Like, Caption...)");
    var chkSafe = pD.add("checkbox", undefined, "Each platform's safe box");
    var chkFill = pD.add("checkbox", undefined, "Tint inside the elements");
    chkLab.value = chkSafe.value = chkFill.value = true;
    var gOp = pD.add("group");
    gOp.add("statictext", undefined, "Opacity %");
    var etOp = gOp.add("edittext", undefined, "80"); etOp.characters = 4;
    var gV = pD.add("group");
    gV.add("statictext", undefined, "View");
    var ddV = gV.add("dropdownlist", undefined, ["All", "TikTok", "Instagram Reels", "Instagram Stories", "YouTube Shorts", "Meta ads", "None (hidden)"]);
    ddV.selection = 0;
    var VIEW = ["all", "TikTok", "Instagram Reels", "Instagram Stories", "YouTube Shorts", "Meta ads", "none"];

    var gB = tZ.add("group");
    gB.orientation = "column"; gB.alignChildren = ["fill", "top"];
    var bAdd = gB.add("button", undefined, "Add / update overlay");
    var bView = gB.add("button", undefined, "Change the view only");
    var bCheck = gB.add("button", undefined, "Check selection");
    var bRemove = gB.add("button", undefined, "Remove overlay");
    var bClose = w.add("button", undefined, "Close", { name: "cancel" });

    function opts() {
        var keys = [];
        if (chkT.value) keys.push("tiktok");
        if (chkR.value) keys.push("reels");
        if (chkSt.value) keys.push("stories");
        if (chkS.value) keys.push("shorts");
        if (chkM.value) keys.push("metaads");
        var op = parseFloat(etOp.text); if (isNaN(op)) op = 80;
        op = Math.max(5, Math.min(100, op));
        var fl = [], i;
        for (i = 0; i < FORMATS.length; i++) if (fmtChecks[i].value) fl.push(FORMATS[i]);
        var cw = Math.round(parseFloat(etW.text)), ch = Math.round(parseFloat(etH.text)), customBad = false;
        if (chkCustom.value) {
            if (isNaN(cw) || isNaN(ch) || cw < 16 || ch < 16 || cw > 8192 || ch > 8192) customBad = true;
            else fl.push({ key: cw + "x" + ch, w: cw, h: ch, label: cw + "x" + ch, use: "custom" });
        }
        return { keys: keys, common: chkC.value, labels: chkLab.value, safe: chkSafe.value,
                 fill: chkFill.value ? 12 : 0, opacity: op,
                 boards: rbA.value ? "active" : (rbAll.value ? "all" : "vertical"),
                 view: VIEW[ddV.selection.index],
                 formats: fl, customBad: customBad, scale: SCALE_KEYS[ddScale.selection.index],
                 safeMode: ddSafe.selection.index === 1 ? "organic" : "house",
                 rules: chkRules.value, safeBox: chkSafeBox.value, overlay: chkOverlay.value, check: chkCheck.value };
    }

    var action = null;
    bMake.onClick = function () { action = "make"; w.close(1); };
    bAdd.onClick = function () { action = "add"; w.close(1); };
    bView.onClick = function () { action = "view"; w.close(1); };
    bCheck.onClick = function () { action = "check"; w.close(1); };
    bRemove.onClick = function () { action = "remove"; w.close(1); };

    if (w.show() !== 1 || !action) return;
    var o = opts();

    try {
        if (action === "make") {
            if (o.customBad) { alert(TOOL + ": custom size must be two whole numbers from 16 to 8192."); return; }
            if (o.formats.length === 0) { alert(TOOL + ": tick at least one format."); return; }
            var res = makeFormats(o);
            if (!res) return;
            var hasV = false, i2;
            for (i2 = 0; i2 < res.made.length; i2++) if (isVertical(res.made[i2])) hasV = true;
            if (hasV && o.overlay && o.keys.length > 0) { o.boards = "vertical"; addOverlay(o); }
            var lines = res.report, bad = [];
            if (o.check) {
                var cr = checkItemsAgainst(res.checkItems, platformsFor(o.keys.length ? o.keys : ["tiktok", "reels", "stories", "shorts"]));
                lines = lines.concat(["", "CHECK (texts, logo, disclaimer on the new artboards):"], cr.lines.length ? cr.lines : ["   nothing to check"]);
                bad = cr.bad;
            }
            showReport("done", "New artboards on the right. OK = inside, !! = check it. Undo: Edit > Undo (or File > Revert).", lines, bad);
        } else if (action === "add") {
            if (o.keys.length === 0) { alert(TOOL + ": tick at least one platform."); return; }
            var n = addOverlay(o);
            if (n > 0) alert(TOOL + ": overlay on " + n + " artboard(s).\nLayer \"" + LAYER + "\": locked, does not print.\nHide it before export and before AI_to_AE_Prep (hidden layers never reach AE).");
        } else if (action === "view") {
            if (!applyView(o.view)) alert(TOOL + ": this document has no overlay.");
        } else if (action === "remove") {
            if (!removeOverlay()) alert(TOOL + ": this document has no overlay.");
        } else if (action === "check") {
            if (o.keys.length === 0) { alert(TOOL + ": tick at least one platform."); return; }
            var cur = doc.selection;
            if (!cur || !(cur instanceof Array) || cur.length === 0) {
                alert(TOOL + ": select the objects to check first (titles, logo, subtitles...).");
                return;
            }
            var list = [], j, it, gb, cx, cy, ab, notChecked = [];
            for (j = 0; j < cur.length; j++) {
                it = cur[j]; gb = it.visibleBounds; cx = (gb[0] + gb[2]) / 2; cy = (gb[1] + gb[3]) / 2; ab = null;
                for (var q = 0; q < doc.artboards.length; q++) {
                    var r = doc.artboards[q].artboardRect;
                    if (cx >= r[0] && cx <= r[2] && cy <= r[1] && cy >= r[3]) { ab = doc.artboards[q]; break; }
                }
                if (!ab) { notChecked.push("--   " + itemName(it) + "  (outside every artboard)"); continue; }
                if (!isVertical(ab)) { notChecked.push("--   " + itemName(it) + "  (artboard \"" + ab.name + "\" is not 9:16)"); continue; }
                list.push([it, ab, null]);
            }
            var cr2 = checkItemsAgainst(list, platformsFor(o.keys));
            showReport("check", "OK = clear.  !! = under the interface.  -- = not checked.", cr2.lines.concat(notChecked), cr2.bad);
        }
    } catch (e) {
        alert(TOOL + " error: " + e.toString() + (e.line ? " (line " + e.line + ")" : ""));
    }
})();
