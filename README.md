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
* **Sequential renaming** of footage within each folder for a tidy, ordered list (comps are never renamed, so `comp("Name")` expressions keep working).
* **Design file grouping** — puts every `.ai` / `.eps` / `.pdf` / `.psd` file into one "Design Files" folder, and dissolves the auto-generated `"<file> Layers"` folders After Effects creates on a layered import (only real import folders — your own folders that happen to end in "Layers", or anything inside the protected folder or an imported project, are left alone) (its contents get swept into the same folder instead).
* **Projects folder** — when you import another `.aep` project, its wrapper folder (kept intact, with everything inside it) gets moved into a dedicated "Projects" folder instead of sitting loose at the root.
* **Smart duplicates** — from each group of duplicate footage, the most-used copy stays in its proper folder; only the extra copies go to "Duplicate Footage".
* **Keeps your sub-folders** — an item already inside the right category folder (e.g. `01_Compositions/Precomps`) stays where it is.
* **Self-healing folders** — toggling numbering on/off, or AE's own "Solids" folder, never creates a second copy of a category folder; matching folders are renamed and merged.
* **Empty-folder cleanup** — folders emptied by the run are removed (the base folder structure and your protected folder are never touched).
* **Remembers your options** between sessions.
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

#### 9. Audio Fade (`AudioFade.jsx`)
Adds a clean **Fade In**, **Fade Out**, or **Fade In + Out** to the selected audio layer(s):
* **Fade In** starts in silence on the first frame of the comp (or at the layer's in point, if it starts later) and rises to the level the layer is already set to.
* **Fade Out** starts from the level the layer is playing at that point and reaches silence (-96 dB) on the last frame of the comp (or at the layer's out point, if it ends earlier).
* Tick **"Use work area start/end"** to fade to the work area instead of the full comp.

Existing level keyframes are respected. Set the duration with the 1s / 2s / 3s / 5s buttons or type your own. Four curves, mirrored for fade in:
* **Natural (Exponential)** — the default. The volume changes at an even rate to the ear, like Premiere's Exponential Fade. Best for music and VO.
* **Smooth S-Curve** — gentle start and a soft tail.
* **Equal Power** — holds the volume longer, then drops off at the end.
* **Linear dB** — two keyframes, a straight line in dB.

The curves are built from frame-snapped linear keyframes (about 15 per second), so the fade sounds the same in preview and in the render.

---

### Installation

1. Download the `.jsx` files from this repo.
2. Place the `.jsx` files in your After Effects **ScriptUI Panels** directory:
   * **Windows:** `C:\Program Files\Adobe\Adobe After Effects <version>\Support Files\Scripts\ScriptUI Panels\`
   * **macOS:** `/Applications/Adobe After Effects <version>/Scripts/ScriptUI Panels/`
3. Restart Adobe After Effects (or refresh scripts).
4. Launch them from the top menu under **Window > [Script Name].jsx** and dock them anywhere in your workspace.

---

### License & Support
Free to use in personal and commercial projects. If you find these useful and wish to support future updates, tips are appreciated via [Gumroad](https://8604769003016.gumroad.com/).
