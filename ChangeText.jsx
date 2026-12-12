//@target aftereffects
/*
    Change Text  v2.1  ·  After Effects panel by Panos Lambrakis (panlamb.github.io/portfolio)

    Changes font and text properties on many text layers at once. Only the ticked properties change.
    Guide: ChangeText_GUIDE.txt (next to this file).

    Free to use in personal and commercial projects. Please don't resell or re-upload it;
    link to panlamb.github.io/portfolio/tools/ instead.
*/
(function (thisObj) {
    var SCRIPT_NAME = "Change Text";
    var VERSION = "2.1";

    // ------------------------------------------------------------ helpers

    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
    function num(s) { var v = parseFloat(String(s).replace(",", ".")); return isNaN(v) ? null : v; }

    function hexToRgb(h) {
        h = trim(h).replace(/^#/, "");
        if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
        if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
        return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255];
    }

    function rgbToHex(c) {
        function p(v) { var s = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).toUpperCase(); return s.length < 2 ? "0" + s : s; }
        return "#" + p(c[0]) + p(c[1]) + p(c[2]);
    }

    function pickColor(et) {
        var cur = hexToRgb(et.text) || [1, 1, 1];
        var hex = Math.round(cur[0] * 255) * 65536 + Math.round(cur[1] * 255) * 256 + Math.round(cur[2] * 255);
        var r = $.colorPicker(hex);
        if (r >= 0) et.text = rgbToHex([((r >> 16) & 255) / 255, ((r >> 8) & 255) / 255, (r & 255) / 255]);
    }

    var JUST = [
        ["Left", "LEFT_JUSTIFY"], ["Centre", "CENTER_JUSTIFY"], ["Right", "RIGHT_JUSTIFY"],
        ["Justify, last line left", "FULL_JUSTIFY_LASTLINE_LEFT"], ["Justify, last line centre", "FULL_JUSTIFY_LASTLINE_CENTER"],
        ["Justify, last line right", "FULL_JUSTIFY_LASTLINE_RIGHT"], ["Justify all", "FULL_JUSTIFY_LASTLINE_FULL"]
    ];

    // ------------------------------------------------------------ UI

    var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", SCRIPT_NAME + "  v" + VERSION, undefined, { resizeable: true });
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 6;
    win.margins = 8;

    var pScope = win.add("panel", undefined, "Apply to");
    pScope.alignChildren = "left";
    pScope.margins = [10, 14, 10, 8];
    var rbSel = pScope.add("radiobutton", undefined, "Selected text layers");
    var rbComp = pScope.add("radiobutton", undefined, "All text layers in the comp");
    var rbProj = pScope.add("radiobutton", undefined, "All, in the comps selected in the Project");
    rbSel.value = true;
    var cbNested = pScope.add("checkbox", undefined, "and inside precomps");
    var cbKeys = pScope.add("checkbox", undefined, "also on Source Text keyframes");
    cbKeys.value = true;

    var pProps = win.add("panel", undefined, "What changes (only ticked rows)");
    pProps.alignChildren = ["fill", "top"];
    pProps.margins = [10, 14, 10, 8];
    pProps.spacing = 4;

    function row(label) {
        var g = pProps.add("group");
        g.orientation = "row";
        g.alignChildren = ["left", "center"];
        g.spacing = 4;
        var cb = g.add("checkbox", undefined, label);
        cb.preferredSize.width = 120;
        return { g: g, cb: cb };
    }
    function field(r, txt, chars) {
        var e = r.g.add("edittext", undefined, txt);
        e.characters = chars || 6;
        e.onChanging = function () { r.cb.value = true; }; 
        return e;
    }

    var rFont = row("Font");
    var etFont = field(rFont, "", 18);
    etFont.helpTip = "PostScript name, e.g. Arial-BoldMT";
    var btList = rFont.g.add("button", undefined, "List…");
    btList.preferredSize.width = 56;

    var rSize = row("Size (px)");
    var etSize = field(rSize, "", 6);

    var rFill = row("Fill colour");
    var etFill = field(rFill, "#FFFFFF", 8);
    var btFill = rFill.g.add("button", undefined, "…");
    btFill.preferredSize.width = 26;
    btFill.onClick = function () { pickColor(etFill); rFill.cb.value = true; };

    var rStroke = row("Stroke");
    var ddStroke = rStroke.g.add("dropdownlist", undefined, ["None", "With stroke"]);
    ddStroke.selection = 0;
    ddStroke.onChange = function () { rStroke.cb.value = true; };
    var etStroke = field(rStroke, "#000000", 8);
    var btStroke = rStroke.g.add("button", undefined, "…");
    btStroke.preferredSize.width = 26;
    btStroke.onClick = function () { pickColor(etStroke); rStroke.cb.value = true; };
    rStroke.g.add("statictext", undefined, "width");
    var etStrokeW = field(rStroke, "2", 4);
    var cbOver = rStroke.g.add("checkbox", undefined, "over fill");
    cbOver.onClick = function () { rStroke.cb.value = true; };

    var rTrack = row("Tracking");
    var etTrack = field(rTrack, "0", 6);

    var rLead = row("Leading");
    var etLead = field(rLead, "", 6);
    var cbAutoLead = rLead.g.add("checkbox", undefined, "auto");
    cbAutoLead.onClick = function () { rLead.cb.value = true; };

    var rJust = row("Alignment");
    var ddJust = rJust.g.add("dropdownlist", undefined, (function () { var a = []; for (var i = 0; i < JUST.length; i++) a.push(JUST[i][0]); return a; })());
    ddJust.selection = 0;
    ddJust.onChange = function () { rJust.cb.value = true; };

    var rScale = row("Scale H / V (%)");
    var etHS = field(rScale, "100", 4);
    var etVS = field(rScale, "100", 4);

    var rBase = row("Baseline shift");
    var etBase = field(rBase, "0", 6);

    var rCaps = row("Caps");
    var ddCaps = rCaps.g.add("dropdownlist", undefined, ["Normal", "ALL CAPS", "Small Caps"]);
    ddCaps.selection = 0;
    ddCaps.onChange = function () { rCaps.cb.value = true; };

    var rFaux = row("Faux");
    var cbFB = rFaux.g.add("checkbox", undefined, "Bold");
    var cbFI = rFaux.g.add("checkbox", undefined, "Italic");
    cbFB.onClick = cbFI.onClick = function () { rFaux.cb.value = true; };

    var gBtn = win.add("group");
    gBtn.orientation = "row";
    gBtn.alignChildren = ["fill", "center"];
    var btPick = gBtn.add("button", undefined, "Pick from selected");
    var btNone = gBtn.add("button", undefined, "Untick all");
    var btApply = win.add("button", undefined, "Apply");
    btApply.preferredSize.height = 30;

    var allRows = [rFont, rSize, rFill, rStroke, rTrack, rLead, rJust, rScale, rBase, rCaps, rFaux];
    btNone.onClick = function () { for (var i = 0; i < allRows.length; i++) allRows[i].cb.value = false; };

    btList.onClick = function () {
        var fonts = [];
        try {
            var groups = app.fonts.allFonts;
            for (var i = 0; i < groups.length; i++) {
                for (var j = 0; j < groups[i].length; j++) {
                    var f = groups[i][j];
                    fonts.push({ label: f.familyName + " " + f.styleName, ps: f.postScriptName });
                }
            }
        } catch (e) { fonts = []; }
        if (!fonts.length) {
            alert("The font list needs After Effects 2024 or newer.\n\n" +
                  "Instead: select a text layer that uses the font and press \"Pick from selected\",\n" +
                  "or type the PostScript name (e.g. Arial-BoldMT).", SCRIPT_NAME);
            return;
        }
        fonts.sort(function (a, b) { return a.label < b.label ? -1 : (a.label > b.label ? 1 : 0); });
        var d = new Window("dialog", "Fonts");
        d.alignChildren = "fill";
        var s = d.add("edittext", undefined, "");
        s.characters = 40;
        s.helpTip = "search";
        var lb = d.add("listbox", undefined, []);
        lb.preferredSize = [360, 320];
        function fill() {
            lb.removeAll();
            var q = trim(s.text).toLowerCase(), n = 0;
            for (var k = 0; k < fonts.length && n < 400; k++) {
                if (q === "" || fonts[k].label.toLowerCase().indexOf(q) >= 0) {
                    var it = lb.add("item", fonts[k].label);
                    it.ps = fonts[k].ps;
                    n++;
                }
            }
        }
        s.onChanging = fill;
        fill();
        var bg = d.add("group");
        bg.alignment = "right";
        bg.add("button", undefined, "Cancel", { name: "cancel" });
        var ok = bg.add("button", undefined, "OK", { name: "ok" });
        lb.onDoubleClick = function () { d.close(1); };
        if (d.show() === 1 && lb.selection) {
            etFont.text = lb.selection.ps;
            rFont.cb.value = true;
        }
    };

    function collectTextLayers() {
        var out = [], seen = {}, visited = {};
        function addLayer(L) {
            var key = L.containingComp.id + ":" + L.index;
            if (!seen[key]) { seen[key] = true; out.push(L); }
        }
        function walkComp(comp) {
            if (visited[comp.id]) return;
            visited[comp.id] = true;
            for (var i = 1; i <= comp.numLayers; i++) {
                var L = comp.layer(i);
                if (L instanceof TextLayer) addLayer(L);
                else if (cbNested.value && L.source instanceof CompItem) walkComp(L.source);
            }
        }
        var comp = app.project.activeItem;
        if (rbProj.value) {
            var sel = app.project.selection;
            for (var p = 0; p < sel.length; p++) if (sel[p] instanceof CompItem) walkComp(sel[p]);
            return { layers: out, err: out.length ? "" : "Select comps in the Project panel." };
        }
        if (!(comp instanceof CompItem)) return { layers: [], err: "Open a comp in the viewer." };
        if (rbComp.value) { walkComp(comp); return { layers: out, err: out.length ? "" : "The comp has no text layers." }; }
        var sl = comp.selectedLayers;
        for (var k = 0; k < sl.length; k++) {
            if (sl[k] instanceof TextLayer) addLayer(sl[k]);
            else if (cbNested.value && sl[k].source instanceof CompItem) walkComp(sl[k].source);
        }
        return { layers: out, err: out.length ? "" : "Select text layers (or precomps with \"and inside precomps\" ticked)." };
    }

    function readOptions() {
        var o = {}, bad = [];
        if (rFont.cb.value) { o.font = trim(etFont.text); if (!o.font) bad.push("font"); }
        if (rSize.cb.value) { o.size = num(etSize.text); if (!(o.size > 0)) bad.push("size"); }
        if (rFill.cb.value) { o.fill = hexToRgb(etFill.text); if (!o.fill) bad.push("fill colour (e.g. #FFCC00)"); }
        if (rStroke.cb.value) {
            o.stroke = ddStroke.selection.index === 1;
            if (o.stroke) {
                o.strokeColor = hexToRgb(etStroke.text); if (!o.strokeColor) bad.push("stroke colour");
                o.strokeWidth = num(etStrokeW.text); if (!(o.strokeWidth >= 0)) bad.push("stroke width");
                o.strokeOver = cbOver.value;
            }
        }
        if (rTrack.cb.value) { o.tracking = num(etTrack.text); if (o.tracking === null) bad.push("tracking"); }
        if (rLead.cb.value) {
            o.autoLeading = cbAutoLead.value;
            if (!o.autoLeading) { o.leading = num(etLead.text); if (!(o.leading > 0)) bad.push("leading"); }
        }
        if (rJust.cb.value) o.just = ParagraphJustification[JUST[ddJust.selection.index][1]];
        if (rScale.cb.value) {
            o.hs = num(etHS.text); o.vs = num(etVS.text);
            if (!(o.hs > 0) || !(o.vs > 0)) bad.push("scale");
        }
        if (rBase.cb.value) { o.baseline = num(etBase.text); if (o.baseline === null) bad.push("baseline shift"); }
        if (rCaps.cb.value) o.caps = ddCaps.selection.index;
        if (rFaux.cb.value) { o.fauxBold = cbFB.value; o.fauxItalic = cbFI.value; }
        o.bad = bad;
        return o;
    }

    function fontInstalled(ps) {
        try {
            var list = app.fonts.getFontsByPostScriptName(ps);
            for (var i = 0; i < list.length; i++) if (!list[i].isSubstitute) return true;
            return false;
        } catch (e) { return true; }
    }

    function applyTo(td, o, fails) {
        function tryset(name, fn) { try { fn(); } catch (e) { fails[name] = true; } }
        if (o.font !== undefined) tryset("font", function () { td.font = o.font; });
        if (o.size !== undefined) tryset("size", function () { td.fontSize = o.size; });
        if (o.fill !== undefined) tryset("fill", function () { td.applyFill = true; td.fillColor = o.fill; });
        if (o.stroke !== undefined) tryset("stroke", function () {
            td.applyStroke = o.stroke;
            if (o.stroke) { td.strokeColor = o.strokeColor; td.strokeWidth = o.strokeWidth; td.strokeOverFill = o.strokeOver; }
        });
        if (o.tracking !== undefined) tryset("tracking", function () { td.tracking = o.tracking; });
        if (o.autoLeading !== undefined) tryset("leading", function () {
            td.autoLeading = o.autoLeading;
            if (!o.autoLeading) td.leading = o.leading;
        });
        if (o.just !== undefined) tryset("alignment", function () { td.justification = o.just; });
        if (o.hs !== undefined) tryset("scale", function () { td.horizontalScale = o.hs / 100; td.verticalScale = o.vs / 100; });
        if (o.baseline !== undefined) tryset("baseline shift", function () { td.baselineShift = o.baseline; });
        if (o.caps !== undefined) tryset("caps (needs AE 2024+)", function () {
            td.fontCapsOption = [FontCapsOption.FONT_NORMAL_CAPS, FontCapsOption.FONT_ALL_CAPS, FontCapsOption.FONT_SMALL_CAPS][o.caps];
        });
        if (o.fauxBold !== undefined) tryset("faux bold/italic (needs AE 2024+)", function () { td.fauxBold = o.fauxBold; td.fauxItalic = o.fauxItalic; });
    }

    btApply.onClick = function () {
        if (!app.project) { alert("No project is open.", SCRIPT_NAME); return; }
        var o = readOptions();
        if (o.bad.length) { alert("Check: " + o.bad.join(", "), SCRIPT_NAME); return; }
        var any = false;
        for (var i = 0; i < allRows.length; i++) if (allRows[i].cb.value) any = true;
        if (!any) { alert("You have not ticked anything to change.", SCRIPT_NAME); return; }
        if (o.font !== undefined && !fontInstalled(o.font)) {
            alert("Font '" + o.font + "' was not found. Nothing was changed.\n\nCheck the PostScript name, or use \"List…\".", SCRIPT_NAME);
            return;
        }
        var c = collectTextLayers();
        if (c.err) { alert(c.err, SCRIPT_NAME); return; }

        var fails = {}, missingFont = 0, changed = 0, skipped = 0, errs = [];
        var prog = null, bar = null;
        if (c.layers.length > 20) {
            prog = new Window("palette", SCRIPT_NAME);
            prog.add("statictext", undefined, c.layers.length + " text layers…");
            bar = prog.add("progressbar", undefined, 0, c.layers.length);
            bar.preferredSize.width = 260;
            prog.show();
        }
        app.beginUndoGroup(SCRIPT_NAME);
        try {
            for (var k = 0; k < c.layers.length; k++) {
                var L = c.layers[k];
                if (prog) { bar.value = k + 1; prog.update(); }
                if (!cbKeys.value && L.property("ADBE Text Properties").property("ADBE Text Document").numKeys > 0) { skipped++; continue; }
                var lk = L.locked;
                try {
                    L.locked = false;
                    var st = L.property("ADBE Text Properties").property("ADBE Text Document");
                    if (cbKeys.value && st.numKeys > 0) {
                        for (var q = 1; q <= st.numKeys; q++) {
                            var tdk = st.keyValue(q);
                            applyTo(tdk, o, fails);
                            st.setValueAtKey(q, tdk);
                        }
                    } else {
                        var td = st.value;
                        applyTo(td, o, fails);
                        st.setValue(td);
                    }
                    if (o.font !== undefined && st.value.font !== o.font) missingFont++;
                    changed++;
                } catch (e) {
                    errs.push(L.name + ": " + e.message);
                }
                L.locked = lk;
            }
        } finally {
            app.endUndoGroup();
            if (prog) prog.close();
        }
        var msg = changed + " text layers changed.";
        if (skipped) msg += "\n\n" + skipped + " layers with Source Text keyframes were not changed (the keyframes box is off).";
        if (missingFont) msg += "\n\nFont '" + o.font + "' was not found in " + missingFont + " layers: After Effects substituted another one. Check the PostScript name.";
        var fl = []; for (var f in fails) if (fails.hasOwnProperty(f)) fl.push(f);
        if (fl.length) msg += "\n\nNot changed (this After Effects version does not allow it from a script): " + fl.join(", ");
        if (errs.length) msg += "\n\nErrors:\n- " + errs.slice(0, 15).join("\n- ");
        alert(msg, SCRIPT_NAME);
    };

    btPick.onClick = function () {
        var comp = app.project.activeItem;
        var L = null;
        if (comp instanceof CompItem) {
            var sl = comp.selectedLayers;
            for (var i = 0; i < sl.length; i++) if (sl[i] instanceof TextLayer) { L = sl[i]; break; }
        }
        if (!L) { alert("Select a text layer in the comp.", SCRIPT_NAME); return; }
        var td = L.property("ADBE Text Properties").property("ADBE Text Document").value;
        function g(fn, d) { try { return fn(); } catch (e) { return d; } }
        var ticks = [];
        for (var t = 0; t < allRows.length; t++) ticks.push(allRows[t].cb.value);
        etFont.text = g(function () { return td.font; }, "");
        etSize.text = String(Math.round(g(function () { return td.fontSize; }, 0) * 100) / 100);
        if (g(function () { return td.applyFill; }, false)) etFill.text = rgbToHex(td.fillColor);
        var hasStroke = g(function () { return td.applyStroke; }, false);
        ddStroke.selection = hasStroke ? 1 : 0;
        if (hasStroke) {
            etStroke.text = rgbToHex(td.strokeColor);
            etStrokeW.text = String(g(function () { return td.strokeWidth; }, 0));
            cbOver.value = g(function () { return td.strokeOverFill; }, false);
        }
        etTrack.text = String(g(function () { return td.tracking; }, 0));
        cbAutoLead.value = g(function () { return td.autoLeading; }, true);
        etLead.text = String(Math.round(g(function () { return td.leading; }, 0) * 100) / 100);
        var j = g(function () { return td.justification; }, null);
        for (var k = 0; k < JUST.length; k++) if (j === ParagraphJustification[JUST[k][1]]) ddJust.selection = k;
        etHS.text = String(Math.round(g(function () { return td.horizontalScale; }, 1) * 100));
        etVS.text = String(Math.round(g(function () { return td.verticalScale; }, 1) * 100));
        etBase.text = String(g(function () { return td.baselineShift; }, 0));
        var caps = g(function () { return td.fontCapsOption; }, null);
        if (caps !== null) {
            try {
                ddCaps.selection = caps === FontCapsOption.FONT_ALL_CAPS ? 1 : (caps === FontCapsOption.FONT_SMALL_CAPS ? 2 : 0);
            } catch (e) {}
        } else {
            ddCaps.selection = g(function () { return td.allCaps; }, false) ? 1 : (g(function () { return td.smallCaps; }, false) ? 2 : 0);
        }
        cbFB.value = g(function () { return td.fauxBold; }, false);
        cbFI.value = g(function () { return td.fauxItalic; }, false);

        for (var u = 0; u < allRows.length; u++) allRows[u].cb.value = ticks[u];
    };

    win.layout.layout(true);
    win.onResizing = win.onResize = function () { this.layout.resize(); };
    if (win instanceof Window) { win.center(); win.show(); }
})(this);
