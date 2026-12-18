/*
 * Social Formats Pro v3.2.2 (After Effects, ExtendScript, ScriptUI panel)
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
 * v3.2.2 (18 Dec 2026): "Done" = checked for delivery. Check off, Esc during the check, a required layer that cannot be
 *   measured, or a layer not checked inside a precomp -> Needs check, nothing queued. Text / logo / legal inside
 *   precomps checked in the output comp's time and pixels (Time Remapping and > 3 levels reported as not checked).
 *   Every real frame of every READ part checked (integer frames, entry / exit kept); no size or opacity 0 where it
 *   must be readable fails. Preset + margin stored in the output comp's comment (other lines kept); Safe Zones >
 *   Check selected layers uses the same safe area and notch. Remove / Update overlay removes layers only, never
 *   source comps. Overlay layers inherited from the main comp set to guide in the copy. Track matte that is a child
 *   of its logo not moved twice; logo / matte alignment verified. Fit inside the safe area centred on the usable safe
 *   area. Render Queue: Render off confirmed first.
 * v3.2.1 (18 Dec 2026): Remove / Update overlay deletes a source comp only if the panel built it (its own comment mark)
 *   and nothing uses it; every READ marker counts (and a LAYOUT frame outside the layer is moved to a readable frame);
 *   pre-expression values (no double expression), nothing written when nothing moves, visible position verified;
 *   Render Queue item unticked until Guide Layers = All Off is read back, honest report when removal fails; every
 *   copied comp recorded at once, a failed format removes only its own copies; locks restored in finally around
 *   replaceSource.
 * v3.2 (18 Dec 2026): safe-area presets per placement (Studio = the 3.1 zones, Meta Reels Ad, Meta Reels Ad with
 *   disclaimer, TikTok In-Feed Standard / With Anchor marked Custom); one safe area object feeds the guide, the placement
 *   and the check (bottom-right notch included); margin of the other formats in px (65 at 1080). Logo / legal fitted by
 *   width AND height, independent of the Scale mode; legal legibility warning; every division guarded (0, NaN,
 *   Infinity); bg covers the four frame corners with its real rotated shape. Reference frame = comp marker LAYOUT or the
 *   current time; checks only where the layer must be readable (entry / exit animation reported, never cut). Easing
 *   speeds scaled with the move; no bake. Text / shape detection by matchName; parented rule layers placed through
 *   their parent; track matte moved with its logo or reported; two logos at once reported; expressions that read the
 *   original comp by name reported; 3D cameras and non-square pixels reported. Per-format result Done / Needs check /
 *   Failed; a failing format does not stop the others; locks restored in finally; Render Queue only for Done comps,
 *   Guide Layers = All Off.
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
    var VERSION = "3.2.2";
    var TAG = "SZO:";                 // overlay layer comment tag: SZO:<platform key> (same as SafeZoneOverlay 1.x)
    var UI_FOLDER = "_UI Overlays";
    var UI_MARK = "SocialFormatsPro overlay";   // comment written on every overlay comp the panel builds (3.2.1)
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

    // Placement presets for 9:16, on 1080x1920 (scaled to any 9:16 size). box = [left, top, right, bottom];
    // notch = { x, y }: from y down, the right edge is x (the buttons column). The guide, the placement and the
    // check all use the same box and notch. "Official" would mean checked against the platform's own template file:
    // none of the TikTok values is, so both TikTok presets say Custom.
    var PRESETS = [
        { key: "studio", name: "Studio (house rule, as in 3.1)", box: [120, 270, 960, 1248], notch: { x: 838, y: 840 },
          src: "Studio: the 3.1 zones, unchanged (x 120-960, y 270-1248, x <= 838 below y 840)" },
        { key: "organic", name: "Organic posts (TikTok + Reels + Stories + Shorts)", box: null, notch: null,
          src: "Organic: the box the Safe Zones table leaves clear on all four apps" },
        { key: "metareels", name: "Meta Reels Ad", box: [65, 269, 1015, 1248], notch: null,
          src: "Meta Reels Ad: top 14 %, bottom 35 %, sides 6 % (Meta's ad guidance)" },
        { key: "metareelsdisc", name: "Meta Reels Ad with disclaimer", box: [65, 269, 1015, 1152], notch: null,
          src: "Meta Reels Ad with disclaimer: top 14 %, bottom 40 % (bottom y 1152), sides 6 %" },
        { key: "ttstd", name: "TikTok In-Feed Standard LTR (Custom)", box: [120, 270, 960, 1248], notch: { x: 780, y: 840 },
          src: "TikTok Standard LTR, CUSTOM: not checked against TikTok's template file. x <= 780 below y 840 follows a published measurement (3.1 used 838)" },
        { key: "ttanchor", name: "TikTok In-Feed With Anchor (Custom)", box: [120, 270, 960, 906], notch: { x: 840, y: 360 },
          src: "TikTok With Anchor, CUSTOM: not checked against TikTok's template file. Bottom y 906 (4-line caption), buttons x >= 840 from y 360 (third-party measurement)" }
    ];
    var MARGIN_PX = 65;          // other formats: margin in px at a 1080 short side (scaled with the short side)
    var LOGO_MAX_W = 0.40;       // logo: at most 40 % of the safe width ...
    var LOGO_MAX_H = 0.20;       // ... and 20 % of the safe height
    var LEGAL_MAX_H = 0.22;      // legal / disclaimer block: at most 22 % of the safe height
    var MIN_LEGAL_PX = 18;       // smaller legal text than this (px at a 1080 short side) gets a legibility warning
    var LAYOUT_MARKER = "LAYOUT";  // comp marker: the reference frame. Layer marker READ (with a duration): readable part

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
    function presetOf(key) {
        for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].key === key) return PRESETS[i];
        return PRESETS[0];
    }
    // the safe area a format uses, in its own pixels:
    // { box:[l,t,r,b], br: right edge below split (or null), split, name, src }. Guide, placement and check share it.
    function formatSafe(F, presetKey, marginPx) {
        if (isVertical(F.w, F.h)) {
            var P = presetOf(presetKey), sx = F.w / REF_W, sy = F.h / REF_H, b;
            b = (P.key === "organic") ? commonBox(platformsFor(["tiktok", "reels", "shorts", "stories"])) : P.box;
            return { box: [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy],
                     br: P.notch ? P.notch.x * sx : null, split: P.notch ? P.notch.y * sy : null, name: P.name, src: P.src };
        }
        var mp = (typeof marginPx === "number" && !isNaN(marginPx) && marginPx >= 0) ? marginPx : MARGIN_PX;
        var m = Math.round(mp * Math.min(F.w, F.h) / 1080);
        if (2 * m >= Math.min(F.w, F.h)) return null;
        return { box: [m, m, F.w - m, F.h - m], br: null, split: null, name: "margin " + m + " px", src: "margin " + mp + " px at 1080" };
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

    // copies comp and (recursively) its precomps. Every new comp goes into created[] the moment it exists, so a
    // failure removes exactly this format's copies (never the main comp, older items or other formats).
    function deepDuplicate(comp, suffix, map, idx, created) {
        var d = comp.duplicate();
        created.push(d);
        d.name = uniqueName(comp.name + suffix, idx);
        for (var i = 1; i <= d.numLayers; i++) {
            var L = d.layer(i);
            if (!(L.source instanceof CompItem)) continue;
            var s = L.source;
            if (!map["c" + s.id]) {
                map["c" + s.id] = deepDuplicate(s, suffix, map, idx, created);
                map["c" + s.id].parentFolder = s.parentFolder;
            }
            var lk = L.locked;
            try {
                L.locked = false;
                L.replaceSource(map["c" + s.id], false);
            } finally {
                L.locked = lk;
            }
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

    // ============================================================ v3.2: guards, layer kinds, time
    function num(n) { return typeof n === "number" && !isNaN(n) && isFinite(n); }
    // a / b, or null when b is (nearly) 0 or either side is NaN / Infinity: no division without this
    function ratio(a, b) {
        if (!num(a) || !num(b) || Math.abs(b) < 1e-6) return null;
        var r = a / b;
        return num(r) ? r : null;
    }
    // smallest valid positive number of the list, or null
    function minOf(list) {
        var m = null, i;
        for (i = 0; i < list.length; i++) if (num(list[i]) && list[i] > 0 && (m === null || list[i] < m)) m = list[i];
        return m;
    }
    function validBox(b) { return !!b && num(b[0]) && num(b[1]) && num(b[2]) && num(b[3]) && b[2] - b[0] > 0.5 && b[3] - b[1] > 0.5; }
    function area(b) { return validBox(b) ? (b[2] - b[0]) * (b[3] - b[1]) : 0; }

    // text / shape / camera... by matchName first, instanceof only as a fallback
    function kindOf(L) {
        var m = "";
        try { m = String(L.matchName); } catch (e) {}
        if (m === "ADBE Text Layer") return "text";
        if (m === "ADBE Vector Layer") return "shape";
        if (m === "ADBE Camera Layer") return "camera";
        if (m === "ADBE Light Layer") return "light";
        try {
            if (L instanceof TextLayer) return "text";
            if (L instanceof ShapeLayer) return "shape";
            if (L instanceof CameraLayer) return "camera";
            if (L instanceof LightLayer) return "light";
        } catch (e2) {}
        return L.nullLayer ? "null" : "av";
    }
    function isMatte(L) { try { return L.isTrackMatte === true; } catch (e) { return false; } }
    // the layer used as L's track matte (AE 2023+ trackMatteLayer, else the layer above), or null
    function matteOf(L) {
        try { if (L.trackMatteLayer) return L.trackMatteLayer; } catch (e) {}
        try {
            if (L.hasTrackMatte && L.index > 1) {
                var m = L.containingComp.layer(L.index - 1);
                if (m && m.isTrackMatte) return m;
            }
        } catch (e2) {}
        return null;
    }
    function matteUsers(comp, M) {
        var out = [], i, L;
        for (i = 1; i <= comp.numLayers; i++) { L = comp.layer(i); if (L !== M && matteOf(L) === M) out.push(L); }
        return out;
    }

    function tc(comp, t) {
        try { return timeToCurrentFormat(t, comp.frameRate); } catch (e) { return fmtT(t); }
    }
    // reference frame: comp marker LAYOUT, else the current time of the main comp
    function refTime(comp) {
        try {
            var mk = comp.markerProperty, i;
            for (i = 1; i <= mk.numKeys; i++) {
                if (String(mk.keyValue(i).comment).replace(/^\s+|\s+$/g, "").toUpperCase() === LAYOUT_MARKER) {
                    return { t: mk.keyTime(i), how: "comp marker " + LAYOUT_MARKER };
                }
            }
        } catch (e) {}
        return { t: comp.time, how: "current time (no " + LAYOUT_MARKER + " marker)" };
    }
    function opacityAt(L, t) {
        try { var v = pv(L.property("ADBE Transform Group").property("ADBE Opacity"), t); return num(v) ? v : 100; } catch (e) { return 100; }
    }
    function sampleTimes(a, b, comp, max) {
        var out = [], step = Math.max(comp.frameDuration, (b - a) / max), t;
        for (t = a; t < b - 1e-9; t += step) out.push(t);
        if (out.length === 0) out.push(a);
        return out;
    }
    // ---- frames (3.2.2): every check works on integer frame indices, t = f * frameDuration. No float drift: a READ
    // marker one frame long is found at 4 s as at 8 s, a LAYOUT marker on the last frame stays on the last frame.
    function frameAt(comp, t) { return Math.round(t / comp.frameDuration); }
    function timeOf(comp, f) { return f * comp.frameDuration; }
    // first and last frame a layer of this comp is on screen
    function layerFrames(L, comp) {
        var fd = comp.frameDuration;
        var f0 = Math.ceil(Math.max(0, L.inPoint) / fd - 1e-6);
        var f1 = Math.ceil(Math.min(comp.duration, L.outPoint) / fd - 1e-6) - 1;
        return [f0, Math.max(f0, f1)];
    }
    function clampF(f, a, b) { return Math.min(Math.max(f, a), b); }
    // READ markers of layer L, as frame ranges [f0, f1] (inclusive) of the comp being checked. toOuter maps a time of
    // L's own comp to that comp (identity for its own layers, the precomp mapping for layers inside a precomp).
    function readMarkers(L, comp, toOuter, lf) {
        var out = [], i;
        try {
            var mk = L.property("ADBE Marker");
            for (i = 1; i <= mk.numKeys; i++) {
                var kv = mk.keyValue(i);
                if (String(kv.comment).replace(/^\s+|\s+$/g, "").toUpperCase() === "READ" && num(kv.duration) && kv.duration > 0) {
                    var a = frameAt(comp, toOuter(mk.keyTime(i))), b = frameAt(comp, toOuter(mk.keyTime(i) + kv.duration)) - 1;
                    a = Math.max(a, lf[0]); b = Math.min(b, lf[1]);
                    if (b >= a) out.push([a, b]);
                }
            }
        } catch (e) {}
        out.sort(function (x, y) { return x[0] - y[0]; });
        return out;
    }
    function inFrames(span, f) {
        for (var i = 0; i < span.fr.length; i++) if (f >= span.fr[i][0] && f <= span.fr[i][1]) return true;
        return false;
    }
    function spanText(comp, span) {
        var o = [], i;
        for (i = 0; i < span.fr.length; i++) o.push(tc(comp, timeOf(comp, span.fr[i][0])) + " - " + tc(comp, timeOf(comp, span.fr[i][1])));
        return o.join(", ");
    }
    // a thing to check, in the comp's time and pixels: a layer of the comp, or a layer inside a precomp
    // true when nothing about the layer's box or opacity can change over time: no keys or expressions in its
    // Transform (and its parents'), no Source Text keys or text animators, no masks, not a shape layer. Such a layer
    // gives the same result in every frame, so one frame stands for all of them (exact, not sampled).
    function isStatic(L) {
        var n = 0, i, P, tr;
        try {
            for (P = L; P; P = P.parent) {
                if (++n > 50) return false;
                tr = P.property("ADBE Transform Group");
                for (i = 1; i <= tr.numProperties; i++) {
                    var q = tr.property(i);
                    if (q.numKeys > 0 || (q.expressionEnabled && q.expression !== "")) return false;
                }
            }
            if (kindOf(L) === "shape") return false;
            var mk = L.property("ADBE Mask Parade");
            if (mk && mk.numProperties > 0) return false;
            if (kindOf(L) === "text") {
                var tp = L.property("ADBE Text Properties");
                if (tp.property("ADBE Text Document").numKeys > 0) return false;
                var an = tp.property("ADBE Text Animators");
                if (an && an.numProperties > 0) return false;
            }
            return true;
        } catch (e) { return false; }
    }
    function layerItem(L, comp) {
        var lf = layerFrames(L, comp);
        return { name: L.name, layer: L, lf: lf, still: isStatic(L), must: ruleOf(L) === "logo" || ruleOf(L) === "disc", note: L.threeDLayer ? " (3D layer, checked as 2D)" : "",
                 box: function (t) { return boundsAt(L, t); },
                 op: function (t) { return opacityAt(L, t); },
                 marks: function () { return readMarkers(L, comp, function (t) { return t; }, lf); } };
    }
    // the frame where an item is measured: the reference frame if it must be readable there, else the nearest frame
    // where it must be readable (a READ part, or its own frames). { f, t, moved }
    function measureFrame(item, comp, tRef) {
        var parts = item.marks(), fr = frameAt(comp, tRef), i, best = null, c;
        if (parts.length === 0) parts = [item.lf];
        for (i = 0; i < parts.length; i++) {
            c = clampF(fr, parts[i][0], parts[i][1]);
            if (best === null || Math.abs(c - fr) < Math.abs(best - fr)) best = c;
        }
        return { f: best, t: timeOf(comp, best), moved: best !== fr };
    }
    // where an item must be readable: { fr: [[f0, f1], ...], how }. All its READ markers, else around frame f0 while
    // it keeps half its opacity and minArea of its size there (found to the exact frame). Outside = entry / exit.
    function spanOf(item, comp, f0, minArea) {
        if (!num(minArea)) minArea = 0.8;
        var rm = item.marks();
        if (rm.length) return { fr: rm, how: rm.length + " layer marker(s) READ" };
        var lf = item.lf, fr = clampF(f0, lf[0], lf[1]);
        var A0 = area(item.box(timeOf(comp, fr))), O0 = item.op(timeOf(comp, fr));
        if (A0 <= 0 || !(O0 > 0)) return { fr: [[lf[0], lf[1]]], how: "whole layer" };
        function ok(f) { var t = timeOf(comp, f); return area(item.box(t)) >= minArea * A0 && item.op(t) >= 0.5 * O0; }
        var step = Math.max(1, Math.round((lf[1] - lf[0]) / 40)), a = fr, b = fr, f;
        for (f = fr - step; f >= lf[0]; f -= step) { if (!ok(f)) break; a = f; }
        for (f = a - 1; f >= Math.max(lf[0], a - step + 1); f--) { if (!ok(f)) break; a = f; }   // exact edge
        for (f = fr + step; f <= lf[1]; f += step) { if (!ok(f)) break; b = f; }
        for (f = b + 1; f <= Math.min(lf[1], b + step - 1); f++) { if (!ok(f)) break; b = f; }
        return { fr: [[a, b]], how: "around the reference frame" };
    }
    // frames of the item outside its readable parts, sampled (preview only: entry / exit is reported, never judged)
    function outsideFrames(item, span) {
        var out = [], lf = item.lf, step = Math.max(1, Math.round((lf[1] - lf[0]) / 60)), f;
        for (f = lf[0]; f <= lf[1]; f += step) if (!inFrames(span, f)) out.push(f);
        return out;
    }
    function runsText(comp, runs) {
        var o = [], i;
        for (i = 0; i < runs.length; i++) o.push(tc(comp, timeOf(comp, runs[i][0])) + " - " + tc(comp, timeOf(comp, runs[i][1])));
        return o.join(", ");
    }
    // collects consecutive bad frames into runs [[f0, f1], ...]
    function Runs() {
        var runs = [], cur = null, last = null;
        return {
            add: function (f) { if (cur && last !== null && f <= last + 1) cur[1] = f; else { cur = [f, f]; runs.push(cur); } last = f; },
            gap: function () { cur = null; },
            list: runs
        };
    }

    // ============================================================ v3.2: moving a layer without breaking it
    // easing speeds are px/s (or %/s): scale them with the move, or the curve changes shape
    function scaleEase(p, i, k) {
        try {
            var bz = KeyframeInterpolationType.BEZIER;
            if (p.keyInInterpolationType(i) !== bz && p.keyOutInterpolationType(i) !== bz) return;
            var ei = p.keyInTemporalEase(i), eo = p.keyOutTemporalEase(i), ni = [], no = [], j;
            for (j = 0; j < ei.length; j++) ni.push(new KeyframeEase(ei[j].speed * k, ei[j].influence));
            for (j = 0; j < eo.length; j++) no.push(new KeyframeEase(eo[j].speed * k, eo[j].influence));
            p.setTemporalEaseAtKey(i, ni, no);
        } catch (e) {}
    }
    // the value without its expression (3.2.1: p.value is the expression's result, writing it back added the
    // expression a second time)
    function baseValue(p) {
        try { return p.valueAtTime(0, true); } catch (e) { return p.value; }
    }
    // local Position P -> k * P + D, Scale x k. Keyframes, easing, spatial tangents, separated dimensions kept;
    // expressions stay on (only their pre-expression values change). Nothing is baked. A property that the move
    // would not change is not written at all.
    function mapLayer(L, k, D) {
        var tr = L.property("ADBE Transform Group"), pos = tr.property("ADBE Position"), sc = tr.property("ADBE Scale");
        var moves = Math.abs(D[0]) > 1e-9 || Math.abs(D[1]) > 1e-9 || Math.abs(k - 1) > 1e-9, scales = Math.abs(k - 1) > 1e-9;
        function each(p, fn) {
            var i;
            if (p.numKeys > 0) {
                for (i = 1; i <= p.numKeys; i++) p.setValueAtKey(i, fn(p.keyValue(i)));
                if (scales) for (i = 1; i <= p.numKeys; i++) scaleEase(p, i, k);
            } else p.setValue(fn(baseValue(p)));
        }
        if (moves) {
            if (pos.dimensionsSeparated) {
                each(tr.property("ADBE Position_0"), function (v) { return k * v + D[0]; });
                each(tr.property("ADBE Position_1"), function (v) { return k * v + D[1]; });
            } else {
                each(pos, function (v) { var o = [k * v[0] + D[0], k * v[1] + D[1]]; if (v.length > 2) o.push(v[2]); return o; });
                if (pos.numKeys > 1 && scales) {
                    for (var i = 1; i <= pos.numKeys; i++) {
                        try {
                            var ti = pos.keyInSpatialTangent(i), to = pos.keyOutSpatialTangent(i), j, ni = [], no = [];
                            for (j = 0; j < ti.length; j++) { ni.push(j < 2 ? ti[j] * k : ti[j]); no.push(j < 2 ? to[j] * k : to[j]); }
                            pos.setSpatialTangentsAtKey(i, ni, no);
                        } catch (eT) {}
                    }
                }
            }
        }
        if (scales) each(sc, function (v) { var o = [v[0] * k, v[1] * k]; if (v.length > 2) o.push(v[2] * k); return o; });
    }
    // shift the pre-expression Position (all keys) by d, given in the layer's parent space
    function nudgeBase(L, d) {
        var tr = L.property("ADBE Transform Group"), pos = tr.property("ADBE Position");
        function each(p, fn) {
            var i;
            if (p.numKeys > 0) { for (i = 1; i <= p.numKeys; i++) p.setValueAtKey(i, fn(p.keyValue(i))); }
            else p.setValue(fn(baseValue(p)));
        }
        if (pos.dimensionsSeparated) {
            each(tr.property("ADBE Position_0"), function (v) { return v + d[0]; });
            each(tr.property("ADBE Position_1"), function (v) { return v + d[1]; });
        } else {
            each(pos, function (v) { var o = [v[0] + d[0], v[1] + d[1]]; if (v.length > 2) o.push(v[2]); return o; });
        }
    }
    // the point of a rule layer that must land on its target: logo top-left, legal bottom centre, bg centre
    function landing(L, rule, t) {
        if (rule === "bg") {
            var q = quadAt(L, t);
            return q ? [(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2] : null;
        }
        var b = boundsAt(L, t);
        if (!validBox(b)) return null;
        return rule === "logo" ? [b[0], b[1]] : [(b[0] + b[2]) / 2, b[3]];
    }
    // comp-space vector -> the layer's parent space (linear part only)
    function toParentVec(L, v, t) {
        if (!L.parent) return v;
        var M = affineOf(L.parent, t), det = M.a * M.d - M.b * M.c;
        if (!num(det) || Math.abs(det) < 1e-9) return null;
        var r = [(M.d * v[0] - M.b * v[1]) / det, (-M.c * v[0] + M.a * v[1]) / det];
        return (num(r[0]) && num(r[1])) ? r : null;
    }

    // parent layer space -> comp space at time t: x' = [a b; c d] x + [e f]
    function affineOf(P, t) {
        var o = toComp(P, [0, 0], t), ex = toComp(P, [1, 0], t), ey = toComp(P, [0, 1], t);
        return { a: ex[0] - o[0], b: ey[0] - o[0], c: ex[1] - o[1], d: ey[1] - o[1], e: o[0], f: o[1] };
    }
    // offset D for mapLayer so that the layer's picture maps comp point B -> T with factor k, through its parent
    function offsetFor(L, B, T, k, t) {
        if (!L.parent) {
            var D0 = [T[0] - B[0] * k, T[1] - B[1] * k];
            return (num(D0[0]) && num(D0[1])) ? D0 : null;
        }
        var M = affineOf(L.parent, t), det = M.a * M.d - M.b * M.c;
        if (!num(det) || Math.abs(det) < 1e-9) return null;
        var rx = T[0] - M.e + (M.e - B[0]) * k, ry = T[1] - M.f + (M.f - B[1]) * k;
        var D = [(M.d * rx - M.b * ry) / det, (-M.c * rx + M.a * ry) / det];
        return (num(D[0]) && num(D[1])) ? D : null;
    }
    function parentMoves(L, comp, span) {
        var p = L.parent, A, B;
        while (p) {
            A = affineOf(p, span.a); B = affineOf(p, span.b);
            if (Math.abs(A.a - B.a) + Math.abs(A.b - B.b) + Math.abs(A.c - B.c) + Math.abs(A.d - B.d) > 1e-4 ||
                Math.abs(A.e - B.e) + Math.abs(A.f - B.f) > 0.5) return true;
            p = p.parent;
        }
        return false;
    }
    // the layer's real corners in the comp (rotation and parents included): [tl, tr, bl, br]
    function quadAt(L, t) {
        var r;
        try { r = L.sourceRectAtTime(t, true); } catch (e) { return null; }
        if (!r || !num(r.width) || !num(r.height) || r.width <= 0 || r.height <= 0) return null;
        var q = [toComp(L, [r.left, r.top], t), toComp(L, [r.left + r.width, r.top], t),
                 toComp(L, [r.left, r.top + r.height], t), toComp(L, [r.left + r.width, r.top + r.height], t)];
        for (var i = 0; i < 4; i++) if (!num(q[i][0]) || !num(q[i][1])) return null;
        return q;
    }
    // smallest factor that makes the (rotated) quad, centred on the frame, cover a W x H frame; { k, c } or null
    function coverFactor(q, W, H) {
        var c = [(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2];
        var ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], vx = q[2][0] - q[0][0], vy = q[2][1] - q[0][1];
        var lu = Math.sqrt(ux * ux + uy * uy), lv = Math.sqrt(vx * vx + vy * vy);
        if (!(lu > 0.5) || !(lv > 0.5)) return null;
        ux /= lu; uy /= lu; vx /= lv; vy /= lv;
        var cs = [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]], need = 0, i, du, dv;
        for (i = 0; i < 4; i++) {
            du = ratio(Math.abs(cs[i][0] * ux + cs[i][1] * uy), lu / 2);
            dv = ratio(Math.abs(cs[i][0] * vx + cs[i][1] * vy), lv / 2);
            if (du === null || dv === null) return null;
            need = Math.max(need, du, dv);
        }
        return (num(need) && need > 0) ? { k: need, c: c } : null;
    }
    // the four frame corners inside the layer's real (convex) shape, 0.5 px tolerance
    function covers(q, W, H) {
        if (!q) return false;
        var poly = [q[0], q[1], q[3], q[2]], cs = [[0, 0], [W, 0], [W, H], [0, H]], i, j, sign, s, p1, p2, len, d;
        for (i = 0; i < 4; i++) {
            sign = 0;
            for (j = 0; j < 4; j++) {
                p1 = poly[j]; p2 = poly[(j + 1) % 4];
                len = Math.sqrt((p2[0] - p1[0]) * (p2[0] - p1[0]) + (p2[1] - p1[1]) * (p2[1] - p1[1]));
                if (!(len > 0)) return false;
                d = ((p2[0] - p1[0]) * (cs[i][1] - p1[1]) - (p2[1] - p1[1]) * (cs[i][0] - p1[0])) / len;
                if (Math.abs(d) <= 0.5) continue;
                s = d > 0 ? 1 : -1;
                if (sign === 0) sign = s; else if (s !== sign) return false;
            }
        }
        return true;
    }

    function addGuide(comp, F, safe) {
        var g = comp.layers.addShape();
        g.name = GUIDE_NAME;
        g.comment = "Safe area: " + safe.name;
        g.guideLayer = true;
        var tr = g.property("ADBE Transform Group");
        tr.property("ADBE Anchor Point").setValue([0, 0]);
        tr.property("ADBE Position").setValue([0, 0]);
        var root = g.property("ADBE Root Vectors Group");
        function band(x, y, w, h) {
            if (!(w > 0) || !(h > 0)) return;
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
        if (safe.br && safe.split < s[3]) {
            var sp = Math.max(s[1], safe.split);
            band(s[2], s[1], W - s[2], sp - s[1]);                     // right, above the notch
            band(safe.br, sp, W - safe.br, s[3] - sp);                  // right, below: the buttons column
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
            if (isMatte(L)) continue;
            r = ruleOf(L);
            if (kindOf(L) === "text" || r === "logo" || r === "disc") out.push(L);
        }
        return out;
    }

    function ruleWord(r) { return r === "bg" ? "background" : (r === "logo" ? "logo" : "legal / disclaimer"); }

    // legal text: how big does it end up? (font size x comp scale x k)
    function legalCheck(L, k, F, tM, b, res) {
        var minPx = MIN_LEGAL_PX * Math.min(F.w, F.h) / 1080;
        if (kindOf(L) !== "text") { res.info.push(L.name + ": not a text layer, legibility not measured"); return; }
        var fs = null, lines = 1, r = null;
        try {
            var td = L.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(tM, false);
            fs = td.fontSize;
            lines = String(td.text).split(/\r\n|\r|\n|\u0003/).length;
        } catch (e) {}
        try { r = L.sourceRectAtTime(tM, true); } catch (e2) {}
        var sComp = r ? ratio(b[3] - b[1], r.height) : null;
        if (!num(fs) || sComp === null) { res.warn.push(L.name + ": font size could not be read, check the legal is readable"); return; }
        var eff = fs * sComp * k;
        if (!num(eff)) { res.warn.push(L.name + ": text size could not be worked out, check it"); return; }
        if (eff < minPx) {
            res.warn.push(L.name + ": legal fits only at about " + Math.round(eff * 10) / 10 + " px text (" + lines +
                          " line" + (lines > 1 ? "s" : "") + "), under " + Math.round(minPx) + " px it is hard to read. Shorten it or set it wider.");
        }
    }

    // a ruled layer after the move: inside the safe area (logo, legal) or covering the frame (bg) for the whole
    // readable part. Outside that part = entry / exit animation: reported as info, never cut.
    // every frame of every readable part is checked (3.2.2). A logo / legal with no size or opacity 0 in a frame
    // where it must be readable fails. Entry / exit frames are sampled and reported, never cut.
    function verifyRuled(comp, L, rule, safe, F, span, res) {
        var item = layerItem(L, comp), what = (rule === "bg") ? "does not cover the frame" : "is outside the safe area";
        function state(f) {
            var t = timeOf(comp, f);
            if (rule === "bg") return covers(quadAt(L, t), F.w, F.h) ? "ok" : "bad";
            var r = boundsAt(L, t);
            if (!validBox(r) || !(item.op(t) > 0)) return "gone";
            return outsideSafe(r, safe) ? "bad" : "ok";
        }
        var bad = Runs(), gone = Runs(), i, f, st;
        for (i = 0; i < span.fr.length; i++) {
            bad.gap(); gone.gap();
            for (f = span.fr[i][0]; f <= span.fr[i][1]; f++) {
                st = state(f);
                if (st === "bad") bad.add(f); else bad.gap();
                if (st === "gone") gone.add(f); else gone.gap();
            }
        }
        var fail = false;
        if (bad.list.length) {
            res.crit.push(L.name + ": " + what + " at " + runsText(comp, bad.list) + " while it must be readable (" + spanText(comp, span) + ", " + span.how + ")");
            fail = true;
        }
        if (gone.list.length) {
            res.crit.push(L.name + ": not visible (no size or opacity 0) at " + runsText(comp, gone.list) + " where it must be readable (" + spanText(comp, span) + ")");
            fail = true;
        }
        if (fail) return false;
        var ex = outsideFrames(item, span), e = Runs();
        for (i = 0; i < ex.length; i++) { if (state(ex[i]) === "bad") e.add(ex[i]); else e.gap(); }
        if (e.list.length) {
            // an uncovered frame is visible even during an intro: a bg gets a check, a logo / legal only a note
            (rule === "bg" ? res.warn : res.info).push(L.name + ": outside its readable part (" + spanText(comp, span) + "), " +
                what.replace("is ", "") + " at about " + runsText(comp, e.list) + " (sampled, left as animated)");
        }
        return true;
    }

    // one rule layer: measure at the reference frame, place (through its parent), carry its matte, verify.
    // Returns { layer, span } when placed and verified, else false (the reason is in res.crit).
    function placeRuled(comp, R, F, safe, kFrame, tRef, res, master) {
        var L = R.layer, rule = R.rule, s = safe.box, rightLow = safe.br ? safe.br : s[2];
        if (L.threeDLayer) { res.crit.push(L.name + ": 3D layer, not moved (a 2D rule would misplace it); place it by hand"); return false; }
        if (L.parent && L.parent.threeDLayer) { res.crit.push(L.name + ": parent " + L.parent.name + " is 3D, not moved; place it by hand"); return false; }
        var mt = measureFrame(layerItem(L, comp), comp, tRef), tM = mt.t, b = boundsAt(L, tM);
        if (mt.moved) res.info.push(L.name + ": the reference frame " + tc(comp, tRef) + " is outside the part where it must be readable; measured at " + tc(comp, tM));
        if (!validBox(b)) {
            var ts = sampleTimes(Math.max(0, L.inPoint), Math.min(comp.duration, L.outPoint), comp, 60), best = null, bt = tRef, i, bb;
            for (i = 0; i < ts.length; i++) { bb = boundsAt(L, ts[i]); if (validBox(bb) && area(bb) > area(best)) { best = bb; bt = ts[i]; } }
            if (!best) { res.crit.push(L.name + ": no visible size at any time (scale 0 or empty), rule not applied"); return false; }
            res.warn.push(L.name + ": zero size or not on screen at the reference frame " + tc(comp, tM) + ", measured at " + tc(comp, bt) + " (its largest frame)");
            b = best; tM = bt;
        }
        var bw = b[2] - b[0], bh = b[3] - b[1], k = null, B, T, cf = null;
        // a parented layer may already be scaled by the layout null: the frame factor is relative to its size in the main comp
        var kF = kFrame;
        try {
            var ML = master.layer(L.index - 1);
            if (ML && ML.name === L.name) {
                var mb = boundsAt(ML, tM), s0 = validBox(mb) ? ratio(bw, mb[2] - mb[0]) : null;
                if (s0 !== null) kF = ratio(kFrame, s0);
            }
        } catch (eM) {}
        if (kF === null) kF = kFrame;
        if (rule === "bg") {
            var q = quadAt(L, tM);
            cf = q ? coverFactor(q, F.w, F.h) : null;
            if (!cf) { res.crit.push(L.name + ": its corners could not be measured, not moved"); return false; }
            k = cf.k * 1.002; B = cf.c; T = [F.w / 2, F.h / 2];
        } else if (rule === "logo") {
            k = minOf([kF, ratio(LOGO_MAX_W * (s[2] - s[0]), bw), ratio(LOGO_MAX_H * (s[3] - s[1]), bh)]);
            B = [b[0], b[1]]; T = [s[0], s[1]];
        } else {
            k = minOf([kF, ratio(rightLow - s[0], bw), ratio(LEGAL_MAX_H * (s[3] - s[1]), bh)]);
            B = [(b[0] + b[2]) / 2, b[3]]; T = [(s[0] + rightLow) / 2, s[3]];
        }
        if (!num(k) || k <= 0) { res.crit.push(L.name + ": no valid scale (zero or invalid size), not moved"); return false; }
        var D = offsetFor(L, B, T, k, tM);
        if (!D) { res.crit.push(L.name + ": its parent " + (L.parent ? L.parent.name : "") + " has no usable size (scale 0?), not moved"); return false; }
        var M = R.matte, mD = null, mChild = false, mb0 = null, mAlign = R.matte;
        if (M) {
            mb0 = boundsAt(M, tM);
            mChild = isAncestor(L, M);                // the matte hangs under the logo: it moves with it already
            if (mChild) M = null;
            else if (M.threeDLayer) { res.crit.push(L.name + ": its matte " + M.name + " is 3D, matte not moved; check it by hand"); M = null; mAlign = null; }
            else { mD = offsetFor(M, B, T, k, tM); if (!mD) { res.crit.push(L.name + ": its matte " + M.name + " could not be moved; check it by hand"); M = null; mAlign = null; } }
        }
        var lk = L.locked, mlk = M ? M.locked : false, moved = false;
        try {
            L.locked = false;
            if (M) M.locked = false;
            mapLayer(L, k, D);
            if (M) mapLayer(M, k, mD);
            moved = true;
        } catch (e) {
            res.crit.push(L.name + ": could not be moved (" + e.toString() + ")");
        } finally {
            L.locked = lk;
            if (M) M.locked = mlk;
        }
        if (!moved) return false;
        if (M) res.info.push(L.name + ": track matte " + M.name + " moved with it");
        if (mChild) res.info.push(L.name + ": track matte " + R.matte.name + " is its child, it follows the logo (not moved twice)");
        // the visible result must land on the target. An expression can shift it: correct the pre-expression value
        // once (no bake), then measure again.
        var got = landing(L, rule, tM);
        if (got && (Math.abs(got[0] - T[0]) > 0.5 || Math.abs(got[1] - T[1]) > 0.5)) {
            var dv = toParentVec(L, [T[0] - got[0], T[1] - got[1]], tM), lk2 = L.locked;
            if (dv && posHasExpr(L)) {
                try { L.locked = false; nudgeBase(L, dv); } catch (eN) {} finally { L.locked = lk2; }
                // a separate matte gets the same correction, in its own parent's space
                if (M) {
                    var dm = toParentVec(M, [T[0] - got[0], T[1] - got[1]], tM), lk3 = M.locked;
                    if (dm) { try { M.locked = false; nudgeBase(M, dm); } catch (eN2) {} finally { M.locked = lk3; } }
                }
                got = landing(L, rule, tM);
            }
            if (!got || Math.abs(got[0] - T[0]) > 0.5 || Math.abs(got[1] - T[1]) > 0.5) {
                res.crit.push(L.name + ": visible position " + (got ? Math.round(got[0]) + ", " + Math.round(got[1]) : "?") + " instead of " +
                              Math.round(T[0]) + ", " + Math.round(T[1]) + (posHasExpr(L) ? " (its Position expression decides; kept on, place it by hand)" : ""));
                return false;
            }
        }
        if (posHasExpr(L)) res.info.push(L.name + ": Position expression kept on; its visible result checked");
        // logo and matte must still line up after every correction: the matte box = target + (old box - B) x k
        if (mAlign && validBox(mb0)) {
            var mb1 = boundsAt(mAlign, tM), ex = [T[0] + (mb0[0] - B[0]) * k, T[1] + (mb0[1] - B[1]) * k, T[0] + (mb0[2] - B[0]) * k, T[1] + (mb0[3] - B[1]) * k];
            if (!validBox(mb1) || Math.abs(mb1[0] - ex[0]) > 0.5 || Math.abs(mb1[1] - ex[1]) > 0.5 || Math.abs(mb1[2] - ex[2]) > 0.5 || Math.abs(mb1[3] - ex[3]) > 0.5) {
                res.crit.push(L.name + ": logo and its track matte " + mAlign.name + " no longer line up (matte at " +
                              (validBox(mb1) ? Math.round(mb1[0]) + ", " + Math.round(mb1[1]) : "?") + ", expected " + Math.round(ex[0]) + ", " + Math.round(ex[1]) + "); check by hand");
                return false;
            }
        } else if (R.matte && !mAlign) {
            return false;
        }
        if (rule === "disc") legalCheck(L, k, F, tM, b, res);
        var span = spanOf(layerItem(L, comp), comp, frameAt(comp, tM), rule === "bg" ? 0.995 : 0.8);
        if (L.parent && parentMoves(L, comp, { a: Math.max(0, L.inPoint), b: Math.min(comp.duration, L.outPoint) - comp.frameDuration })) {
            res.info.push(L.name + ": its parent moves; placed at " + tc(comp, tM) + ", checked over time");
        }
        if (!verifyRuled(comp, L, rule, safe, F, span, res)) return false;
        return { layer: L, span: span };
    }

    // ---- expressions that name a comp which gets copied: the copy still reads the original. Reported, never rewritten.
    var EXPR_GROUPS = ["ADBE Transform Group", "ADBE Effect Parade", "ADBE Text Properties", "ADBE Mask Parade"];
    function walkExpr(g, path, fn, d) {
        if (!g || d > 7) return;
        var n = 0, i, p;
        try { n = g.numProperties; } catch (e) { return; }
        for (i = 1; i <= n; i++) {
            try { p = g.property(i); } catch (e2) { continue; }
            if (!p) continue;
            if (p.propertyType === PropertyType.PROPERTY) { if (hasExpr(p)) fn(p, path + " > " + p.name); }
            else walkExpr(p, path + " > " + p.name, fn, d + 1);
        }
    }
    function compsUnder(comp, out, seen) {
        out.push(comp);
        seen["c" + comp.id] = true;
        for (var i = 1; i <= comp.numLayers; i++) {
            var src = comp.layer(i).source;
            if (src && src instanceof CompItem && !seen["c" + src.id]) compsUnder(src, out, seen);
        }
    }
    // once per run, on the main comp (and its precomps when they are copied too)
    function exprRefs(master, deep) {
        var comps = [], names = [], out = [], c, i, g;
        if (deep) compsUnder(master, comps, {}); else comps.push(master);
        for (c = 0; c < comps.length; c++) names.push(comps[c].name);
        function look(p, path) {
            var ex = String(p.expression);
            for (var n = 0; n < names.length; n++) {
                if (ex.indexOf('comp("' + names[n] + '")') >= 0 || ex.indexOf("comp('" + names[n] + "')") >= 0) {
                    out.push(path + ' reads comp("' + names[n] + '")');
                    return;
                }
            }
        }
        for (c = 0; c < comps.length && out.length < 50; c++) {
            for (i = 1; i <= comps[c].numLayers; i++) {
                var L = comps[c].layer(i);
                for (g = 0; g < EXPR_GROUPS.length; g++) {
                    var grp = null;
                    try { grp = L.property(EXPR_GROUPS[g]); } catch (e) {}
                    if (grp) walkExpr(grp, comps[c].name + " > " + L.name, look, 0);
                }
            }
        }
        return out;
    }

    function isAncestor(A, L) { var p = L.parent, d = 0; while (p && d < 100) { if (p === A) return true; p = p.parent; d++; } return false; }

    function depthOf(L) { var d = 0, p = L.parent; while (p && d < 100) { d++; p = p.parent; } return d; }

    function convertToFormat(master, F, o, idx, res, ref, refs, progress) {
        var safe = formatSafe(F, o.preset, o.margin);
        if (!safe) throw new Error("margin too large for " + F.w + "x" + F.h);
        var vertical = isVertical(F.w, F.h);
        var origW = master.width, origH = master.height;
        var kFrame = minOf([ratio(F.w, origW), ratio(F.h, origH)]);
        if (kFrame === null) throw new Error("the main comp has no valid size");
        var suffix = "_" + F.key;
        var newComp;
        if (o.deep) newComp = deepDuplicate(master, suffix, {}, idx, res.created);
        else { newComp = master.duplicate(); res.created.push(newComp); newComp.name = uniqueName(master.name + suffix, idx); }
        res.comp = newComp;
        newComp.parentFolder = getFolder(OUT_FOLDER);

        var baseK = baseScale(o.scale, origW, origH, F, safe);
        if (!num(baseK) || baseK <= 0) throw new Error("the scale could not be worked out");
        res.head = newComp.name + "  (" + F.w + "x" + F.h + ", scale " + Math.round(baseK * 1000) / 10 + " %)";
        res.info.push("safe area: " + (vertical ? safe.src : safe.name));

        // 1. sort the layers: rules, their own mattes, cameras / lights (not put on the null)
        var ruled = [], skip = {}, cams = [], i, L, rule, kind;
        for (i = 1; i <= newComp.numLayers; i++) {
            L = newComp.layer(i);
            kind = kindOf(L);
            if (kind === "camera" || kind === "light") { cams.push(L); skip["i" + i] = true; continue; }
            if (!o.rules || isMatte(L)) continue;
            rule = ruleOf(L);
            if (!rule) continue;
            if (kind === "null") { res.warn.push(L.name + ": a null named like a " + ruleWord(rule) + ", rule not applied"); continue; }
            var R = { layer: L, rule: rule, matte: null };
            var M = matteOf(L);
            if (M) {
                if (matteUsers(newComp, M).length === 1) { R.matte = M; if (!M.parent) skip["i" + M.index] = true; }
                else res.crit.push(L.name + ": its track matte " + M.name + " is shared with other layers; matte left on the layout null, logo moved by its rule - check the matte by hand");
            }
            ruled.push(R);
            if (!L.parent) skip["i" + i] = true;
        }

        // 2. new size
        newComp.width = F.w;
        newComp.height = F.h;

        // 3. everything else on one null in the centre
        var masterNull = newComp.layers.addNull();
        masterNull.name = NULL_NAME;
        var ntr = masterNull.property("ADBE Transform Group");
        ntr.property("ADBE Anchor Point").setValue([50, 50]);
        ntr.property("ADBE Position").setValue([origW / 2, origH / 2]);
        for (var j = 2; j <= newComp.numLayers; j++) {
            if (j % 10 === 0) progress(F.label + ": layout " + j + " / " + newComp.numLayers);
            var lyr = newComp.layer(j);
            if (lyr.parent !== null || skip["i" + (j - 1)]) continue;
            var wasLocked = lyr.locked;
            try {
                lyr.locked = false;
                lyr.parent = masterNull;
            } catch (e2) {
                res.warn.push(lyr.name + ": could not be put on the layout null, left where it was");
            } finally {
                lyr.locked = wasLocked;
            }
        }
        // Fit inside the safe area: centred on the usable safe area (left of the notch), not on the comp (3.2.2)
        var sb = safe.box, cx = F.w / 2, cy = F.h / 2;
        if (o.scale === "safe") { cx = (sb[0] + (safe.br ? safe.br : sb[2])) / 2; cy = (sb[1] + sb[3]) / 2; }
        ntr.property("ADBE Position").setValue([cx, cy]);
        if (baseK !== 1) ntr.property("ADBE Scale").setValue([baseK * 100, baseK * 100]);

        // 4. rules, parents before children, measured in the new comp
        ruled.sort(function (a, b) { return depthOf(a.layer) - depthOf(b.layer); });
        var applied = { bg: 0, logo: 0, disc: 0 }, logos = [], done;
        for (i = 0; i < ruled.length; i++) {
            progress(F.label + ": rule " + (i + 1) + " / " + ruled.length + "  " + ruled[i].layer.name);
            done = placeRuled(newComp, ruled[i], F, safe, kFrame, ref.t, res, master);
            if (done) { applied[ruled[i].rule]++; if (ruled[i].rule === "logo") logos.push(done); }
        }
        res.head += "  rules ok: " + applied.bg + " bg, " + applied.logo + " logo, " + applied.disc + " disclaimer";

        // 5. two logos visible at the same time end up on the same corner
        for (i = 0; i < logos.length; i++) {
            for (j = i + 1; j < logos.length; j++) {
                var a = -1, b = -1, pi, pj;
                for (pi = 0; pi < logos[i].span.fr.length && a < 0; pi++) {
                    for (pj = 0; pj < logos[j].span.fr.length; pj++) {
                        var aa = Math.max(logos[i].span.fr[pi][0], logos[j].span.fr[pj][0]), bb = Math.min(logos[i].span.fr[pi][1], logos[j].span.fr[pj][1]);
                        if (bb >= aa) { a = timeOf(newComp, aa); b = timeOf(newComp, bb); break; }
                    }
                }
                if (a < 0) continue;
                var tm = (a + b) / 2;
                if (hit(boundsAt(logos[i].layer, tm) || [0, 0, 0, 0], boundsAt(logos[j].layer, tm) || [0, 0, 0, 0])) {
                    res.warn.push("two logos at once: " + logos[i].layer.name + " and " + logos[j].layer.name + " sit on the same corner at " +
                                  tc(newComp, a) + " - " + tc(newComp, b) + ". Hide one there, or rename one so the rule skips it.");
                }
            }
        }
        // 6. what this tool does not convert: say so
        if (refs.length) {
            res.warn.push(refs.length + " expression(s) name a comp that was copied, so this copy still reads the original" +
                          " (left as they are, no find / replace): " + refs.slice(0, 5).join("; ") + (refs.length > 5 ? "; ..." : ""));
        }
        for (i = 0; i < cams.length; i++) {
            res.warn.push(cams[i].name + ": 3D camera / light rig not converted (not on the layout null); 2D layers moved, check the 3D framing");
        }
        if (master.pixelAspect !== 1) res.warn.push("non-square pixels (" + master.pixelAspect + "): sizes were worked out as square pixels, check the result");

        // 7. guide and platform overlay
        if (o.guide) addGuide(newComp, F, safe);
        if (vertical && o.overlay && o.ov.keys.length > 0) {
            try {
                addOverlays(newComp, o.ov);
                if (o.ov.render) res.warn.push("the UI overlay is set to render (Show in render); turn it off before delivery");
            } catch (e3) { res.warn.push("UI overlay: " + e3.toString()); }
        }

        // overlay layers that came with the main comp and would render: guide layers in this copy only (3.2.2)
        var tagged = taggedLayers(newComp);
        for (i = 0; i < tagged.length; i++) {
            var TL = tagged[i];
            if (TL.guideLayer || !TL.enabled) continue;
            if (o.ov.render && vertical && o.overlay) continue;     // ours, added just now on purpose (warned above)
            var tlk = TL.locked;
            try { TL.locked = false; TL.guideLayer = true; } catch (eG) {} finally { TL.locked = tlk; }
            if (TL.guideLayer === true) res.info.push(TL.name + ": overlay layer from the main comp set to guide in this copy (it would have rendered)");
            else res.warn.push(TL.name + ": overlay layer from the main comp would render and could not be set to guide");
        }
        writeMeta(newComp, o.preset, o.margin);

        // 8. text, logo, disclaimer (also inside precomps): every frame where they must be readable, against the
        // same safe area as the guide, and the app buttons on 9:16
        if (o.check) {
            var notChecked = [];
            var items = allTargets(newComp, notChecked);
            var plats = vertical ? platformsFor(o.ov.keys.length ? o.ov.keys : ["tiktok", "reels", "stories", "shorts"]) : [];
            var chk = checkItems(newComp, items, plats, safe,
                                 { exact: true, spanFn: function (it) { return spanOf(it, newComp, measureFrame(it, newComp, ref.t).f); } },
                                 function (n, m, name) { progress(F.label + ": check " + n + " / " + m + "  " + name); });
            if (items.length === 0) res.lines.push("check: no text, logo or disclaimer layers found");
            for (i = 0; i < chk.lines.length; i++) res.lines.push(chk.lines[i]);
            if (chk.bad > 0) res.warn.push(chk.bad + " layer(s) outside the safe area, under the app interface or not visible while readable (see !! below)");
            if (chk.stopped) res.warn.push("the check was stopped with Esc: not everything was checked");
            for (i = 0; i < chk.unmeasured.length; i++) res.crit.push(chk.unmeasured[i] + ": could not be measured, not checked");
            for (i = 0; i < notChecked.length; i++) res.crit.push(notChecked[i]);
        } else {
            res.warn.push("the check was off: nothing was verified for delivery");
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
        c.comment = UI_MARK + " " + VERSION + " | " + (P ? P.key : "safe");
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

    // Removes the overlay layers of this comp only (3.2.2). Source comps are never deleted: a comment mark proves
    // nothing (a user's edited copy can carry it), so the "_UI Overlays" folder is tidied by hand.
    function removeOverlays(comp) {
        var Ls = taggedLayers(comp), i;
        for (i = 0; i < Ls.length; i++) {
            Ls[i].locked = false;
            Ls[i].remove();
        }
        return { layers: Ls.length, kept: Ls.length };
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

    // ---- the check (3.2.2). items: from layerItem / nestedItems. opt.exact: every frame of every readable part
    // (needed for Done); otherwise a sampled preview. A frame with no size or opacity 0 inside a readable part is a
    // failure in exact mode. Returns { lines, bad, stopped, unmeasured: [names] }.
    function checkItems(comp, items, plats, safe, opt, progress) {
        var lines = [], bad = 0, stopped = false, unmeasured = [], i, j, k, P, rr, f, t, r;
        var sx = comp.width / REF_W, sy = comp.height / REF_H;
        for (i = 0; i < items.length; i++) {
            var it = items[i];
            if (escPressed()) { stopped = true; lines.push("-- check stopped with Esc at " + it.name + ": " + (items.length - i) + " item(s) not checked"); break; }
            progress(i + 1, items.length, it.name);
            var span = opt.exact ? opt.spanFn(it) : null, frames = [], readable = {};
            if (span) {
                for (j = 0; j < span.fr.length; j++) for (f = span.fr[j][0]; f <= span.fr[j][1]; f++) { frames.push(f); readable["f" + f] = true; }
                var ex = outsideFrames(it, span);
                for (j = 0; j < ex.length; j++) frames.push(ex[j]);
                frames.sort(function (x, y) { return x - y; });
            } else {
                var st = Math.max(1, Math.round(Math.max(0.25 / comp.frameDuration, (it.lf[1] - it.lf[0]) / 60)));
                for (f = it.lf[0]; f <= it.lf[1]; f += st) { frames.push(f); readable["f" + f] = true; }
            }
            var runs = {}, order = [], measured = 0;
            var mark = function (id, fr) {
                if (!runs[id]) { runs[id] = Runs(); order.push(id); }
                runs[id].add(fr);
            };
            // what is wrong with one box: ids like "safe" or "TikTok · Like"
            var faults = function (r) {
                var out = [], k2, e2, P2, q;
                if (safe && outsideSafe(r, safe)) out.push("safe");
                for (k2 = 0; k2 < plats.length; k2++) {
                    P2 = plats[k2];
                    for (e2 = 0; e2 < P2.els.length; e2++) {
                        if (P2.els[e2][0] === "Status bar" || P2.els[e2][3] === "note") continue;
                        q = P2.els[e2][2];
                        if (hit(r, [q[0] * sx, q[1] * sy, q[2] * sx, q[3] * sy])) out.push(P2.name + DOT + P2.els[e2][0]);
                    }
                }
                return out;
            };
            var still = null;              // a still layer: one frame stands for every frame (same box, same opacity)
            if (it.still) { r = it.box(timeOf(comp, it.lf[0])); still = { vis: validBox(r) && it.op(timeOf(comp, it.lf[0])) > 0 }; still.ids = still.vis ? faults(r) : []; }
            for (j = 0; j < frames.length; j++) {
                f = frames[j];
                var isR = !!readable["f" + f], pre = isR ? "R" : "E", vis, ids;
                if (still) { vis = still.vis; ids = still.ids; }
                else { t = timeOf(comp, f); r = it.box(t); vis = validBox(r) && it.op(t) > 0; ids = vis ? faults(r) : []; }
                if (!vis) { if (isR && opt.exact && it.must) mark("Rgone", f); continue; }
                if (isR) measured++;
                for (k = 0; k < ids.length; k++) mark(pre + ids[k], f);
            }
            var R = [], E = [];
            for (j = 0; j < order.length; j++) (order[j].charAt(0) === "R" ? R : E).push(order[j]);
            if (measured === 0) { unmeasured.push(it.name); R.push("Rnone"); }
            lines.push((R.length ? "!!   " : "OK   ") + it.name + it.note + (opt.exact ? "" : "  (sampled preview)"));
            if (R.length) bad++;
            for (j = 0; j < R.length; j++) {
                var w = R[j].substring(1), when = runs[R[j]] ? "  " + runsText(comp, runs[R[j]].list) : "";
                lines.push("       " + (w === "safe" ? "outside the safe area (" + safe.name + ")" : w === "gone" ? "not visible (no size or opacity 0)" :
                           w === "none" ? "could not be measured in any frame where it must be readable" : "under " + w + " (app interface only)") + when);
            }
            for (j = 0; j < E.length; j++) {
                var w2 = E[j].substring(1);
                lines.push("       entry / exit, left as animated: " + (w2 === "safe" ? "outside the safe area" : "under " + w2) + "  about " + runsText(comp, runs[E[j]].list));
            }
        }
        return { lines: lines, bad: bad, stopped: stopped, unmeasured: unmeasured };
    }

    // layers inside precomps, seen in the comp's time and pixels (3.2.2). P: a precomp layer of `comp`.
    // toOuterT(tc) / toOuterPt(pt, tOuter): maps from P's comp to the checked comp; fromOuterT(tOuter) the other way.
    function nestedItems(comp, P, depth, fromOuterT, toOuterT, toOuterPt, parentOp, path, out, notChecked) {
        var src = P.source, i, IL;
        if (depth > 3) { notChecked.push(path + P.name + ": nested more than 3 precomps deep, not checked"); return; }
        var tr = false;
        try { tr = P.timeRemapEnabled === true; } catch (e) {}
        var stretch = 100;
        try { stretch = num(P.stretch) && P.stretch !== 0 ? P.stretch : 100; } catch (e1) {}
        var collapse = false;
        try { collapse = P.collapseTransformation === true; } catch (e2) {}
        function inT(tO) { return (fromOuterT(tO) - P.startTime) * 100 / stretch; }        // time inside the precomp
        function outT(ti) { return toOuterT(P.startTime + ti * stretch / 100); }           // precomp time -> checked comp
        function pOp(tO) {
            var tc = fromOuterT(tO);
            if (tc < P.inPoint - 1e-6 || tc >= P.outPoint - 1e-6 || !P.enabled) return 0;
            return parentOp(tO) * opacityAt(P, tc) / 100;
        }
        function pt(p, tO) { return toOuterPt(toComp(P, p, fromOuterT(tO)), tO); }
        for (i = 1; i <= src.numLayers; i++) {
            IL = src.layer(i);
            if (IL.guideLayer || !IL.enabled || IL.nullLayer || isMatte(IL) || String(IL.comment).indexOf(TAG) === 0) continue;
            var isPre = false;
            try { isPre = IL.source && IL.source instanceof CompItem; } catch (e3) {}
            var r = ruleOf(IL), kind = kindOf(IL);
            var want = kind === "text" || r === "logo" || r === "disc";
            if (!want && !isPre) continue;
            if (tr) { notChecked.push(path + P.name + " > " + IL.name + ": the precomp uses Time Remapping, not checked"); continue; }
            (function (IL) {
                var a = Math.max(outT(Math.max(0, IL.inPoint)), outT(0)), b = Math.min(outT(Math.min(src.duration, IL.outPoint)), toOuterT(P.outPoint));
                a = Math.max(a, toOuterT(P.inPoint)); b = Math.min(b, comp.duration);
                var lf = [Math.ceil(a / comp.frameDuration - 1e-6), Math.ceil(b / comp.frameDuration - 1e-6) - 1];
                if (lf[1] < lf[0]) return;
                function op(tO) { var ti = inT(tO); if (ti < IL.inPoint - 1e-6 || ti >= IL.outPoint - 1e-6) return 0; return pOp(tO) * opacityAt(IL, ti) / 100; }
                if (isPre && !want) {
                    nestedItems(comp, IL, depth + 1, inT, outT, function (p, tO) { return pt(p, tO); }, op, path + P.name + " > ", out, notChecked);
                    return;
                }
                out.push({ name: path + P.name + " > " + IL.name, layer: null, lf: lf, must: r === "logo" || r === "disc",
                    note: (IL.threeDLayer || P.threeDLayer ? " (3D, checked as 2D)" : "") + "  [inside precomp]",
                    op: op,
                    box: function (tO) {
                        var b0 = boundsAt(IL, inT(tO));
                        if (!validBox(b0)) return null;
                        if (!collapse) b0 = [Math.max(0, b0[0]), Math.max(0, b0[1]), Math.min(src.width, b0[2]), Math.min(src.height, b0[3])];
                        if (!validBox(b0)) return null;
                        var c = [pt([b0[0], b0[1]], tO), pt([b0[2], b0[1]], tO), pt([b0[0], b0[3]], tO), pt([b0[2], b0[3]], tO)];
                        return [Math.min(c[0][0], c[1][0], c[2][0], c[3][0]), Math.min(c[0][1], c[1][1], c[2][1], c[3][1]),
                                Math.max(c[0][0], c[1][0], c[2][0], c[3][0]), Math.max(c[0][1], c[1][1], c[2][1], c[3][1])];
                    },
                    marks: function () { return readMarkers(IL, comp, outT, lf); } });
            })(IL);
        }
    }
    // every check target of an output comp: its own text / logo / legal layers and those inside its precomps
    function allTargets(comp, notChecked) {
        var items = [], i, L, ts = checkTargets(comp);
        for (i = 0; i < ts.length; i++) items.push(layerItem(ts[i], comp));
        function id(t) { return t; }
        for (i = 1; i <= comp.numLayers; i++) {
            L = comp.layer(i);
            var isPre = false;
            try { isPre = L.source && L.source instanceof CompItem; } catch (e) {}
            if (!isPre || L.guideLayer || !L.enabled || isMatte(L) || String(L.comment).indexOf(TAG) === 0) continue;
            nestedItems(comp, L, 1, id, id, function (p) { return p; }, function () { return 1 * 100 / 100; }, "", items, notChecked);
        }
        return items;
    }

    // ---- safe area remembered on each output comp, so the Safe Zones tab checks the same geometry (3.2.2)
    var META = "SocialFormatsPro:";
    function writeMeta(comp, preset, margin) {
        var old = "", keep = [], i, ls;
        try { old = String(comp.comment || ""); } catch (e) {}
        ls = old.split(/\r\n|\r|\n/);
        for (i = 0; i < ls.length; i++) if (ls[i].indexOf(META) !== 0 && !(ls.length === 1 && ls[i] === "")) keep.push(ls[i]);
        keep.push(META + " preset=" + preset + "; margin=" + margin + "; v" + VERSION);
        comp.comment = keep.join("\n");
    }
    function readMeta(comp) {
        var ls = [], i, m;
        try { ls = String(comp.comment || "").split(/\r\n|\r|\n/); } catch (e) {}
        for (i = ls.length - 1; i >= 0; i--) {
            m = /^SocialFormatsPro: preset=([a-z0-9]+); margin=([0-9.]+)/.exec(ls[i]);
            if (m) return { preset: m[1], margin: parseFloat(m[2]) };
        }
        return null;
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
    var presetNames = [], presetTips = [];
    for (var pi = 0; pi < PRESETS.length; pi++) { presetNames.push(PRESETS[pi].name); presetTips.push(PRESETS[pi].src); }
    var ddSafe = gSa.add("dropdownlist", undefined, presetNames);
    ddSafe.selection = 0;
    ddSafe.alignment = ["fill", "center"];
    ddSafe.helpTip = presetTips.join("\n") + "\nThe red guide, the placement and the check use the same area.";
    var gMa = tF.add("group");
    gMa.add("statictext", undefined, "Other formats: margin");
    var etMargin = gMa.add("edittext", undefined, String(MARGIN_PX));
    etMargin.characters = 4;
    gMa.add("statictext", undefined, "px at 1080 (scales with the short side)");
    var stRef = tF.add("statictext", undefined, "Reference frame: comp marker LAYOUT, else the current time.");
    stRef.helpTip = "Logo, legal and bg are measured at this frame. A layer marker READ (with a duration) sets where a layer must be readable.";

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
    var chkRQ = pO.add("checkbox", undefined, "Add Done comps to the Render Queue (guides off)");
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
        var mg = parseFloat(etMargin.text);
        if (!num(mg) || mg < 0 || mg > 400) mg = MARGIN_PX;
        etMargin.text = String(mg);
        return { scale: SCALE_KEYS[ddScale.selection.index], preset: PRESETS[ddSafe.selection ? ddSafe.selection.index : 0].key, margin: mg,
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

    // a failed format: remove only the comps this format created (newest first), never the main comp
    function cleanFailed(res, master) {
        var gone = 0, kept = [], i, c;
        for (i = res.created.length - 1; i >= 0; i--) {
            c = res.created[i];
            if (!c || c === master) continue;
            var nm = "?";
            try { nm = c.name; } catch (eN) {}
            try { c.remove(); gone++; } catch (eR) { kept.push(nm); }
        }
        res.comp = null;
        if (gone) res.info.push(gone + " half-made comp(s) of this format removed");
        if (kept.length) res.warn.push("could not remove: " + kept.join(", ") + " (left in the project, delete by hand)");
    }

    // Render Queue: the item is added unticked, Guide Layers = All Off is set and read back, and only then the
    // item is ticked. Each step is reported as it really went.
    function addToRQ(res) {
        var it = null, off = false, set = false, nm = res.comp ? res.comp.name : "?";
        try { it = app.project.renderQueue.items.add(res.comp); }
        catch (e) { res.warn.push("could not be added to the Render Queue"); return false; }
        try { it.render = false; off = (it.render === false); } catch (e0) {}
        if (!off) {                       // 3.2.2: nothing else happens until the item is confirmed off
            var gone = false;
            try { it.remove(); gone = true; } catch (eR) {}
            if (gone) res.warn.push("Render Queue: the item could not be confirmed as unticked (Render off), so it was removed again");
            else res.warn.push("Render Queue: " + nm + " is in the queue and could NOT be confirmed as unticked or removed - delete it by hand before rendering");
            return false;
        }
        try {
            it.setSetting("Guide Layers", "All Off");
            var g = null;
            try { g = it.getSettings(GetSettingsFormat.STRING)["Guide Layers"]; } catch (eG) {}
            if (g === null || g === undefined) { try { g = it.getSetting("Guide Layers"); } catch (eG2) {} }
            set = (String(g) === "All Off");
        } catch (e2) {}
        if (set) {
            try { it.render = true; } catch (e4) {}
            var on = false;
            try { on = (it.render === true); } catch (e5) {}
            if (on) { res.info.push("added to the Render Queue (Guide Layers: All Off, confirmed)"); return true; }
            res.warn.push("Render Queue: " + nm + " is in the queue with Guide Layers All Off, but it could not be ticked to render");
            return false;
        }
        var removed = false;
        try { it.remove(); removed = true; } catch (e3) {}
        if (removed) res.warn.push("Render Queue: Guide Layers = All Off could not be confirmed, so the item was removed again");
        else res.warn.push("Render Queue: Guide Layers = All Off could not be confirmed and the item could not be removed: " + nm +
                           " is still in the queue, " + (off ? "unticked (Render off, confirmed)" : "and it could NOT be confirmed that it is off - untick or delete it by hand"));
        return false;
    }

    function runFormats(list) {
        var master = activeComp();
        if (!master) { alert(TOOL + ": select the main comp in the Project panel, or open it in the viewer."); return; }
        var o = fmtOpts();
        var ref = refTime(master);
        var refs = exprRefs(master, o.deep);
        var results = [], idx = nameIndex(), stopped = false, i;
        var pr = Progress("formats");
        app.beginUndoGroup(TOOL + ": formats");
        try {
            for (i = 0; i < list.length; i++) {
                if (escPressed()) { stopped = true; break; }
                pr.set(list[i].label + ": copying " + master.name);
                var res = { label: list[i].label, comp: null, created: [], head: list[i].label, crit: [], warn: [], info: [], lines: [], failed: null };
                try {
                    convertToFormat(master, list[i], o, idx, res, ref, refs, function (txt) { pr.set(txt); });
                } catch (err) {
                    res.failed = err.toString() + (err.line ? " (line " + err.line + ")" : "");
                    cleanFailed(res, master);
                }
                res.status = res.failed ? "Failed" : ((res.crit.length || res.warn.length) ? "Needs check" : "Done");
                if (o.rq) {
                    if (res.status === "Done") { if (!addToRQ(res)) res.status = "Needs check"; }
                    else res.info.push("not added to the Render Queue (" + res.status + ")");
                }
                results.push(res);
            }
        } finally {
            app.endUndoGroup();
            pr.close();
        }
        var cnt = { "Done": 0, "Needs check": 0, "Failed": 0 }, rep = [];
        rep.push("Reference frame: " + tc(master, ref.t) + " (" + ref.how + ")");
        for (i = 0; i < results.length; i++) {
            var r = results[i], j;
            cnt[r.status]++;
            rep.push("");
            rep.push("[" + r.status + "]  " + r.head);
            if (r.failed) rep.push("   FAILED: " + r.failed);
            for (j = 0; j < r.crit.length; j++) rep.push("   NOT CONFIRMED: " + r.crit[j]);
            for (j = 0; j < r.warn.length; j++) rep.push("   check: " + r.warn[j]);
            for (j = 0; j < r.info.length; j++) rep.push("   info: " + r.info[j]);
            for (j = 0; j < r.lines.length; j++) rep.push("   " + r.lines[j]);
        }
        if (stopped) rep.push("", "Stopped with Esc after " + results.length + " format(s).");
        var head = results.length + " format(s): " + cnt["Done"] + " done, " + cnt["Needs check"] + " need a check, " + cnt["Failed"] + " failed. " +
                   "In " + OUT_FOLDER + ". OK = inside, !! = check it. One undo: Edit > Undo.";
        showReport(cnt["Done"] === results.length && !stopped ? "done" : "needs a check", head, rep);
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
        if (n.layers === 0) alert(TOOL + ": no overlay found in this comp.");
    };

    btnCheck.onClick = function () {
        var comp = needComp(); if (!comp) return;
        var o = ovOpts();
        if (comp.selectedLayers.length === 0) { alert(TOOL + ": select the layers to check (titles, logo, subtitles...)."); return; }
        if (o.keys.length === 0) { alert(TOOL + ": tick at least one platform."); return; }
        // same safe area as the Formats tab: the preset stored on this comp, else the one chosen there (3.2.2)
        var meta = readMeta(comp), fo = fmtOpts(), how;
        var safe = meta ? formatSafe({ w: comp.width, h: comp.height }, meta.preset, meta.margin) : formatSafe({ w: comp.width, h: comp.height }, fo.preset, fo.margin);
        how = meta ? "stored on this comp by Formats" : "chosen in the Formats tab (this comp has no stored preset)";
        var pr = Progress("check"), lines;
        try {
            var its = [];
            for (var si = 0; si < comp.selectedLayers.length; si++) {
                var SL = comp.selectedLayers[si];
                if (String(SL.comment).indexOf(TAG) === 0) continue;
                its.push(layerItem(SL, comp));
            }
            var cr = checkItems(comp, its, platformsFor(o.keys), safe, { exact: false }, function (i, n, name) { pr.set(i + " / " + n + "  " + name); });
            lines = ["Safe area: " + (safe ? safe.name : "none") + " (" + how + ")",
                     "Lines 'under <app>' compare with the app interface only; they are not an approval of the preset.", ""].concat(cr.lines);
        } catch (e) {
            pr.close();
            alert(TOOL + " error: " + e.toString() + (e.line ? " (line " + e.line + ")" : ""));
            return;
        }
        pr.close();
        showReport("check", "OK = inside the safe area and clear of the apps (sampled preview).  !! = check it (timecode).", lines);
    };

    win.onResizing = win.onResize = function () { this.layout.resize(); };
    if (win instanceof Window) { win.center(); win.show(); } else { win.layout.layout(true); }
})(this);
