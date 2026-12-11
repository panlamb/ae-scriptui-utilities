// MaterialOrganizer v1.2 · After Effects · Panos Lambrakis · panlamb.github.io/portfolio/tools/
{
    function buildMaterialOrganizerUI(thisObj) {
        var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", "Material Organizer v1.2", undefined, {resizeable: true});
        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 8;
        win.margins = 10;

        // --- Αποθήκευση ρυθμίσεων ανάμεσα σε sessions (app.settings) ---
        var SETTINGS_SECTION = "PanLamb_MaterialOrganizer";
        var persistedOptions = []; // { key, ctrl, type: "bool" | "text" }

        function loadSetting(key, def) {
            try {
                if (app.settings.haveSetting(SETTINGS_SECTION, key)) return app.settings.getSetting(SETTINGS_SECTION, key);
            } catch (eLoad) {}
            return def;
        }

        function saveAllSettings() {
            for (var s = 0; s < persistedOptions.length; s++) {
                var o = persistedOptions[s];
                var v = (o.type === "bool") ? (o.ctrl.value ? "1" : "0") : o.ctrl.text;
                try { app.settings.saveSetting(SETTINGS_SECTION, o.key, v); } catch (eSave) {}
            }
        }

        function addOption(parent, key, label, def) {
            var cb = parent.add("checkbox", undefined, label);
            cb.value = loadSetting(key, def ? "1" : "0") === "1";
            persistedOptions.push({ key: key, ctrl: cb, type: "bool" });
            return cb;
        }

        // --- Options ---
        var pnlOpts = win.add("panel", undefined, "Options");
        pnlOpts.orientation = "column";
        pnlOpts.alignChildren = ["left", "top"];
        pnlOpts.spacing = 4;
        pnlOpts.margins = 8;

        var grpProtect = pnlOpts.add("group");
        grpProtect.orientation = "row";
        grpProtect.alignChildren = ["left", "center"];

        var chkProtectFolder = addOption(grpProtect, "protectFolder", "Keep this folder untouched:", true);

        var txtProtectFolder = grpProtect.add("edittext", undefined, loadSetting("protectFolderName", "Final Comps"));
        txtProtectFolder.characters = 14;
        persistedOptions.push({ key: "protectFolderName", ctrl: txtProtectFolder, type: "text" });

        var chkFinalComps = addOption(pnlOpts, "routeFinalComps", "Also auto-move top-level comps (not used in any other comp) into it", true);
        var chkPullPrecomps = addOption(pnlOpts, "pullPrecomps", "    ...and move precomps out of it (comps used inside another comp)", true);

        var chkPrefix         = addOption(pnlOpts, "prefix",         "Number folders for a fixed sort order", true);
        var chkFlatten        = addOption(pnlOpts, "flatten",        "Reorganize items already inside folders", true);
        var chkDesignFiles    = addOption(pnlOpts, "designFiles",    "Group design files into their own folder (AI / EPS / PDF / PSD)", true);
        var chkDissolveLayers = addOption(pnlOpts, "dissolveLayers", "Dissolve auto-generated \"<file> Layers\" import folders", true);
        var chkGroupProjects  = addOption(pnlOpts, "groupProjects",  "Group imported .aep projects into a \"Projects\" folder", true);
        var chkDuplicates     = addOption(pnlOpts, "duplicates",     "Separate duplicate footage (keeps the most-used copy in place)", true);
        var chkUnused         = addOption(pnlOpts, "unused",         "Group unused footage into its own folder", true);
        var chkMissing        = addOption(pnlOpts, "missing",        "Flag missing/offline footage", true);
        var chkColorLabel     = addOption(pnlOpts, "colorLabel",     "Color-label items by category", true);
        var chkRemoveEmpty    = addOption(pnlOpts, "removeEmpty",    "Remove folders left empty after organizing", true);
        var chkRenameItems    = addOption(pnlOpts, "renameItems",    "Number footage names within each folder (comps are never renamed)", false);

        for (var po = 0; po < persistedOptions.length; po++) {
            if (persistedOptions[po].type === "bool") persistedOptions[po].ctrl.onClick = saveAllSettings;
        }
        txtProtectFolder.onChange = saveAllSettings;

        chkProtectFolder.onClick = function () {
            updateFinalCompsControls();
            saveAllSettings();
        };
        chkFinalComps.onClick = function () {
            updateFinalCompsControls();
            saveAllSettings();
        };
        // Ο protected φάκελος μένει άθικτος, εκτός από τα comps: με το auto-routing ενεργό, ένα precomp
        // που έφτιαξε το AE μέσα του (Precompose μέσα σε final comp) βγαίνει στο Compositions.
        function updateFinalCompsControls() {
            chkFinalComps.enabled = chkProtectFolder.value;
            chkPullPrecomps.enabled = chkProtectFolder.value && chkFinalComps.value;
        }
        updateFinalCompsControls();

        // --- Actions ---
        var btnCreateStructure = win.add("button", undefined, "Create Folder Structure");
        btnCreateStructure.preferredSize.height = 26;

        var btnOrganize = win.add("button", undefined, "Organize Materials");
        btnOrganize.preferredSize.height = 32;

        var grpReports = win.add("group");
        grpReports.orientation = "row";
        grpReports.alignChildren = ["fill", "top"];
        grpReports.spacing = 6;

        var btnReport = grpReports.add("button", undefined, "Project Report");
        var btnAudit  = grpReports.add("button", undefined, "Font & Effects Audit");

        var statusText = win.add("statictext", undefined, "", {multiline: true});
        statusText.preferredSize.height = 40;

        // Βασικές κατηγορίες υλικού -> σειρά ταξινόμησης & χρώμα label (1-based, ίδιος αριθμός για φάκελο & label)
        var FOLDER_ORDER = [
            "Compositions",
            "Video Footage",
            "Images",
            "Audio",
            "Solids",
            "Design Files",
            "Placeholders",
            "Duplicate Footage",
            "Unused Footage",
            "Missing Footage",
            "Projects"
        ];

        // Σύγκριση items με id (όχι ===): το AE μπορεί να δώσει διαφορετικό JS object για το ίδιο item
        function sameItem(a, b) {
            if (!a || !b) return false;
            return a.id === b.id;
        }

        function categoryIndex(baseName) {
            for (var i = 0; i < FOLDER_ORDER.length; i++) {
                if (FOLDER_ORDER[i] === baseName) return i + 1;
            }
            return 0;
        }

        function folderDisplayName(baseName) {
            if (!chkPrefix.value) return baseName;
            var idx = categoryIndex(baseName);
            if (idx === 0) return baseName; // κατηγορία εκτός FOLDER_ORDER (π.χ. ο custom protected φάκελος) -> χωρίς αρίθμηση
            var num = (idx < 10) ? "0" + idx : "" + idx;
            return num + "_" + baseName;
        }

        // Από όνομα φακέλου ("04_Audio" ή "Audio") -> base name κατηγορίας, ή null αν δεν είναι φάκελος κατηγορίας
        function categoryBaseOf(folderName) {
            var m = /^\d{2,3}_(.+)$/.exec(folderName);
            var base = m ? m[1] : folderName;
            return categoryIndex(base) > 0 ? base : null;
        }

        function moveFolderContents(fromFolder, toFolder) {
            var kids = [];
            for (var k = 1; k <= fromFolder.numItems; k++) kids.push(fromFolder.item(k));
            for (var j = 0; j < kids.length; j++) kids[j].parentFolder = toFolder;
        }

        // Εντοπισμός (ή δημιουργία) φακέλου στη ρίζα του project με το ζητούμενο base name.
        // Αναγνωρίζει τον φάκελο με ή χωρίς αριθμό μπροστά (ή με παλιό αριθμό), τον μετονομάζει στο σωστό
        // όνομα και ενώνει τυχόν διπλότυπους (π.χ. "Solids" του AE + "05_Solids") σε έναν.
        var folderCache = {};
        function getOrCreateFolder(baseName) {
            if (folderCache[baseName]) return folderCache[baseName];

            var wanted = folderDisplayName(baseName);
            var root = app.project.rootFolder;
            var matches = [];
            for (var i = 1; i <= root.numItems; i++) {
                var it = root.item(i);
                if (it instanceof FolderItem && categoryBaseOf(it.name) === baseName) matches.push(it);
            }

            var target = null;
            for (var m = 0; m < matches.length; m++) {
                if (matches[m].name === wanted) { target = matches[m]; break; }
            }
            if (!target && matches.length > 0) target = matches[0];

            if (!target) {
                target = app.project.items.addFolder(wanted);
            } else if (target.name !== wanted) {
                target.name = wanted;
            }

            for (var o = 0; o < matches.length; o++) {
                if (sameItem(matches[o], target)) continue;
                moveFolderContents(matches[o], target);
                try { matches[o].remove(); } catch (eMerge) {}
            }

            folderCache[baseName] = target;
            return target;
        }

        // Εσωτερικό sentinel category: "κορυφαίο" comp (δεν χρησιμοποιείται μέσα σε κανένα άλλο comp),
        // πιθανό τελικό/master comp -> πάει στον protected φάκελο αντί για το γενικό "Compositions"
        var FINAL_COMPS_CATEGORY = "__FinalComps__";

        // Εντοπίζει comps που δημιουργήθηκαν αυτόματα από layered import PSD/AI/EPS/PDF:
        // όλα τα layers τους δείχνουν στο ίδιο design αρχείο, και το όνομα του comp ταιριάζει με το αρχείο
        // (έτσι ονομάζει το AE αυτά τα comps κατά το import). Αυτά δεν είναι "τελικά" comps.
        function looksLikeImportComp(comp) {
            if (comp.numLayers === 0) return false;

            var commonPath = null;
            var commonBase = null;

            for (var i = 1; i <= comp.numLayers; i++) {
                var layer = comp.layer(i);
                var src;
                try { src = layer.source; } catch (e) { src = null; }
                if (!(src instanceof FootageItem) || !src.file) return false;

                var ext = src.file.name.split(".").pop().toLowerCase();
                if (ext !== "psd" && ext !== "ai" && ext !== "eps" && ext !== "pdf") return false;

                var path = src.file.fsName;
                if (commonPath === null) {
                    commonPath = path;
                    commonBase = src.file.name.replace(/\.[^.]+$/, "");
                } else if (path !== commonPath) {
                    return false;
                }
            }

            return commonBase !== null && comp.name.toLowerCase() === commonBase.toLowerCase();
        }

        // Βασική ταξινόμηση σε τύπο υλικού (χωρίς duplicate/unused overrides)
        function categorizeBase(item, includeMissing, includeDesignFiles, routeFinalComps) {
            if (item instanceof CompItem) {
                if (routeFinalComps && item.usedIn.length === 0 && !looksLikeImportComp(item)) return FINAL_COMPS_CATEGORY;
                return "Compositions";
            }

            if (item instanceof FootageItem) {
                if (includeMissing) {
                    var missing = false;
                    try { missing = item.footageMissing; } catch (e) {}
                    if (missing) return "Missing Footage";
                }

                var src = item.mainSource;
                if (src) {
                    if (src instanceof SolidSource) return "Solids";
                    if (src instanceof PlaceholderSource) return "Placeholders";

                    if (includeDesignFiles && (src instanceof FileSource) && item.file) {
                        var ext = item.file.name.split(".").pop().toLowerCase();
                        if (ext === "ai" || ext === "eps" || ext === "pdf" || ext === "psd") return "Design Files";
                    }
                }

                if (item.hasAudio && !item.hasVideo) return "Audio";

                if (item.hasVideo) {
                    var isStill = false;
                    try { isStill = src && src.isStill; } catch (e2) {}
                    return isStill ? "Images" : "Video Footage";
                }
            }

            return null; // FolderItem ή μη αναγνωρίσιμος τύπος -> δεν μετακινείται
        }

        // Πλήρης ταξινόμηση: εφαρμόζει duplicate/unused overrides πάνω στη βασική κατηγορία.
        // dupExtras: id -> true για τα "περιττά" αντίγραφα (όχι αυτό που κρατάμε στη θέση του).
        function categorizeFull(item, dupExtras, includeMissing, includeDuplicate, includeUnused, includeDesignFiles, routeFinalComps) {
            var base = categorizeBase(item, includeMissing, includeDesignFiles, routeFinalComps);
            if (!base) return null;
            if (base === "Missing Footage" || base === FINAL_COMPS_CATEGORY) return base;

            if (includeDuplicate && item instanceof FootageItem && dupExtras[item.id]) {
                return "Duplicate Footage";
            }

            if (includeUnused && item instanceof FootageItem && item.usedIn.length === 0) {
                return "Unused Footage";
            }

            return base;
        }

        // Εντοπισμός υπάρχοντος φακέλου (οπουδήποτε στο project) με το ζητούμενο όνομα, προς εξαίρεση
        function findExistingFolderByName(name) {
            var wanted = name.replace(/^\s+|\s+$/g, "").toLowerCase();
            if (!wanted) return null;
            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (it instanceof FolderItem && it.name.toLowerCase() === wanted) return it;
            }
            return null;
        }

        // Ελέγχει αν το item βρίσκεται (σε οποιοδήποτε βάθος) μέσα στον δοσμένο φάκελο
        function isInsideFolder(item, folder) {
            var p = item.parentFolder;
            while (p) {
                if (sameItem(p, folder)) return true;
                if (sameItem(p, app.project.rootFolder)) break;
                p = p.parentFolder;
            }
            return false;
        }

        function isInsideAnyFolder(item, folders) {
            for (var f = 0; f < folders.length; f++) {
                if (isInsideFolder(item, folders[f])) return true;
            }
            return false;
        }

        // Επιβεβαιώνει ότι ένας φάκελος "<x> Layers" είναι πράγματι του AE από layered import:
        // κάθε item μέσα του είναι layer από ΕΝΑ design αρχείο που λέγεται "<x>" (με ή χωρίς extension).
        // Έτσι δεν διαλύονται φάκελοι του χρήστη που απλώς τελειώνουν σε " Layers" (π.χ. "Character Layers").
        function isImportLayerFolder(folder) {
            if (folder.numItems === 0) return false;
            var stem = folder.name.replace(/\sLayers$/, "").toLowerCase();

            for (var k = 1; k <= folder.numItems; k++) {
                var kid = folder.item(k);
                if (!(kid instanceof FootageItem) || !kid.file) return false;
                var fileName = kid.file.name.toLowerCase();
                var ext = fileName.split(".").pop();
                if (ext !== "psd" && ext !== "ai" && ext !== "eps" && ext !== "pdf") return false;
                var fileStem = fileName.replace(/\.[^.]+$/, "");
                if (fileName !== stem && fileStem !== stem) return false;
            }
            return true;
        }

        // Διαλύει τους φακέλους "<αρχείο> Layers" που φτιάχνει αυτόματα το AE σε layered import PSD/AI:
        // ανεβάζει όλα τα περιεχόμενά τους στη ρίζα (θα ταξινομηθούν κανονικά στη συνέχεια) και διαγράφει τον άδειο φάκελο.
        // Δεν αγγίζει φακέλους μέσα στον protected φάκελο ή μέσα σε imported .aep projects.
        function dissolveImportLayerFolders(excludedFolders) {
            var count = 0;
            var candidates = [];

            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (it instanceof FolderItem && /\sLayers$/.test(it.name) &&
                    !isInsideAnyFolder(it, excludedFolders) && isImportLayerFolder(it)) {
                    candidates.push(it);
                }
            }

            for (var c = 0; c < candidates.length; c++) {
                moveFolderContents(candidates[c], app.project.rootFolder);
                try { candidates[c].remove(); count++; } catch (eRemove) {}
            }

            return count;
        }

        function hasAepAncestor(item) {
            var p = item.parentFolder;
            while (p && !sameItem(p, app.project.rootFolder)) {
                if (/\.aep$/i.test(p.name)) return true;
                p = p.parentFolder;
            }
            return false;
        }

        // Εντοπίζει φακέλους από imported .aep projects (το AE τους ονομάζει ακριβώς σαν το αρχείο, π.χ. "Client.aep")
        // και τους μετακινεί (άθικτους, με όλο το περιεχόμενό τους) μέσα σε έναν φάκελο "Projects".
        // Παραλείπει όσους βρίσκονται μέσα στον protected φάκελο ή μέσα σε άλλο imported project (nested import).
        function groupImportedProjectFolders(protectedFolder) {
            var moved = 0;
            var folders = [];
            var candidates = [];

            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (!(it instanceof FolderItem) || !/\.aep$/i.test(it.name)) continue;
                if (protectedFolder && isInsideFolder(it, protectedFolder)) continue;
                if (hasAepAncestor(it)) continue;
                candidates.push(it);
            }

            if (candidates.length === 0) return { moved: moved, folders: folders };

            var projectsFolder = getOrCreateFolder("Projects");
            for (var c = 0; c < candidates.length; c++) {
                var folder = candidates[c];
                if (!sameItem(folder, projectsFolder) && !sameItem(folder.parentFolder, projectsFolder)) {
                    folder.parentFolder = projectsFolder;
                    moved++;
                }
                folders.push(folder);
            }

            return { moved: moved, folders: folders };
        }

        // Κλειδί duplicate-detection για ένα FootageItem. Για design files (AI/EPS/PDF/PSD) είναι
        // "file path + όνομα item": ένα layered import βγάζει πολλά items που δείχνουν όλα στο ίδιο
        // αρχείο (διαφορετικά layers), και δεν είναι duplicates μεταξύ τους. Για όλους τους άλλους
        // τύπους είναι μόνο το file path, ώστε να πιάνει το ίδιο αρχείο ακόμα κι αν το item έχει μετονομαστεί.
        function duplicateKeyFor(item) {
            var ext = item.file.name.split(".").pop().toLowerCase();
            var isLayeredType = (ext === "psd" || ext === "ai" || ext === "eps" || ext === "pdf");
            return isLayeredType ? (item.file.fsName + "|" + item.name) : item.file.fsName;
        }

        // Χαρτογράφηση κλειδιού -> λίστα FootageItems, για εντοπισμό duplicates
        function buildDuplicateMap() {
            var map = {};
            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (it instanceof FootageItem && it.file) {
                    var key = duplicateKeyFor(it);
                    if (!map[key]) map[key] = [];
                    map[key].push(it);
                }
            }
            return map;
        }

        // Από κάθε ομάδα duplicates κρατά ένα αντίγραφο στη θέση του (αυτό που χρησιμοποιείται στα
        // περισσότερα comps) και επιστρέφει τα υπόλοιπα ως id -> true. Έτσι ο φάκελος "Duplicate Footage"
        // μαζεύει μόνο τα περιττά, και το κύριο αρχείο μένει στον σωστό φάκελο (Video, Images, κ.λπ.).
        function buildDuplicateExtras(dupMap) {
            var extras = {};
            for (var key in dupMap) {
                if (!dupMap.hasOwnProperty(key)) continue;
                var grp = dupMap[key];
                if (grp.length < 2) continue;

                var keeper = grp[0];
                for (var g = 1; g < grp.length; g++) {
                    if (grp[g].usedIn.length > keeper.usedIn.length) keeper = grp[g];
                }
                for (var h = 0; h < grp.length; h++) {
                    if (!sameItem(grp[h], keeper)) extras[grp[h].id] = true;
                }
            }
            return extras;
        }

        // Αφαιρεί φακέλους που είχαν περιεχόμενο πριν το Organize και άδειασαν εξαιτίας του.
        // Δεν αγγίζει φακέλους κατηγοριών, τον protected φάκελο, ή ό,τι βρίσκεται σε excluded φακέλους.
        function removeEmptiedFolders(nonEmptyBefore, excludedFolders) {
            var removed = 0;
            var changed = true;
            while (changed) {
                changed = false;
                var toRemove = [];
                for (var i = 1; i <= app.project.numItems; i++) {
                    var f = app.project.item(i);
                    if (!(f instanceof FolderItem) || f.numItems > 0 || !nonEmptyBefore[f.id]) continue;
                    // Οι βασικοί φάκελοι (Create Folder Structure) μένουν ακόμα κι άδειοι·
                    // οι "status" φάκελοι (Duplicate / Unused / Missing) σβήνονται όταν δεν έχουν πια τίποτα.
                    if (sameItem(f.parentFolder, app.project.rootFolder) && isStarterFolder(categoryBaseOf(f.name))) continue;
                    var isExcluded = false;
                    for (var e = 0; e < excludedFolders.length; e++) {
                        if (sameItem(f, excludedFolders[e]) || isInsideFolder(f, excludedFolders[e])) { isExcluded = true; break; }
                    }
                    if (isExcluded) continue;
                    toRemove.push(f);
                }
                for (var r = 0; r < toRemove.length; r++) {
                    try { toRemove[r].remove(); removed++; changed = true; } catch (eRm) {}
                }
            }
            return removed;
        }

        function stripNumberPrefix(name) {
            return name.replace(/^\d{2,4}\s*-\s*/, "");
        }

        function padNumber(n, groupLength) {
            var width = (groupLength >= 100) ? 3 : 2;
            var s = "" + n;
            while (s.length < width) s = "0" + s;
            return s;
        }

        function formatBytes(bytes) {
            if (!bytes || bytes <= 0) return "0 MB";
            var mb = bytes / 1048576;
            if (mb > 1024) return (mb / 1024).toFixed(2) + " GB";
            return mb.toFixed(2) + " MB";
        }

        function showReportWindow(title, text) {
            var w = new Window("dialog", title, undefined, {resizeable: true});
            w.orientation = "column";
            w.alignChildren = ["fill", "fill"];
            w.preferredSize = [440, 480];

            var et = w.add("edittext", undefined, text, {multiline: true, scrollable: true, readonly: true});
            et.preferredSize = [420, 420];

            var btnClose = w.add("button", undefined, "Close");
            btnClose.onClick = function () { w.close(); };

            w.show();
        }

        // Φάκελοι που δημιουργούνται εξ αρχής σε ένα καινούριο/άδειο project
        var STARTER_FOLDERS = [
            "Compositions",
            "Video Footage",
            "Images",
            "Audio",
            "Solids",
            "Design Files",
            "Placeholders",
            "Projects"
        ];

        function isStarterFolder(baseName) {
            if (!baseName) return false;
            for (var s = 0; s < STARTER_FOLDERS.length; s++) {
                if (STARTER_FOLDERS[s] === baseName) return true;
            }
            return false;
        }

        // --- Create Folder Structure (για νέο project) ---
        btnCreateStructure.onClick = function () {
            saveAllSettings();
            app.beginUndoGroup("Create Material Folder Structure");
            folderCache = {};
            var created = 0;

            try {
                for (var i = 0; i < STARTER_FOLDERS.length; i++) {
                    var before = app.project.numItems;
                    getOrCreateFolder(STARTER_FOLDERS[i]);
                    if (app.project.numItems > before) created++;
                }

                if (chkProtectFolder.value) {
                    var wanted = txtProtectFolder.text.replace(/^\s+|\s+$/g, "");
                    if (wanted && !findExistingFolderByName(wanted)) {
                        app.project.items.addFolder(wanted);
                        created++;
                    }
                }

                statusText.text = "Folder structure ready. Created: " + created + " new folder(s).";
            } catch (err) {
                alert("Σφάλμα κατά τη δημιουργία φακέλων: " + err.toString());
            } finally {
                app.endUndoGroup();
            }
        };

        // --- Organize Materials ---
        btnOrganize.onClick = function () {
            saveAllSettings();
            app.beginUndoGroup("Organize Project Materials");
            folderCache = {};

            var moved = 0, renamed = 0, labeled = 0, skipped = 0, dissolved = 0, projectsGrouped = 0, finalCompsRouted = 0, emptyRemoved = 0, precompsPulled = 0;

            try {
                // Snapshot: ποιοι φάκελοι είχαν περιεχόμενο πριν (για να σβήσουμε μόνο όσους αδειάσουμε εμείς)
                var nonEmptyBefore = {};
                for (var ne = 1; ne <= app.project.numItems; ne++) {
                    var nf = app.project.item(ne);
                    if (nf instanceof FolderItem && nf.numItems > 0) nonEmptyBefore[nf.id] = true;
                }

                var protectedFolder = chkProtectFolder.value ? findExistingFolderByName(txtProtectFolder.text) : null;

                // Αν είναι ενεργό το auto-routing, φτιάξε (ή βρες) τον protected φάκελο τώρα,
                // ώστε να υπάρχει έτοιμος να δεχτεί τα "κορυφαία" comps στο ίδιο πέρασμα.
                var routeFinalComps = chkProtectFolder.value && chkFinalComps.value;
                var pullPrecomps = routeFinalComps && chkPullPrecomps.value;
                var finalCompsFolder = null;
                if (routeFinalComps) {
                    var protectName = txtProtectFolder.text.replace(/^\s+|\s+$/g, "");
                    if (protectName) {
                        finalCompsFolder = protectedFolder || app.project.items.addFolder(protectName);
                        if (!protectedFolder) protectedFolder = finalCompsFolder;
                    } else {
                        routeFinalComps = false;
                    }
                }

                var excludedFolders = [];
                if (protectedFolder) excludedFolders.push(protectedFolder);
                if (chkGroupProjects.value) {
                    var projectGroupResult = groupImportedProjectFolders(protectedFolder);
                    projectsGrouped = projectGroupResult.moved;
                    for (var pf = 0; pf < projectGroupResult.folders.length; pf++) {
                        excludedFolders.push(projectGroupResult.folders[pf]);
                    }
                }

                // Μετά το grouping, ώστε να μην διαλυθούν φάκελοι μέσα σε protected/imported projects
                if (chkDissolveLayers.value) dissolved = dissolveImportLayerFolders(excludedFolders);

                var dupExtras = chkDuplicates.value ? buildDuplicateExtras(buildDuplicateMap()) : {};
                var total = app.project.numItems;
                var targets = [];
                var byCategory = {};

                for (var i = 1; i <= total; i++) {
                    var item = app.project.item(i);
                    if (item instanceof FolderItem) continue;

                    var isExcluded = false;
                    var onlyInProtected = true;
                    for (var ef = 0; ef < excludedFolders.length; ef++) {
                        if (isInsideFolder(item, excludedFolders[ef])) {
                            isExcluded = true;
                            if (!sameItem(excludedFolders[ef], protectedFolder)) onlyInProtected = false;
                        }
                    }

                    // Precomp μέσα στον protected φάκελο (π.χ. από Precompose σε final comp) -> βγαίνει στο Compositions.
                    // Μόνο comps που χρησιμοποιούνται σε άλλο comp· τίποτα άλλο μέσα στον φάκελο δεν αγγίζεται.
                    var pullOut = isExcluded && onlyInProtected && pullPrecomps &&
                        (item instanceof CompItem) && item.usedIn.length > 0;
                    if (pullOut) isExcluded = false;

                    if (isExcluded) {
                        skipped++;
                        continue;
                    }

                    if (!pullOut && !chkFlatten.value && !sameItem(item.parentFolder, app.project.rootFolder)) {
                        skipped++;
                        continue;
                    }

                    var category = categorizeFull(item, dupExtras, chkMissing.value, chkDuplicates.value, chkUnused.value, chkDesignFiles.value, routeFinalComps);
                    if (!category) { skipped++; continue; }

                    targets.push({ item: item, category: category, pulled: pullOut });
                    if (!byCategory[category]) byCategory[category] = [];
                    byCategory[category].push(item);
                }

                // Αρίθμηση ονομάτων εντός κάθε κατηγορίας (αλφαβητικά, με βάση το "καθαρό" όνομα).
                // Τα comps εξαιρούνται: μετονομασία σπάει expressions τύπου comp("Name").
                if (chkRenameItems.value) {
                    for (var cat in byCategory) {
                        if (!byCategory.hasOwnProperty(cat)) continue;
                        if (cat === "Compositions" || cat === FINAL_COMPS_CATEGORY) continue;
                        var group = byCategory[cat];
                        group.sort(function (a, b) {
                            var an = stripNumberPrefix(a.name).toLowerCase();
                            var bn = stripNumberPrefix(b.name).toLowerCase();
                            if (an < bn) return -1;
                            if (an > bn) return 1;
                            return 0;
                        });
                        for (var g = 0; g < group.length; g++) {
                            var clean = stripNumberPrefix(group[g].name);
                            var newName = padNumber(g + 1, group.length) + " - " + clean;
                            if (group[g].name !== newName) {
                                group[g].name = newName;
                                renamed++;
                            }
                        }
                    }
                }

                for (var j = 0; j < targets.length; j++) {
                    var t = targets[j];
                    var isFinalComp = (t.category === FINAL_COMPS_CATEGORY);
                    var folder = isFinalComp ? finalCompsFolder : getOrCreateFolder(t.category);

                    // Αν το item είναι ήδη μέσα στον σωστό φάκελο (ακόμα και σε δικό σου υποφάκελο,
                    // π.χ. "01_Compositions/Precomps"), μένει εκεί.
                    if (!isInsideFolder(t.item, folder)) {
                        t.item.parentFolder = folder;
                        moved++;
                        if (isFinalComp) finalCompsRouted++;
                        if (t.pulled) precompsPulled++;
                    }
                    if (chkColorLabel.value && !isFinalComp) {
                        var lbl = categoryIndex(t.category);
                        if (lbl > 0 && lbl <= 16 && t.item.label !== lbl) {
                            t.item.label = lbl;
                            labeled++;
                        }
                    }
                }

                if (chkRemoveEmpty.value) emptyRemoved = removeEmptiedFolders(nonEmptyBefore, excludedFolders);

                statusText.text = "Done. Moved: " + moved + "  |  Renamed: " + renamed + "  |  Labeled: " + labeled +
                    "  |  Left as is: " + skipped + "  |  Import folders dissolved: " + dissolved +
                    "  |  Projects grouped: " + projectsGrouped + "  |  Final comps routed: " + finalCompsRouted +
                    "  |  Precomps moved out of " + (protectedFolder ? protectedFolder.name : "protected folder") + ": " + precompsPulled +
                    "  |  Empty folders removed: " + emptyRemoved;
            } catch (err) {
                alert("Σφάλμα κατά την οργάνωση: " + err.toString());
            } finally {
                app.endUndoGroup();
            }
        };

        // --- Project Report ---
        btnReport.onClick = function () {
            try {
                var dupMap = buildDuplicateMap();
                var dupExtras = buildDuplicateExtras(dupMap);
                var counts = {};
                for (var f = 0; f < FOLDER_ORDER.length; f++) counts[FOLDER_ORDER[f]] = 0;

                var totalItems = 0, folderCount = 0, totalSize = 0;

                for (var i = 1; i <= app.project.numItems; i++) {
                    var item = app.project.item(i);
                    if (item instanceof FolderItem) { folderCount++; continue; }

                    totalItems++;
                    var category = categorizeFull(item, dupExtras, true, true, true, true, true);
                    if (category) counts[category] = (counts[category] || 0) + 1;

                    if (item instanceof FootageItem && item.file) {
                        try { totalSize += item.file.length; } catch (e) {}
                    }
                }

                var dupGroups = 0, dupItems = 0;
                for (var key in dupMap) {
                    if (!dupMap.hasOwnProperty(key)) continue;
                    if (dupMap[key].length > 1) { dupGroups++; dupItems += dupMap[key].length; }
                }

                var lines = [];
                lines.push("PROJECT REPORT");
                lines.push("Project: " + (app.project.file ? app.project.file.name : "(unsaved)"));
                lines.push("");
                lines.push("Total items: " + totalItems + "   Folders: " + folderCount);
                lines.push("Total footage size on disk: " + formatBytes(totalSize));
                lines.push("");
                lines.push("--- By category ---");
                for (var c = 0; c < FOLDER_ORDER.length; c++) {
                    var name = FOLDER_ORDER[c];
                    lines.push(name + ": " + counts[name]);
                }
                lines.push("Final/top-level comps (not used in any other comp): " + (counts[FINAL_COMPS_CATEGORY] || 0));
                lines.push("");
                lines.push("--- Duplicates ---");
                lines.push("Duplicate source files: " + dupGroups + " group(s), " + dupItems + " item(s) total, " +
                    (dupItems - dupGroups) + " extra cop(ies) removable");

                showReportWindow("Project Report", lines.join("\n"));
            } catch (err) {
                alert("Σφάλμα κατά τη δημιουργία report: " + err.toString());
            }
        };

        // --- Font & Effects Audit ---
        btnAudit.onClick = function () {
            try {
                var fonts = {};   // key -> count
                var effects = {}; // matchName -> {name, count}
                var usedFontsFromApi = false;

                try {
                    if (app.project.usedFonts) {
                        var uf = app.project.usedFonts;
                        for (var u = 0; u < uf.length; u++) {
                            var fi = uf[u];
                            var key = fi.fontName + (fi.fontStyle ? (" (" + fi.fontStyle + ")") : "");
                            fonts[key] = (fonts[key] || 0) + 1;
                            usedFontsFromApi = true;
                        }
                    }
                } catch (eApi) {}

                for (var i = 1; i <= app.project.numItems; i++) {
                    var comp = app.project.item(i);
                    if (!(comp instanceof CompItem)) continue;

                    for (var li = 1; li <= comp.numLayers; li++) {
                        var layer = comp.layer(li);

                        if (!usedFontsFromApi) {
                            try {
                                var textProp = layer.property("Source Text");
                                if (textProp) {
                                    var doc = textProp.value;
                                    var fkey = doc.font + (doc.fontStyle ? (" (" + doc.fontStyle + ")") : "");
                                    fonts[fkey] = (fonts[fkey] || 0) + 1;
                                }
                            } catch (eFont) {}
                        }

                        try {
                            var fxParade = layer.property("ADBE Effect Parade");
                            if (fxParade) {
                                for (var e = 1; e <= fxParade.numProperties; e++) {
                                    var eff = fxParade.property(e);
                                    var mk = eff.matchName;
                                    if (!effects[mk]) effects[mk] = { name: eff.name, count: 0 };
                                    effects[mk].count++;
                                }
                            }
                        } catch (eFx) {}
                    }
                }

                var lines = [];
                lines.push("FONT & EFFECTS AUDIT");
                lines.push("Project: " + (app.project.file ? app.project.file.name : "(unsaved)"));
                lines.push("");
                lines.push("--- Fonts used ---");
                var fontKeys = [];
                for (var fk in fonts) { if (fonts.hasOwnProperty(fk)) fontKeys.push(fk); }
                fontKeys.sort();
                if (fontKeys.length === 0) lines.push("(none found)");
                for (var fx2 = 0; fx2 < fontKeys.length; fx2++) {
                    lines.push(fontKeys[fx2] + "  x" + fonts[fontKeys[fx2]]);
                }

                lines.push("");
                lines.push("--- Effects / plugins used ---");
                var effKeys = [];
                for (var ek in effects) { if (effects.hasOwnProperty(ek)) effKeys.push(ek); }
                effKeys.sort(function (a, b) { return effects[b].count - effects[a].count; });
                if (effKeys.length === 0) lines.push("(none found)");
                for (var ex = 0; ex < effKeys.length; ex++) {
                    var mkey = effKeys[ex];
                    var isNative = (mkey.indexOf("ADBE") === 0);
                    lines.push(effects[mkey].name + "  x" + effects[mkey].count + (isNative ? "" : "   [non-native]"));
                }

                showReportWindow("Font & Effects Audit", lines.join("\n"));
            } catch (err) {
                alert("Σφάλμα κατά το audit: " + err.toString());
            }
        };

        win.layout.layout(true);
        return win;
    }

    var myPanel = buildMaterialOrganizerUI(this);
    if (myPanel instanceof Window) {
        myPanel.center();
        myPanel.show();
    }
}
