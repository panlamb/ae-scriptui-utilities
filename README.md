# After Effects ScriptUI Utilities

A collection of lightweight, dockable ScriptUI utility panels for Adobe After Effects to automate daily repetitive tasks.

---

### Included Tools

#### 1. Smart Pre-compose (`SmartPrecompose.jsx`)
Automatically calculates the exact visual bounding box of your selected layers, creates the pre-comp cropped precisely to that size, and positions it seamlessly in your main composition without shifting any elements.

![Smart Pre-compose panel](images/smart-precompose.png)

#### 2. Reverse Layer Order (`ReverseLayerOrder.jsx`)
Instantly inverts the timeline stacking order of any selected layers with a single click. Ideal for fixing reversed vector import hierarchies and typography stacks.

![Reverse Layer Order panel](images/reverse-layer-order.png)

#### 3. Social Formats Pro (`SocialFormatsPro.jsx`)
One-click multi-format generation from an active master comp. Instantly generates auto-centered and scaled compositions for:
* **9:16 Vertical** (1080x1920)
* **1:1 Square** (1080x1080)
* **4:5 Portrait** (1080x1350)
* **Batch All Formats**

![Social Formats Pro panel](images/social-formats-pro.png)

#### 4. Text Stagger Splitter (`TextStaggerSplitter.jsx`)
Splits a text layer into per-line, per-word, or per-character layers (or shape layers via "Create Shapes from Text") while preserving exact original position, then staggers the in-points of any selected layers by a configurable frame step. Can optionally auto-precompose the split result.

![Text Stagger Splitter panel](images/text-stagger-splitter.png)

#### 5. StopMotionify Framerate Controller (`StopMotionifyFramerateController.jsx`)
Applies a Posterize Time effect to selected layers to simulate stop-motion frame rates (12/8/15 fps), with an optional handcrafted "tactile jitter" wiggle expression on Position/Rotation. Includes a one-click removal of both the effect and the jitter expressions.

![StopMotionify Framerate Controller panel](images/stopmotionify.png)

#### 6. Material Organizer (`MaterialOrganizer.jsx`)
One-click cleanup of the Project panel. **Create Folder Structure** sets up the empty type-based folders right after starting a new project, ready to drop material into. **Organize Materials** then sorts every item into those folders (Compositions, Video Footage, Images, Audio, Solids, Design Files, Placeholders), with optional numbered prefixes for a fixed sort order, a dedicated folder for duplicate and unused footage, and flagging of missing/offline footage. Can reorganize items already buried in existing subfolders in one pass, while leaving a named folder (e.g. your "Final Comps" delivery folder) completely untouched — and with "Also auto-move top-level comps into it" (on by default), any comp that isn't used as a layer inside any other comp (i.e. a likely final/output comp) is automatically routed into that folder too, creating it if it doesn't exist yet, instead of landing in the generic Compositions folder alongside your pre-comps — comps that AE auto-creates from a layered PSD/AI/EPS/PDF import are recognized and excluded from this routing, since those aren't final comps either. Also includes:
* **Color-labeling** items automatically by category.
* **Sequential renaming** of items within each folder for a tidy, ordered list.
* **Design file grouping** — puts every `.ai` / `.eps` / `.pdf` / `.psd` file into one "Design Files" folder, and dissolves the auto-generated `"<file> Layers"` folders After Effects creates on a layered import (its contents get swept into the same folder instead).
* **Projects folder** — when you import another `.aep` project, its wrapper folder (kept intact, with everything inside it) gets moved into a dedicated "Projects" folder instead of sitting loose at the root.
* **Project Report** — item counts per category, total footage size on disk, and duplicate-file groups.
* **Font & Effects Audit** — lists every font and effect/plugin used across the project, flagging non-native ones, for a clean handoff.

#### 7. Easy Ease Keyframes (`EasyEaseKeyframes.jsx`)
Applies easing to every keyframe on every animated property of the selected layer(s) in one click — no need to select keyframes in the Graph Editor first. Five one-click presets cover the most common cases:
* **Default (33%)** — the standard Easy Ease (F9), balanced in and out.
* **Smooth (75%)** — slower, more cinematic ease in and out.
* **Ease In (Stop)** — strong deceleration into the keyframe (camera settle, coming to rest).
* **Ease Out (Launch)** — strong acceleration away from the keyframe (snappy start).
* **Linear (Remove Ease)** — resets keyframes to straight linear interpolation.

A **Custom** section is also available for a specific influence percentage and In+Out / In only / Out only mode, and a checkbox restricts any of the above to keyframes already selected per-property.

#### 8. Keyframe Markers (`KeyframeMarkers.jsx`)
Drops a marker at every frame that has a keyframe, named after the propert(y/ies) animated there (e.g. `Position, Scale`). Choose **layer markers** (placed directly on each selected layer — the default) or **comp markers** (placed on the composition's timeline, prefixed with the layer name, e.g. `Logo (Position, Scale) | Text (Opacity)`). With **"Surface keyframes from inside pre-comps"** (on by default), a pre-comp layer also gets markers for the keyframes animated on its *nested* layers — converted to the outer timeline and labeled with their path (e.g. `Logo > Circle (Position)`) — so you can see where the animation is without opening the pre-comp. Multiple keyframes landing on the same frame are combined into a single marker instead of stacking duplicates, and re-running the script won't duplicate text already present in a marker. Choose between the active composition only or every composition in the project (including pre-comps) in one pass, optionally restrict to selected layers or already-selected keyframes, and toggle whether property names are included in the marker text.

---

### Installation

1. Download the `.jsx` files from this repo.
2. Place the `.jsx` files in your After Effects **ScriptUI Panels** directory:
   * **Windows:** `C:\Program Files\Adobe\Adobe After Effects <version>\Support Files\Scripts\ScriptUI Panels\`
   * **macOS:** `/Applications/Adobe After Effects <version>/Scripts/ScriptUI Panels/`
3. Restart Adobe After Effects (or refresh scripts).
4. Launch them from the top menu under **Window > [Script Name].jsx** and dock them anywhere in your workspace.

---

### Illustrator Companion Tool

#### Artboard Exporter for AE (`IllustratorArtboardExporter.jsx`)
Prepares a multi-artboard Illustrator file for animation in After Effects, in one click:
1. Saves each artboard out as its own `.ai` file (leaving the original document untouched).
2. Releases every top-level group in each new file to its own layer (`Release to Layers - Sequence`), so After Effects picks up each element as a separate, animatable layer on import.

**Installation:**
1. Place `IllustratorArtboardExporter.jsx` in your Illustrator **Scripts** directory:
   * **Windows:** `C:\Program Files\Adobe\Adobe Illustrator <version>\Presets\en_US\Scripts\`
   * **macOS:** `/Applications/Adobe Illustrator <version>/Presets/en_US/Scripts/`
2. Restart Illustrator.
3. Open your multi-artboard file, run it from **File > Scripts > IllustratorArtboardExporter**, pick an output folder, and confirm.

> Tip: you can also skip splitting into files altogether by importing the original multi-artboard `.ai` into After Effects and using **Interpret Footage > Choose Artboard**, but a separate file per artboard is often cleaner for organizing project bins and handoffs.

---

### License & Support
Free to use in personal and commercial projects. If you find these useful and wish to support future updates, tips are appreciated via [Gumroad](https://8604769003016.gumroad.com/).
