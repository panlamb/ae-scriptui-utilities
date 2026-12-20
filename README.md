# After Effects & Illustrator scripts

Free scripts and dockable ScriptUI panels for Adobe After Effects and Illustrator, by Panos Lambrakis
([portfolio](https://panlamb.github.io/portfolio/) · [Tools page with videos](https://panlamb.github.io/portfolio/tools/)).
Each one removes a repetitive step from real motion-design jobs. Only versions tested on real projects are published here.

---

### Illustrator → After Effects workflow

#### AI → AE Prep (`AI_to_AE_Prep.jsx`) · Illustrator · v3.21
Turns an Illustrator storyboard into files After Effects can animate: one file per artboard, objects on their own
layers in the original stacking order, ready for *File > Import > Composition – Retain Layer Sizes*. One tick per
layer chooses what splits; a preview of each artboard shows the result before you run.
Guide: [`guides/AI_to_AE_Prep_GUIDE.txt`](guides/AI_to_AE_Prep_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#ai-to-ae-prep)

![AI → AE Prep](images/ai-to-ae-prep.jpg)

#### AE Setup (`AE_Setup.jsx`) · After Effects · v1.4
One click after you import the files from AI → AE Prep: cleans layer names, applies blend modes and track mattes from
the layer names, crops each comp back to its frame, centres anchor points and files the footage. Nothing moves on screen; one Undo.
Guide: [`guides/AE_Setup_GUIDE.txt`](guides/AE_Setup_GUIDE.txt) · Both together: [`guides/Prep_and_Setup_WORKFLOW.txt`](guides/Prep_and_Setup_WORKFLOW.txt) · [Video](https://panlamb.github.io/portfolio/tools/#ae-setup)

![AE Setup](images/ae-setup.jpg)

---

### After Effects panels

#### Change Text (`ChangeText.jsx`) · v2.1
Changes font and text properties on many text layers at once, across comps. Only the ticked properties change.
Guide: [`guides/ChangeText_GUIDE.txt`](guides/ChangeText_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#change-text)

![Change Text](images/change-text.jpg)

#### Smart Pre-compose (`SmartPrecompose.jsx`)
Automatically calculates the exact visual bounding box of your selected layers, creates the pre-comp cropped precisely to that size, and positions it seamlessly in your main composition without shifting any elements.

![Smart Pre-compose panel](images/smart-precompose.png)

#### Reverse Layer Order (`ReverseLayerOrder.jsx`)
Instantly inverts the timeline stacking order of any selected layers with a single click. Ideal for fixing reversed vector import hierarchies and typography stacks.

![Reverse Layer Order panel](images/reverse-layer-order.png)

#### Text Stagger Splitter (`TextStaggerSplitter.jsx`)
Splits a text layer into per-line, per-word, or per-character layers (or shape layers via "Create Shapes from Text") while preserving exact original position, then staggers the in-points of any selected layers by a configurable frame step. Can optionally auto-precompose the split result.

![Text Stagger Splitter panel](images/text-stagger-splitter.png)

#### StopMotionify Framerate Controller (`StopMotionifyFramerateController.jsx`)
Applies a Posterize Time effect to selected layers to simulate stop-motion frame rates (12/8/15 fps), with an optional handcrafted "tactile jitter" wiggle expression on Position/Rotation. Includes a one-click removal of both the effect and the jitter expressions.

![StopMotionify Framerate Controller panel](images/stopmotionify.png)

#### Material Organizer (`MaterialOrganizer.jsx`)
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

#### Easy Ease Keyframes (`EasyEaseKeyframes.jsx`)
Applies easing to every keyframe on every animated property of the selected layer(s) in one click — no need to select keyframes in the Graph Editor first. Five one-click presets cover the most common cases:
* **Default (33%)** — the standard Easy Ease (F9), balanced in and out.
* **Smooth (75%)** — slower, more cinematic ease in and out.
* **Ease In (Stop)** — strong deceleration into the keyframe (camera settle, coming to rest).
* **Ease Out (Launch)** — strong acceleration away from the keyframe (snappy start).
* **Linear (Remove Ease)** — resets keyframes to straight linear interpolation.

A **Custom** section is also available for a specific influence percentage and In+Out / In only / Out only mode, and a checkbox restricts any of the above to keyframes already selected per-property.

#### Keyframe Markers (`KeyframeMarkers.jsx`)
Drops a marker at every frame that has a keyframe, named after the propert(y/ies) animated there (e.g. `Position, Scale`). Choose **layer markers** (placed directly on each selected layer — the default) or **comp markers** (placed on the composition's timeline, prefixed with the layer name, e.g. `Logo (Position, Scale) | Text (Opacity)`). With **"Surface keyframes from inside pre-comps"** (on by default), a pre-comp layer also gets markers for the keyframes animated on its *nested* layers — converted to the outer timeline and labeled with their path (e.g. `Logo > Circle (Position)`) — so you can see where the animation is without opening the pre-comp. Multiple keyframes landing on the same frame are combined into a single marker instead of stacking duplicates, and re-running the script won't duplicate text already present in a marker. Choose between the active composition only or every composition in the project (including pre-comps) in one pass, optionally restrict to selected layers or already-selected keyframes, and toggle whether property names are included in the marker text.

#### Audio Fade (`AudioFade.jsx`) · v1.0
Guide: [`guides/AudioFade_GUIDE.txt`](guides/AudioFade_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#audio-fade)

![Audio Fade](images/audio-fade.jpg)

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

#### PrecompKit (`PrecompKit.jsx`) · v2.3
Guide: [`guides/PrecompKit_GUIDE.txt`](guides/PrecompKit_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#precompkit)

![PrecompKit](images/precompkit.jpg)

Tidies heavy comps by precomposing related layers without changing the picture. Two tabs:
* **Auto Group** — **Find** suggests groups (your selection, Illustrator groups, parent + children, same name, same timing, label colour, close together) and changes nothing. Groups that could change the picture are refused with the reason written out (locked, adjustment, cameras and lights, expressions that would read another layer inside a precomp, a visible layer in between…). Tick what you want and press **Make**.
* **Precompose** — the selected layers become one precomp.

Parents, children and track mattes always stay together; blending modes keep working (Collapse Transformations on the new layer); all-3D groups keep the comp's camera and lights. Options: crop to the content with a margin, keep top nulls in the main comp (a linked copy drives the layers inside), bake expressions to keyframes first. Every Make is one Undo; Find runs in short steps, so After Effects stays responsive on large comps.

#### SocialFormatsPro (`SocialFormatsPro.jsx`) · v3.2.2
Guide: [`guides/SocialFormatsPro_GUIDE.txt`](guides/SocialFormatsPro_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#social-formats-pro)

![SocialFormatsPro](images/social-formats-pro.jpg)

One master comp, every social format, and a check against the apps' buttons. Two tabs:
* **Formats** — 9:16, 4:5, 1:1, 3:4, 16:9, 2:3, 1.91:1, 4:3 or any custom size. Scale Fit, Fill, Fit inside the safe area or 100 %; layers named bg, logo and disclaimer get their own placement (fill the frame, safe-area corner, safe-area bottom), everything else hangs on one null. Optional safe-area guide, platform overlay on 9:16, Render Queue, and a report of text, logo and disclaimer layers outside the safe area or under a button, with the time. Re-runs get numbered names; one Undo.
* **Safe Zones** — TikTok, Instagram Reels, Instagram Stories, YouTube Shorts and Meta ads drawn on any vertical comp as guide layers that never render; View switch; check of the selected layers.
* **New in v3.2.2** — safe-area presets (Studio, Meta Reels Ad with or without disclaimer, two TikTok In-Feed presets) shared by guide, placement and check; a format is Done only when every text, logo and legal layer, also inside precomps, passes in every frame where it must be readable; Render Queue only for Done comps, guides off and read back; removing an overlay never deletes a comp.

#### SocialFormatsPro_AI (`SocialFormatsPro_AI.jsx`) · Illustrator · v3.1
Guide: [`guides/SocialFormatsPro_AI_GUIDE.txt`](guides/SocialFormatsPro_AI_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#social-formats-pro-ai)

![SocialFormatsPro_AI](images/social-formats-pro-ai.jpg)

The Illustrator twin, same sizes, safe areas and platform table. **Formats** copies the active artboard into new artboards (your artboard is not changed), with the bg / logo / disclaimer rules, non-printing safe-area boxes and a check with "Select only the !!". **Safe Zones** draws the platforms on every 9:16 artboard on a locked, non-printing layer. Run it with *File > Scripts > Other Script…*.

#### SmartProxyAnalyzer (`SmartProxyAnalyzer.jsx`) · v1.8
Guide: [`guides/SmartProxyAnalyzer_GUIDE.txt`](guides/SmartProxyAnalyzer_GUIDE.txt) · [Video](https://panlamb.github.io/portfolio/tools/#smart-proxy-analyzer)

![SmartProxyAnalyzer](images/smart-proxy-analyzer.jpg)

Finds the pre-comps that slow a big project down and turns them into proxies without stopping you. **Scan** gives every comp a Heaviness Score (effects, 3D, lights, 4K footage, nesting…) and lists them heaviest first. **QUICK PROXY** picks the heavy pre-comps and renders them to ProRes 4444 with alpha in the background (aerender, a second After Effects process), then switches each proxy on by itself. A fingerprint of everything that changes the picture marks a proxy **stale** when the comp changes. Proxy files are listed in a `_Proxies` folder and proxied comps and their layers take the Fuchsia label. Toggle, Relink Missing, Clean Unused Files, and an automatic check that the final render uses *Use No Proxies*. Long jobs run in ~150 ms steps with progress and Esc, so After Effects stays responsive on large projects. Tested on Windows; the same ExtendScript runs on macOS.

---

### Installation

**Illustrator script (AI → AE Prep):** open your file, then *File > Scripts > Other Script…* and pick `AI_to_AE_Prep.jsx`.

**After Effects panels:**
1. Download the `.jsx` files from this repo (or the zips on the [Tools page](https://panlamb.github.io/portfolio/tools/)).
2. Place the `.jsx` files in your After Effects **ScriptUI Panels** directory:
   * **Windows:** `C:\Program Files\Adobe\Adobe After Effects <version>\Support Files\Scripts\ScriptUI Panels\`
   * **macOS:** `/Applications/Adobe After Effects <version>/Scripts/ScriptUI Panels/`
3. Restart Adobe After Effects (or refresh scripts).
4. Launch them from the top menu under **Window > [Script Name].jsx** and dock them anywhere in your workspace.

---

### Terms of use
Free to use in personal and commercial projects. Please don't resell or re-upload the scripts; link to this repo or to
[panlamb.github.io/portfolio/tools](https://panlamb.github.io/portfolio/tools/) instead. Full terms in [LICENSE.md](LICENSE.md).

### Bugs and ideas
Open an [issue](../../issues) with a short description and a screenshot, or email panos.lambrakis@gmail.com.
If you find these useful and wish to support future updates, tips are appreciated via [Gumroad](https://8604769003016.gumroad.com/).
