# RoundAcre project guide

## M0 requirements

The approved baseline is tagged **v0.1.0**. M0 delivers a lightweight, self-contained WebGL 2 prototype that opens offline. The scene has a fixed layout and supports smooth, unrestricted rotation, scroll and pinch zoom, and a reset to the opening view.

At desktop size, the planet should occupy approximately 25–35% of the viewport width in the opening view. Keep the interface minimal and allow a clear full-screen view. The globe stays still between gestures while windmills and chimney smoke provide subtle motion. Respect the system reduced-motion preference.

## Approved visual direction

The planet should feel like a cozy, handcrafted low-poly miniature floating against a dark navy star field. The opening view frames a red-roofed cottage above a duck pond, with a windmill to the right. Winding ochre paths connect grassy hills, turquoise ponds, cottages, and pastures.

Use warm cream walls, tiled roofs, lit windows, layered foliage, flowers, rocks, and expressive sheep, cows, chickens, and ducks. Keep silhouettes readable at desktop scale and details legible when zoomed in. Use soft directional shadows and contact shading. Align every model with the local surface and check the whole sphere for floating objects or overlaps.

## Architecture

- **src/shell.html** defines the page, controls, and canvas layers.
- **src/main.js** assembles the Three.js scene, draws the star field, and manages the camera, lighting, animation, and input.
- **src/models.js** provides seeded randomness, local coordinate frames, and geometry helpers that combine static parts into indexed meshes.
- **src/terrain.js** generates the spherical terrain, paths, shorelines, and shading. Surface transforms use the radial direction and sampled terrain height.
- **src/village.js**, **src/animals.js**, and **src/garden.js** construct the original models. Placement routines share occupied areas to guide spacing.
- **build.mjs** bundles Three.js and the scene with esbuild into **index.html**, including the Three.js license. This generated file is tracked so a fresh checkout launches immediately. Keep it in sync with the source.

## M1 macOS integration

The wallpaper must reuse the approved M0 scene and lighting, hide browser controls, leave normal desktop input intact, and provide an explicit way to adjust rotation, position and scale. The offline browser prototype remains available for development.

### Build and controls

Follow the [README](README.md) to build and launch. Choose **Edit World → Settings → Desktop**. Drag to rotate, Shift-drag to move the center, and scroll or use +/− to resize. Press **0** to restore the original composition. Escape or switching to another app ends editing. While editing, the primary display is temporarily covered by a normal interactive window.

### Implementation

- **macos/build.sh** runs the wallpaper variant of **build.mjs**, compiles Swift for Apple Silicon on macOS 13+, packages the offline HTML and **macos/Info.plist**, then signs with the configured identity or ad hoc for local use. Generated files stay under **build/**. The wallpaper build leaves **index.html** alone.
- **macos/main.swift** hosts one WKWebView in a borderless AppKit window one level above the desktop background and below Finder icons. It ignores mouse events and cannot become key outside editing. The app runs from the menu bar without a Dock icon. It does not change the saved system wallpaper or install global input hooks.
- **src/main.js** shares the renderer and camera between builds. The wallpaper build hides the header and footer and accepts native pause, resume, reset and finish-edit commands. Position uses fractions of the display size. The WebGL canvas is sized around the planet.
- Interaction uses display-paced frames. M4 paces idle animation at 30 fps or 12 fps in Low Power Mode. Reduced Motion suppresses idle animation. Manual pause, display sleep, inactive sessions and full occlusion reported by AppKit suspend rendering outside editing. Editing temporarily resumes a manually paused scene.

### Verification and limitations

Run the following in a logged-in graphical session after building. Quit any running copy first. The test briefly enters edit mode and exits automatically.

```sh
"build/apps.noindex/RoundAcre.app/Contents/MacOS/RoundAcre" --check
```

On arm64 macOS 26.6.2, compilation and local signature verification passed. The native check confirmed primary-screen bounds, desktop ordering below icons, input flags before and after editing, WebGL 2 with no reported GL error, hidden browser UI, rendered center pixels and a stable frame count during pause. The launched wallpaper surface was visually inspected.

M1 originally targeted the primary display. See M7.1 for display selection. The app requests all Spaces, but full-screen apps, Show Desktop, Stage Manager and lock screens can obscure it. The app runs until quit. M4 restores adjustments at relaunch. Distribution signing, notarization and login startup are outside M1.

See M7 and M8 for subsequent manual checks and performance measurements. The release targets Apple Silicon only. Other macOS versions remain unverified.

## Spherical world editing

### User controls

Enter **Edit World** from the macOS globe menu or **Edit world** in the browser. Normal wallpaper mode remains click-through and hides all controls. **Settings → Desktop** handles Shift-drag and wallpaper scale. World editing temporarily centers the globe with its own zoom. Returning to the wallpaper restores its position and scale and retains the current rotation.

| Intent | Action |
| --- | --- |
| Select | Click a visible object. Gold marks the selection. Click bare terrain to clear. |
| Orbit safely | Drag empty ground or the star field to orbit. During a pending duplication or new placement, dragging still orbits. Scroll to zoom. |
| Place | Open **Build**, choose a thumbnail and click to place on green. The prop remains armed for repeated placement. Red indicates a conflict. |
| Move | Drag a prop directly. Release on green to commit once. Red, off-globe drops, Escape and pointer cancellation restore its starting pose without adding history. |
| Duplicate | Choose Duplicate or press **D**, then click a valid location. |
| Turn | Use the curved arrows or **Q** / **R** for 15° steps around the object's up axis. |
| Delete | Select an object and use **Delete** or Backspace. |
| Undo or redo | Use the toolbar, **⌘Z** or **⇧⌘Z**. Ctrl shortcuts also work. |
| World | Select a season card to switch worlds. Randomize World and Clear World require confirmation and create one undo step. Reset View affects only the camera. |
| Exit | Escape dismisses the open panel or cancels a tool first. The Done checkmark exits directly and discards any unconfirmed preview. |

### Drag and world management

A five CSS pixel threshold separates selection from movement. The press location determines which object to grab. The pointer keeps its initial offset from the surface anchor. During movement the editor updates the original vertex and normal ranges plus any animated attachment. A color ring and text show clearance. The original starter buffers remain immutable. Release commits the pose and recalculates contact shading.

Clear World removes all scenery, paths and water, retaining the rolling grassy surface. Randomize World replaces terrain and scenery together. Undo and redo retain the generated layout. Starter worlds remain internal for first launch.

### Scene model and constraints

- **src/world.js** records the vertex and index ranges of 2,218 starter objects in 20 categories. Each has a stable ID, an anchor, a quaternion, a footprint and optional animation and shade samples. Cottages include their chimneys, windmills include their sails, and each fence run moves as one object. Paths, hills and pond shapes are terrain.
- **src/editor.js** converts pointer coordinates relative to the WebGL canvas into rays. Visible triangle ranges resolve to owners. Terrain intersections supply actual mesh positions and interpolated normals in planet coordinates. Quaternion transport carries orientation across the poles without a longitude seam.
- The static geometry remains batched. Placement previews use a separate temporary mesh. Confirmed edits update the batch, moving parts and contact shading. History retains up to 80 edits using shared object records. New edits clear the redo branch.
- Placement follows continuous surface coordinates and checks terrain suitability. Clearance uses approximate circular footprints and multiple samples along fences. Ground cover can sit beneath scenery. Overhanging branches, roofs and sails can intersect, and broad rigid models may clip steep slopes. Large buildings may require clearing space first.
- M4 saves confirmed changes locally. World replacement always starts with fresh terrain. Undo and redo retain the terrain edits of the previous layout.

### Verification

Run `node --test tests/world.test.js` after `npm ci`. The tests compare approved M1 mesh buffers, check 264 latitude/longitude samples plus both poles and eight near-pole samples, reject far-side selections, and exercise editing, branching history, animation ownership and shade restoration. Rebuild the app before running the native check above.

M2.1 browser checks covered dragging a hen, a blocked drop onto a cow, single-step undo, background dragging, confirmation cancellation, blank terrain, randomization and starter restoration. Seven automated tests passed, including direct movement at both poles, rollback and world replacement history. The arm64 native check verified the editor opened, closed via its WebKit bridge, and returned to a rendered click-through desktop with controls hidden. Full interactive gesture testing was performed in the browser. The M1 platform limitations remain.

## M3 inventory and terrain

### Interface

The floating toolbar holds Build, Undo, Redo, World and a Done checkmark. Build and World are mutually exclusive popovers. Click the active button again, click outside or press Escape to collapse a panel. Rotation, duplication and deletion appear only with a selection. Wallpaper mode hides the entire editor. Desktop adjustment now lives under Settings.

**src/inventory.js** renders and caches thumbnails on first use with a temporary Three.js renderer. It uses the original model geometry, both cottage palettes, the windmill rotor and small 3D patches of the terrain material. It releases its WebGL context after rendering. Only the current category appears in the scrollable grid. The five tabs are Buildings, Nature, Animals, Terrain and Decorations. Placement has no inventory counts or artificial quantity limits. Each copy still consumes memory and geometry.

### Drawing refinements

Build and World share the same gold button treatment. Starter water highlights remain visible as fixed scenery. Ripple is excluded from the inventory, selection, duplication and random generation.

- **Terrain → Water** paints a continuous channel. Join strokes or brush adjacent strips to widen a lake. **Erase water** locally restores land, including in existing ponds. Samples combine by signed distance with the original water field. All connected water uses the same spherical level and sand shader. The editor protects buildings, trees, fences and animals and clears small ground details during painting.
- **Decorations → Fence** draws connected posts and rails. Follow a curve, return near the first post to close a loop, or start and finish near existing posts to snap. **src/fence.js** samples the terrain along the stroke. Water, occupied locations and retracing rails are blocked. Exit the brush, select a drawn run and choose Delete to remove it. Drawn runs are terrain-bound and edited by deleting and redrawing.
- Each completed stroke is one history entry. Escape cancels a pending stroke. M4 keeps the valid part of a blocked stroke. Brush widths and snapping tolerances are fixed in world units.

### Terrain editing

- **Water** is the only tool for adding water. Paint overlapping strokes to form a pond. The terrain reader still accepts earlier pond centers alongside brush strokes. Erasing or redrawing water preserves the original center records and supports undo and redo.
- **Draw path** and **Erase path** paint signed distances directly on the terrain vertices. Drag connected strokes, including across face boundaries and poles. The eraser works on original and drawn paths. Pebbles are separate editable objects. Start a drag on the sky to orbit with a brush active. Escape cancels the current stroke or exits the tool.
- Placement checks include animal habitat, boardwalk clearance, and building clearance from water in both placement orders. Checks use approximate footprints. Paths avoid water and buildings. Terrain detail is limited by the original mesh resolution.
- **src/world.js** includes the pond centers, path samples and base layout in history. Each finished brush stroke is one undo step. Restoring, clearing and randomizing reset terrain edits. M4 adds independent local saves.

### M3 checks

Twelve Node tests passed, including starter mesh comparisons, water and building exclusions, pond edits on all three base layouts, a path through a pole, local erasure, terrain history across object edits and world replacement, polar water strokes and curved fence closure. Browser checks also verified joined waterways, erasure, fence joins, deletion and undo. Browser checks covered the five categories, contextual controls, repeated placement, dragging, regeneration, ponds, connected paths and partial erasure. The arm64 app built and passed local signature verification. The native smoke test exercised all five tabs, checked generated preview images and confirmed hidden editor UI, desktop click-through, rendered pixels and paused frame count. Individual terrain gestures were tested in the browser.

## Permanent Git workflow

1. Start each milestone from the current approved `main` on its own branch. Keep unrelated work intact.
2. Build and test, update documentation, review the staged files for secrets and generated artifacts, then commit and push the milestone branch autonomously. Never commit secrets or force-push.
3. Stop for user approval. Only after approval, merge into `main`, tag the approved release with the next version, push the branch and tag, and verify the remote refs. Keep earlier release tags intact.

## Milestone roadmap

| Milestone | Status | Scope |
| --- | --- | --- |
| M0 | Approved | Browser prototype, visual design, and camera controls |
| M1 | Approved (v0.2.0) | macOS wallpaper integration and view controls |
| M2 / M2.1 | Approved (v0.3.0) | Spherical editing, direct dragging and world management |
| M3 / M3.1 | Approved (v0.4.0) | Inventory, compact editing controls, ponds and connected paths |
| M4 | Approved (v0.5.0) | Drawing, rotation, local saves, animal behaviour and seasonal worlds |
| M5 / M5.1 | Approved (v0.6.0) | Wallpaper personalization |
| M6 | M1–M8 approved | Shared Build catalogue and asset expansion |
| M7 / M7.1 | Approved (v0.7.0) | Performance, stability, multiple displays, local weather and world generation |
| M8 | Complete (v1.0.0) | Apple Silicon packaging and login startup for v1.0 |

## M4 checkpoints

1. **Drawing** — Build → Buildings → Jetty draws boardwalks on land and water. Start or end near a deck to join. Delete and redraw individual runs. Water, paths, fences and decks sample the arc up to the first obstruction, then resume from the last valid sample. Release keeps that progress as one edit. Escape cancels. Checks use foundation dimensions, trunks and sampled runs. The original dock remains a starter prop.
2. **Rotation** — Standard defaults to local yaw and screen tilt through both poles. Click ground or select an object and choose Set as Top for a new axis. Free Rotation restores trackball rotation and inertia. X, Y and Z lock screen axes. Drag vertically for X and horizontally for Y or Z. Shift + arrow keys step by 1°. Reset View restores the original axis.
3. **Persistence** — Each season has separate layout and view records. Committed edits save immediately. View changes are debounced and flushed on exit. Browser saves use localStorage per origin (file URL support varies). The app atomically writes JSON under `~/Library/Application Support/Little Orbit`. The native check uses an isolated temporary directory. Saves reference deterministic template IDs and rebuild drawn geometry from control points. Undo history and unconfirmed previews stay in memory.
4. **Wildlife** — Idle movement updates animal vertex ranges on every rendered frame. Timed route keyframes ease through short turns and stops. Distance traveled drives leg and hop cycles. Windmill and chimney animation functions are unchanged. Short local routes reserve space and test terrain, continuous fence rails, obstacles and other animals. Animals return to their authored locations on entering the editor. Reduced Motion disables roaming. Baked contact shading remains tied to the home point while cast shadows follow the animal.
5. **Seasons** — A season card in World loads a separate editable layout and view. The World action row clears or randomizes only that season. Summer opens first. The original source buffers remain unchanged. Summer keeps the village, terrain, lighting and vegetation, replaces two cows with horses and removes hens to satisfy the four-species limit.

| Season | Animals | Appearance |
| --- | --- | --- |
| Spring | Rabbit, butterfly, chick, bee | Fresh grass, pink blossoms, drifting petals |
| Summer | Cow, sheep, duck, horse | Original meadow, orchards and duck ponds |
| Autumn | Fox, squirrel, hedgehog, owl | Gold and orange foliage, pumpkins and fallen leaves |
| Winter | Reindeer, polar bear, penguin, Arctic fox | Snow, frosted foliage and ice over editable water |

**src/seasons.js** configures palettes, wildlife, decorations and particles. **src/wildlife.js** generates the extra templates. **src/life.js** handles animation and route checks. **src/orbit.js**, **src/drawing.js** and **src/saves.js** handle view rotation, brush sampling and serialization. Keep template ordering and terrain grid resolution stable or migrate versioned saves. Switching seasons resets the undo stack. Browser and app saves are separate. Storage failures show a warning in the editor.

### M4 verification

- 22 Node tests passed, including blocked strokes and resumed drawing, connected docks, rotation at poles, animal habitat and enclosure checks, four-species inventories and generated populations, and terrain and randomized layout round trips.
- Browser checks covered seasonal appearance and animal thumbnails in all four worlds, clearing Autumn, drawing a channel with a two-run dock, reloading, restoring the starter and switching back to Summer.
- The arm64 app passed signature verification and the native check. The check clears an isolated Winter world, saves an axis lock, reloads WebKit from disk, verifies the active season and rotation mode, returns to Summer and checks click-through, pixels and paused frames. This exercises renderer reload within the host. Full OS logout, power consumption and long-running animation have not been measured.

### M4 rotation refinement

Settings → Motion includes **Auto-Rotate** (off initially) and **Rotation Speed**. Slow, Normal and Fast turn 1°, 3° and 6° per second respectively. The default is Slow. M5 migrates these app-wide preferences from UserDefaults. Each world's local top, view and manual mode remain independent. Automatic yaw preserves tilt, position and scale. It stops during both editing modes, pause, sleep, occlusion and Reduced Motion. Resuming starts from the displayed pose without accumulating missed time.

The native check sampled Fast rotation for about 1.2 seconds on Apple Silicon. It observed 37 frame intervals, a maximum gap of 35 ms and no skipped animal buffer updates. Pause held the frame counter steady. Tests also check short turns, stride continuity and axis stability across simulated 12–120 Hz timing. This short sample does not establish sustained performance or battery cost.

## M5 wallpaper personalization

The macOS menu contains only **Edit World** and **Quit RoundAcre**. Open the toolbar gear to change preferences. Settings apply across seasons. Framing and world contents remain independent per season. Restore Defaults resets personalization and the active view while retaining world edits.

| Category | Behaviour |
| --- | --- |
| Background | Space uses the approved stars at 100% density and brightness. Solid and Gradient have colour pickers. Image stores a local JPEG copy up to 2560 pixels on its long edge. The native macOS option reads a static primary-display image when available. Dynamic or inaccessible wallpapers may be unavailable or differ from the current desktop. |
| Lighting | Automatic follows local time. Sunrise, Daytime (default), Sunset and Night lock a palette. |
| Environment | Optional weather and Follow calendar seasons are off by default. |
| Rotation | Standard (default), Free Rotation, Vertical Only, Horizontal Only and Roll Only. The underlying per-world mode IDs are unchanged. |
| Living World | Villagers, boats, animals, daytime butterflies and night fireflies. |
| Motion | Environment switch, Pause Animation, Auto-Rotate and speed. Environmental motion includes weather, seasonal particles, windmills and smoke. |
| Desktop | Expand to preview actual framing, use the position and scale sliders or Shift-drag and scroll. Reset View restores the opening composition. Collapse to resume object editing. |
| World Data | Export the active season’s layout and terrain to local JSON. Import into the matching season. Validation precedes replacement and Undo reverses the import. Preferences and images stay local and separate. |

**src/settings.js** builds the accordion, handles files and creates weather particles only on demand. **src/main.js** coordinates the desktop preview, lighting, motion and idle rendering. **macos/main.swift** supplies native file panels and wallpaper access.

24 automated tests passed, including local lighting transitions and undoable import. The browser preview covered the settings layout, night lighting, window glow and restoring defaults. The signed arm64 build passed the isolated native check for menu contents, saved lighting, gradient and rain after reload, rotation, pause and desktop input flags. Manual verification remains for native file dialogs and individual macOS wallpaper providers.

### M5.1 Space and rotation

Manual rotation moved from the toolbar into Settings → Rotation. Automatic rotation remains under Motion. Settings → Background shows four independent switches only for Space. Shooting stars and asynchronous twinkling default on. Drifting planets and nebula clouds default off. After the first shooting star, the next appears after a 38–94 second break.

**src/space.js** overlays up to 24 glints on existing stars and reuses the environment clock. Pause, disabled environmental motion, Reduced Motion and native suspension stop updates. Low Power Mode reduces the update frequency. Changing backgrounds removes all overlays.

25 automated tests passed. The rebuilt arm64 app passed signature verification and the native smoke check, including rotation settings, effect toggles, gradient isolation, pause and click-through.

## M7 performance and stability

Terrain shading caches the affected vertices for each immutable contact patch in a weak map. Rebuilding a batch copies untouched geometry and rotates existing normals for moved props. Static lighting and camera parameters no longer need recalculation on every idle frame. A cleared scene with only Space overlays can animate without redrawing WebGL. Low Power Mode keeps the 12 fps idle target and slower background updates. AppKit suppresses duplicate power events and suspends the renderer when hidden, fully occluded, off the active Space, asleep or in an inactive session. Partial coverage may still render.

Malformed settings fall back per field. Invalid framing returns to the default view. The M8 native build tries the previous seasonal save for unreadable or invalid layouts. Without a usable copy, the affected season falls back to its starter. The next confirmed edit saves the replacement. Import validation happens before replacement, with Undo available on success.

### Measurements

Apple M5 Pro, two displays, default Summer, native WebKit, same profile harness on v0.6.0 and M7. Run `"build/apps.noindex/RoundAcre.app/Contents/MacOS/RoundAcre" --profile` for frame statistics in isolated five-second samples after warmup. M8 adds a fourth display sample. Editor means open without gestures. Eco requests Low Power Mode pacing through the bridge. The harness leaves system power settings unchanged.

| Mode | CPU % of one core | Footprint MiB | Device GPU % | Process energy rate mW | Frame gap p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wallpaper | 21.5 → 24.4 | 550 → 551 | 38 → 39 | 164 → 138 | 34 → 34 |
| Editor | 23.8 → 23.9 | 555 → 555 | 26 → 25 | 82 → 85 | 34 → 34 |
| Eco wallpaper | 14.0 → 13.7 | 555 → 555 | 17 → 16 | 64 → 58 | 84 → 84 |

Separate process sampling used macOS proc_pid_rusage v6 for the host and newly launched WebKit processes, summing CPU time, physical footprint and energy counter deltas. GPU percentages average eight IORegistry device samples and include other apps. WebKit did not provide a GPU timer. Process energy excludes whole-system battery draw. These are short observations with variable background load. A repeat editor run reached 48 ms p95. There is no consistent idle CPU or battery improvement. A timer-based scheduling experiment increased jitter and was removed.

The populated Summer rebuild benchmark averaged **41.1 → 10.4 ms** including **12.83 → 0.08 ms** for warm contact shading. Node timed 15 calls to Planet.apply with unchanged items and separately 15 calls to land.reShade with the same samples after warmup. These timings exclude GPU presentation and disk writes.

### Verification

- **Automated** — 27 Node tests passed, covering approved buffers, object edits, strokes, rotation, settings, animation, malformed records and export/import round trips with undo across all seasons.
- **Native** — Local signature and `--check` passed. Tests include seasonal save reload, deliberately damaged Summer data, editor controls, WebGL pixels, pause, desktop ordering and click-through. With two screens attached, the window targeted the primary, resized and restored bounds. The test hid and reopened the window and simulated sleep/wake and inactive-session notifications, checking frame suspension and recovery. It asserted all-Spaces and stationary flags.
- **Manual validation still required** — Full-screen coverage, monitor hot-plug and primary-display reassignment, Finder and Dock interaction, file picker workflows and sustained battery measurements. M7.1 adds secondary display support.

## M7.1 displays, weather and generation

- **Desktop** offers Primary Display (default), a named screen or All Displays. In All Displays, choose **Adjust** to edit one screen’s framing. Display UUIDs key independent positions and scales per season. A disconnected selected screen falls back to primary until it returns. AppKit reconciles windows on screen and Space changes.
- The editor owns saves. Additional desktop-level, click-through WebKit windows receive committed changes and have independent occlusion handling. Each extra display adds a renderer and memory cost. Animation clocks are local, so frames need not match exactly.
- **src/weather.js** uses one depth-tested batch in planet coordinates. Rain and snow fall radially to the sampled terrain. Leaves drift beside trees and require vegetation. Weather shares the environment clock and power controls.
- **src/generate.js** lays out a homestead or compact village facing an editable winding lane and connected approaches. It reuses the approved lakes and changes planting pockets, gardens, groves and seasonal herds. Randomization remains one undoable operation.

**Manual results** — The user confirmed physical sleep/wake, Mission Control and switching Spaces on M7. Physical cable hot-plug, changing the system primary and repeating those gestures with multiple wallpaper windows remain manual checks.

**Automated results** — 29 tests passed including eight seeds per season, connected approaches, undo, weather direction and vegetation dependence. The rebuilt signed app passed the native check on two connected screens. It exercised primary, all and specific display modes, secondary WebGL rendering, click-through flags, 100% and 75% independent scales, a shared switch to Spring, window resizing and simulated sleep/session recovery.

## M8 release — v1.0.0 complete

RoundAcre v1.0.0 requires Apple Silicon and macOS 13 or later. Intel Macs are unsupported. This release is ad-hoc signed and has not been notarized by Apple. Gatekeeper may block downloaded copies. Keep Gatekeeper enabled. Physical multi-monitor profiling, hot-plug and primary display changes, sustained battery testing and installation on a clean Mac remain unverified for this build.

The offline app bundles the renderer and RoundAcre.icns. Regenerate the icon from RoundAcre.svg with `bash macos/icon.sh` using librsvg and iconutil. Desktop → Launch at Login uses SMAppService.mainApp and reads the system registration status. The globe menu retains Edit World and Quit RoundAcre. Keep the bundle identifier and Application Support directory stable across updates.

After `npm ci`, run `bash macos/package.sh` on macOS. The ignored dist directory contains a drag-to-Applications DMG, ZIP, SHA256SUMS, installation guide and release notes. Only publish after approval. For future notarized releases set SIGN_IDENTITY to a Developer ID Application identity and NOTARY_PROFILE to a notarytool Keychain profile before packaging. Verify stapled artifacts and test a downloaded copy on a clean Mac before uploading.

All 29 automated tests passed. The local arm64 preview passed signature and archive checks, DMG mounting, installation into Applications, Spotlight indexing, launch, quit and restart. The installed app passed the native wallpaper and editor check including click-through, multi-display sync and save recovery. Existing data survived installation and restart with only an orientation change. No valid signing identity was available, so this preview is ad hoc and unnotarized. The user subsequently confirmed Launch at Login after restart. The service registration implementation and preference are unchanged.

### RoundAcre rebrand

The [RoundAcre repository](https://github.com/taha-ahmed08/roundacre) retains the existing history, branches and tags. The approved Homestead SVG supplies all ten macOS icon variants. Keep `local.littleorbit.wallpaper`, the existing Application Support path, browser prefix `littleOrbit.v1.` and SMAppService registration for upgrade compatibility.

The RoundAcre 1.0.0 arm64 DMG passed verification. The installed app passed the native check and appeared once in Applications via Spotlight. All 29 automated tests passed. Ten existing JSON records were checked after launch, allowing for live orientation updates. M8 and v1.0.0 are approved and complete.

### M8 final readiness review

- The editor serializes seasonal world writes and waits for WebKit replies after atomic disk writes. Each acknowledgement covers only the revision it saved. A failure keeps later edits pending, displays a warning in the editor and blocks world switching and normal quit until a successful retry. Export remains available. A crash or forced quit can still lose unsaved edits. Framing and preferences continue to use the existing separate files.
- The previous validated seasonal JSON is written to `<season>-backup.json` before replacing the primary. A missing or invalid primary triggers validation of that backup, automatic repair and a notice. Only the editor writes. Replicas receive confirmed layouts. Browser storage is unchanged.
- Navigation and native messages require the bundled wallpaper page in the main frame. World import checks file size before reading, then checks object and water counts, projected structure subdivisions and model vertices before committing. See INSTALL.md for thresholds. Local saves remain exempt from import budgets.
- Existing hints now explain release, Escape, object rotation and Set as Top in context. No panels were added. Launch at Login was manually verified after restart by the user.
- Development and staging apps live under `build/apps.noindex/` to keep Spotlight focused on the installed copy. The previous build was preserved. The release remains ad hoc signed pending Developer ID credentials and notarization.

#### Verification and profiling

32 Node tests passed. Native `--check` forced a failed atomic write in isolated storage, retried the pending edit, confirmed backup rotation, corrupted the primary and verified automatic repair after reload. It also exercised menu and editor controls, rendering, click-through, power recovery and rejection of an unrelated local navigation. The Node suite covers delayed acknowledgements, failure and retry, seasonal fallback, import budgets and normal import/export with undo.

The final profile uses the same four five-second Summer samples on both revisions with a 1.5 second warmup. The baseline used the pre-change renderer with the extended profiling harness. Low Power requests renderer pacing without changing system settings. Only one physical screen was connected, so the fourth sample uses a second partially offset wallpaper WebView on the same screen. Frame gaps describe the primary renderer. Device GPU samples include unrelated workloads. CPU and physical footprint sum the host and newly launched WebKit processes. Energy is the process counter delta per second, not a battery-life estimate.

Each cell shows the baseline → range across two final runs. CPU is a percentage of one core and GPU is device-wide. The test host used a 1512 × 982 point Retina screen. Process sampling used proc_pid_rusage v6 deltas and eight IORegistry GPU readings per mode.

| Mode | CPU % | Footprint MiB | GPU % | Energy mW | Frame gap p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wallpaper | 24.0 → 20.5–22.4 | 553 → 543–545 | 34.8 → 38.0–38.4 | 143.7 → 103.6–126.4 | 34 → 35–50 |
| Editor | 22.5 → 21.7–21.9 | 557 → 549–573 | 25 → 24.5–25 | 87.8 → 72.6–84.8 | 50 → 34–50 |
| Low Power pacing | 14.3 → 11.7–11.8 | 557 → 548–549 | 16.1 → 16–17.2 | 59.2 → 60.1–66.0 | 84 → 84–85 |
| Simulated second renderer | 37.0 → 36.0–40.9 | 937 → 938–946 | 35 → 31–35.6 | 348.8 → 274.4–295.8 | 34 → 34 |

Animal updates reuse transform objects and compute wing motion once per animal. Star glints skip unchanged 8-bit opacity values. Non-space backgrounds release the unused star bitmap (about 22.7 MiB of RGBA pixels at 3024 × 1964). The Space profile excludes this last saving. Canvas margins, shadows, pixel density and animation pacing remain unchanged. Wallpaper frame counts stayed at 157–158 per sample despite variable tail latency. Two renderers remain expensive. These short runs cannot establish sustained battery savings.

Reinstalled from the verified DMG and checked the installed bundle against its contents. Launch, normal quit and restart passed. All ten prior JSON records matched allowing for live orientation. Spotlight returned only /Applications/RoundAcre.app. Outstanding checks include physical multi-display profiling, hot-plug and primary reassignment, sustained battery use and downloaded installation on a clean Mac.

## v1.0.1 — Editor discovery, approved and complete

After WebGL is ready, a fresh installation opens Edit World once. A per-user launch marker prevents automatic reopening on subsequent launches. Existing JSON records identify upgrades so the app stays in wallpaper mode at login. Reopening the running app through Spotlight uses AppKit’s reopen delegate even when desktop windows are already visible. Requests during startup wait for the renderer. The globe menu retains Edit World and Quit RoundAcre.

The inspected Finder desktop window covered the entire 1512 × 982 point screen at the desktop icon level above RoundAcre. A hover button below Finder cannot reliably receive its click. Putting a clickable window above Finder could take input from icons, selections or desktop gestures. The wallpaper therefore remains fully click-through with no hover overlay, global input monitoring or new permission requests.

All 32 Node tests passed. The isolated native check exercised first launch, subsequent startup, upgrade detection, repeated reopen delegate calls, editor exit, desktop click-through and existing rendering and persistence checks. The ad-hoc signed build, DMG and archive checks passed. A live Spotlight invocation on the installed candidate remains a manual check.

### First-exit guidance

On the first transition from editor to wallpaper, the primary WebView shows an eight-second reminder about the globe menu and Spotlight. Returning to the editor dismisses it immediately. A per-user preference records display separately from world data. The existing wallpaper window ignores mouse events throughout. No panel, global input monitor or extra permission is needed.

The README, installation guide and prepared GitHub release notes show the highlighted globe. The image is a close-up rendered from the native AppKit status button with the same globe symbol, avoiding screen capture of unrelated menu items.

All 32 Node tests passed. The isolated native test verified the first hint and its absence on a subsequent exit, plus first launch, reopen handling, click-through and save recovery. The initial run ended before reporting lifecycle completion. A full rerun exited successfully including sleep recovery and navigation checks. DMG and ZIP checksums passed.

### v1.0.1 release documentation

The illustrated guides use cropped Finder, native status menu and editor captures. The GIF sequences annotated snapshots from an isolated native test run with the approved renderer and temporary worlds. It covers rotation, planting and moving a pine, drawing a path, switching to Winter and returning to wallpaper mode. The approved app, DMG and ZIP were unchanged.

## v1.0.2 — World menu, approved and complete

One compact panel above the toolbar replaces both nested menus. Four static WebP thumbnails captured from the actual starter planets keep the cards recognizable even for cleared worlds. The standalone browser and native builds embed them without extra rendering or network access. A gold outline and check identify the active season. Restore Starter, Randomize and Clear World reuse the existing confirmation and undo handlers. Outside clicks and Escape dismiss the panel. The opening animation respects reduced motion.

All 32 Node tests passed. Chrome checks covered 320, 390 and 1200 px widths, seasonal selection, dismissal and all three confirmations with undo. The ad-hoc signed arm64 build passed the isolated native check on one display, including seasonal recovery, click-through and sleep recovery. The installed app launched from Applications and the save directory matched the pre-install backup. Build and Settings are unchanged.

The v1.0.2 release includes the Apple Silicon DMG and ZIP, SHA256SUMS, installation guide and release notes. The illustrated guides and walkthrough show the new panel. Distribution remains ad-hoc signed and unnotarized.

## v1.1 performance audit — v1.0.2 baseline, no runtime changes

Apple M5 Pro, macOS 26.6.2, one physical display, default Summer, isolated storage. One short sample per condition. Compare trends only. The first four rows use installed release 2bfa2a6. Remaining rows use a separate temporary instrumented native copy. Editor samples are idle with the toolbar visible.

| Mode | CPU % one core | Tree MiB | Device GPU % | Process mW | Frames / 5 s | p95 gap ms |
|---|---:|---:|---:|---:|---:|---:|
| Visible wallpaper |21.5|544|35.8|130.1|157|34|
| Editor |20.9|547|24.5|67.8|158|34|
| Low Power pacing |11.3|548|15.1|61.4|63|99|
| Two WebViews, simulated |34.0|955|33.0|304.4|157 primary|34|
| Visible control |18.1|546|33.6|140.8|158|34|
| Fully covered |0.2|422|27.2|0.5|0|—|
| Animals off |16.4|553|32.8|128.9|157|34|
| Paused |0.1|439|30.0|0.2|0|—|
| Dense wallpaper |18.4|593|33.6|102.1|157|34|
| Dense editor |20.2|596|26.2|85.5|158|46|

### Reproduction and limits

- Run `/Applications/RoundAcre.app/Contents/MacOS/RoundAcre --profile` from Terminal. See `macos/main.swift` profile and power. After 1.5 s warmup, collect five seconds of primary renderer timestamps per BEGIN/END pair. These are frame callbacks, not presentation timestamps. The release profiler bypasses occlusion, requests 12 fps through the power bridge and offsets a second wallpaper WebView on the same screen. Physical Low Power Mode, multiple monitors and battery discharge still need hardware validation.
- Record WebKit PIDs before launch. At each BEGIN sum host and newly appearing com.apple.WebKit.* processes (four processes total, five with mirror). Sample proc_pid_rusage v6 before and after eight half-second IORegistry AGXAccelerator Device Utilization samples. Convert user plus system Mach ticks by mach_timebase_info, divide delta by elapsed time for CPU, sum final ri_phys_footprint and divide delta ri_energy_nj by elapsed seconds and 1e6 for mW. PID differencing estimates attribution. Avoid launching other WebKit apps. GPU figures are device-wide, including other windows. WebGL timer queries were unavailable. No per-app GPU or battery claim.
- For supplemental runs, use a disposable native copy with the same timing. Enable the production occlusion gate for an opaque full-screen window one level above the wallpaper and verify visible=false. Uncover, disable animals, then pause. Restore defaults for density. Append two copies of each starter Grass, Pebble, Flower, Shrub, Rock and Pine with unique IDs, rotating positions and orientations around Y by 0.18 and 0.36 radians. Import into temporary Summer, then enter the editor. This synthetic 6,340-object stress case allows overlaps.
- Count per-render work separately with Three.js renderer.info.autoReset disabled and info.reset() immediately before render. At 2,212 objects the primary view submits 32 draws and 578,960 triangles including shadows across all four release modes. Dense submits 32 draws and 1,119,936 triangles. Color pass alone measures 28 draws and 292,360 or 562,848 triangles. Mirror counts describe only the primary view. No frames during pause or full cover.
- After dense editing, repeat Winter then Summer via Planet.configure ten times per block, three blocks. Footprint reached 719, 736 and 755 MiB and remained 755 after another sample. Renderer counters returned to 28 geometries and one texture each time. This warrants a longer allocation trace. Allocator retention and delayed collection remain possible. No confirmed leak or repeated hidden rendering.

### Original optimization candidates

| Rank | Evidence and next experiment | Impact | Effort | Regression risk |
|---|---|---|---|---|
| 1 | Mirror added 411 MiB and 174.3 mW. Measure per-screen visibility and duplicate WebKit resources before trying shared rendering for identical views. Preserve independent framing. | High on multiple displays | High | High |
| 2 | Trace seasonal allocation growth and retained references before changing lifetimes. In src/world.js the catalog and Summer batch hold 6.93 and 6.82 MiB of attribute and index arrays, terrain another 2.13 MiB. These alone cannot explain total footprint. | Potentially high | Medium | Low for diagnosis |
| 3 | Profile the 2048² shadow pass and cache only when light, camera-dependent inputs and all casters are unchanged. Dense editor p95 reached 46 ms. Verify image parity during movement. | Medium | Medium | Medium |
| 4 | Profile animal vertex transforms and buffer updates in src/life.js. Disabling animals saved 1.7 CPU points in one comparison. Node Planet.tick averaged 0.91 ms active versus under 0.01 ms stopped over 900 ticks after 100 warmup at 30 Hz. | Modest | Medium | Medium |

Keep existing occlusion and pause behavior. Investigate the 99 ms Low Power p95 against its 83 ms target before changing scheduling. Repeat with matched background load and sustained runs before accepting any optimization.

## v1.1 P2 — seasonal memory, shadows and animation

Reused P1 on the same Mac. Only the seeded grid, tint inputs, grain, indices and base path samples are shared. Editable geometry stays local. Fresh terrain skips duplicate sculpt and path resets when no overrides exist. Animal poses use affine position writes. The shadow map is reused only during settled frames without moving casters. Edits, rotation, moving animals and turning windmills keep live shadows. Display architecture, suspension and save formats are unchanged.

- Ten Winter/Summer pairs in Node averaged 58.3 → 31.8 ms per switch. Native tree footprint after 10/20/30 pairs was 719/736/755 → 631/641/652 MiB. After rest it was 755 → 653 MiB. Growth remains and does not establish a leak.
- P1 Summer tick mean/p95 was 0.908/0.986 → 0.059/0.195 ms. Across all four seasons the combined hash of terrain positions, colors, indices and animal batch positions sampled every 30 ticks over 300 ticks at 30 Hz matched the baseline.
- With windmills removed and animals disabled, the same scene submitted 28 draws and 573,904 triangles while rotating, then required only 26 and 289,832 when stationary with smoke animating. Normal animated Summer remains 32 draws and 578,960 triangles. Dense editor p95 was 46 → 34 ms. Covered and paused runs both recorded zero frames.

| P1 → P2 | CPU % | Tree MiB | Device GPU % | Process mW | p95 ms |
|---|---|---|---|---|---|
| Wallpaper |21.5 → 21.2|544 → 542|35.8 → 37.4|130 → 122|34 → 34|
| Editor |20.9 → 21.5|547 → 546|24.5 → 24.5|68 → 74|34 → 34|
| Eco bridge |11.3 → 13.9|548 → 546|15.1 → 14.8|61 → 57|99 → 84|
| Simulated mirror |34.0 → 42.8|955 → 948|33.0 → 23.1|304 → 278|34 → 34|

These short runs show mixed CPU and energy results, particularly higher simulated mirror CPU. No general battery improvement is established. Physical multi-display and Low Power testing remain outstanding. All 33 Node tests and the rebuilt arm64 app's isolated native check passed, including save recovery, click-through and suspension recovery. Pending approval.

## v1.1 P3 — adaptive wallpaper rendering, approved

Native idle wallpaper targets 20 fps, or 10 under Low Power pacing. Auto-rotation and active precipitation retain 30/12 fps. Animation clocks still use elapsed time. Editor and browser pacing are unchanged and direct input bypasses idle deadlines. The planet backing ratio caps at 1.8 for wallpaper radii up to 210 points and 1.6 under Low Power. Larger normal views and the editor retain the original ratio. Stars, menus, lighting, shadows and geometry are unchanged.

Each WebView retains its own WebGL buffers to support independent framing and suspension. At 1512 × 982 the default planet buffer width fell from 1562 to 1405 pixels, or 1249 under Low Power. This reduces pixel count by 19% or 36%. Browser crop comparisons showed slightly softer fine edges under magnification. No renderer sharing or save changes.

P1 procedure repeated against P2 on the same Mac. Short runs include unrelated GPU activity.

| Mode | CPU % | Tree MiB | Device GPU % | Process mW | p95 ms |
|---|---|---|---|---|---|
| Wallpaper |21.2 → 17.1|542 → 517|37.4 → 32.9|122 → 96|34 → 51|
| Editor |21.5 → 20.9|546 → 553|24.5 → 24.1|74 → 78|34 → 34|
| Eco bridge |13.9 → 11.5|546 → 519|14.8 → 14.8|57 → 50|84 → 101|
| Simulated mirror |42.8 → 32.9|948 → 875|23.1 → 27.4|278 → 238|34 → 51|

Longer idle intervals reflect the lower targets. No editor energy or mirror GPU improvement claimed. All 34 Node tests and the rebuilt native check passed, including active rotation with animal updates, pause and hidden-window recovery. Physical multi-display, system Low Power and sustained battery validation remain outstanding.

## v1.1 P4 — Performance settings, approved

Settings → Performance → Wallpaper persists a global mode. Automatic defaults to P3 adaptive 20 fps (30 during rotation or precipitation) on AC, 15 on battery or fair thermal pressure, and 10 in Low Power Mode or serious/critical heat. Native power-source and thermal notifications update all displays. Manual choices override those hints. Editing restores full resolution and shadows, with active input bypassing the idle deadline. No menu bar or world format changes.

P1 native measurement procedure, default Summer, one display, five seconds per mode. Select each option in order and return to wallpaper before sampling. CPU and energy cover the host and new WebKit processes. These are short process measurements, not battery drain.

| Mode | Target fps | Ratio cap | Shadow side | CPU % | MiB | mW | p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Automatic, AC |20|1.8 small|2048|17.6|516|89|51|
| High Quality |30|native|2048|23.8|550|165|34|
| Balanced |30|1.8|1536|22.7|514|134|34|
| Battery Saver |10|1.25|1024|8.8|459|54|101|
| Automatic, simulated battery |15|1.6|1536|13.9|500|103|68|
| Automatic, simulated serious heat |10|1.25|1024|9.2|460|49|101|

Economy modes throttle space effects and use elapsed animation time. Battery Saver missed the under-5% CPU goal. A direct timer trial used 9.5–10.0% and was reverted. Physical unplugging, thermal transitions and sustained power use remain unverified. All 35 Node tests and the rebuilt native check passed, including mode reload, defaults, editor rendering, pause and background recovery.

### P5 — final efficiency pass

Balanced uses the existing 1.6 pixel ratio cap and 20 FPS for small, still views (radius ≤210 CSS pixels). Rotation, local weather and larger views retain 30 FPS. Editor and animation clocks are unchanged.

P1 native Summer single-display sampler, short process-tree samples (CPU %, MiB, estimated mW, p95 frame interval ms)

| Mode | CPU | Memory | Power | p95 |
|---|---:|---:|---:|---:|
| High Quality |13.9|550|252|34|
| Balanced, two runs |19.9–22.3|502|102–118|51–67|
| Battery Saver |10.0|461|47|101|

P4 Balanced measured 22.7%, 514 MiB and 134 mW. Memory and estimated power fell, but CPU varied and did not beat High Quality in this run. Short samples cannot predict battery life. Saver missed 5%. Disabling twinkle still cost 8.2%, forced compositing increased power and a timer experiment gave 9.8%. None retained. Existing demand rendering reached 0.1% CPU with animation disabled. A stationary camera alone still needs animated frames.

Spring skips 1,783 redundant foliage color copies (993,336 bytes saved). All four seasonal color hashes matched. All 35 tests and native check passed including pause, click-through and suspension recovery.

## v1.1.0 — build 110, released

P1–P5 approved. No further rendering changes. The P1–P5 memory figures are process-tree MiB (bytes divided by 1,048,576), including WebKit. Earlier summaries labelled these MB in error. The Spring allocation saving is 0.95 MiB.

Automatic is the fallback for old or missing preferences. P4 measured 17.6% CPU, 516 MiB and 89 mW at 20 FPS on AC. See P5 for final manual modes. Balanced lowered estimated power and memory but did not consistently beat High Quality CPU. Battery Saver measured 10% against a goal below 5%. Fully static scenes reached 0.1% CPU. A stationary camera still permits live animation. Background-only effects can run without drawing the planet and automatic lighting can wake every 30 seconds.

All 35 regression tests and the native check passed. Coverage includes adaptive budgets, mode persistence and reset, seasonal saves, editing, import, write failure recovery, stable paused frame count, hidden and sleep recovery and click-through. Two detected screens passed framing, selection and season sync. Physical hot-plug, primary changes, sustained multi-display performance, unplugging, system Low Power and thermal transitions, battery drain and clean-machine installation remain unverified.

Reinstalled and launched the signed Apple Silicon build from Applications. All 13 saved JSON files matched their pre-install SHA-256 hashes after launch. DMG verification, ZIP integrity and both SHA-256 checks passed. Ad-hoc signed, unnotarized. Published as v1.1.0.

## M6 / M1 — shared Build catalogue, approved

All seasons offer the same Build choices, including all 16 seasonal species, the original Hen, pumpkins and fallen leaves. The four-species lists still govern starters and random generation. Ducks and lily pads require water. Fences and jetties remain drawing tools. Ripples remain starter scenery.

**src/homestead.js** adds 15 models. Buildings includes a greenhouse, barn, gazebo, rose cottage, log cabin and fixed-span bridge. Nature includes a vegetable garden, crop field, birch, lavender and sunflower. Decorations includes a bench, picnic table, lantern and fountain. Bridges can cross water or dry paths and check clearance along the deck when turned. Seasonal finishes include changing foliage, snowy roofs and frozen fountain water.

Version 1 saves keep their original per-season asset indices. Append new templates after the existing entries and keep each season’s original prefix stable. Templates build geometry on demand and share it across copies. Build caches previews per visited category. The static batch, shared material, animation clocks, suspension and performance modes remain in use.

37 tests passed, covering all four catalogues, saved indices, imported objects, habitat, bridge collision and undo, seasonal generation and performance budgets. The native check passed including Winter previews, click-through, pause, lifecycle recovery and two-display sync. The reinstalled app launched with all 13 saved JSON files unchanged. No new power or dense-world benchmarks were run.

## Unified catalogue M2 — approved

Build searches across categories as you type. Star a tile to favourite it. The clock shows the last 12 distinct successful placements or drawing tools. Both lists persist across seasons in the separate catalogue record. Seasonal limits the view to native animals and seasonal decorations while leaving shared scenery available. Turn it off for the full catalogue. World retains the four cards and two confirmed actions, Randomize World and Clear World, with one undo step and normal seasonal autosave.

The old generator reused the same four lakes, one front lane and two lot patterns. **src/generate.js** now builds editable shores and lanes in a spherical frame facing the viewer, then places homes facing roads, planting clusters, furnishings, wildlife and a secondary settlement. Six styles vary density, landmarks, road shapes, planting and open space. The cap is 760 objects. Randomize stores ten recent seeds separately, avoiding recent styles and similar combinations of style, water side and road angle. This heuristic does not compare rendered images. Saved worlds retain actual terrain and objects.

[Review 12 generated worlds with their seeds](docs/generated-worlds.jpg). These are browser renders at the default orientation. To reproduce, configure the labelled season and call randomize(planet, seed).

All 37 tests passed, including seeds 1–24 per season (96 worlds) covering all six styles, distinct layouts, collisions, path clearance, bridge water and land checks, species, habitat, replay and undo. Browser checks covered search, favourites, filtering, recent placement and both World actions being present. The rebuilt native check passed including previews, filtering, pause, sleep recovery and two-display sync. After reinstall and launch, all 13 existing saved files matched their pre-install hashes. Performance modes remain unchanged. Comprehensive profiling is deferred to M9.

## Unified catalogue M3 — dynamic lighting and environments, approved

Settings → Lighting retains the original daylight and reads older Day preferences as Daytime. Automatic interpolates through peach sunrise from 05:00–07:00 and amber sunset from 17:00–19:00 local time. These are clock windows without location access. Windows and lantern glass use the shared emissive shader. Lighting changes leave backgrounds, shadow geometry and performance budgets intact. Twilight samples run every 15 seconds. Unchanged light values leave the renderer idle. Suspension stops the clock and resume refreshes it.

Settings → Environment → Follow calendar seasons is opt-in. The local calendar uses Northern Hemisphere seasons beginning March 1, June 1, September 1 and December 1. The primary renderer waits for editing to end, flushes changes and loads the independent seasonal save through the existing switch and display sync path. Manual choices remain available while editing. Turn off calendar switching to keep a different season on the wallpaper.

38 tests passed. A browser check simulated a calendar boundary during editing, save restoration, idle frame stability and one paused lighting redraw without a shadow refresh. The single-display native check passed including preferences, pause, click-through and suspension recovery. The reinstalled app launched with all 16 JSON files unchanged. Physical midnight rollover and multi-display calendar switching remain unverified. Profiling remains scheduled for M9.

## Unified catalogue M4 — Living Villages, approved

Build → Decorations offers Villager, Gardener and Rowboat in every season. Their templates follow the existing saved asset indices. Only explicit placement adds them. Worlds allow 24 villagers and 12 boats. Boats require hull clearance and stay still on Winter ice. Settings → Living World retains the Animals preference and controls villagers, boats and optional insects. Day butterflies and night fireflies default off and follow scene lighting.

Villagers prefer nearby path samples and can tend garden beds or crops, fish from shore and sit on accessible benches. Short excursions return home. The planner checks a direct route against terrain, obstacles and reserved corridors, so an obstructed destination may be skipped. Animal grazing, resting and sleep poses follow species and lighting. Activity uses the existing clock and batched vertex updates. At most one actor plans per rendered frame. Optional insects use one unlit batch near plants, capped at 12 butterflies or 24 fireflies. Editing and pause stop activity. No additional render loop or shadow pass.

All 42 tests passed including saved placement across seasons, habitat, destinations, fence blocking, sleep cycles and insect limits. Browser checks covered thumbnails, search, favourites, day/night insects and pause. The single-display native check passed including suspension recovery. All 16 saved JSON files matched after reinstall and launch. Comprehensive performance measurements remain deferred to M9.

## Unified catalogue M5 — advanced object customization, approved

Select one prop to change its size within asset-specific limits. Cottages, barns, greenhouses and cabins also expose roof and wall colours. Reset appearance restores original colours and size if the footprint fits. Fences and jetties retain their authored dimensions. Path and water draw and erase tools each offer 60–160% width.

Shift-click toggles group membership. Drag a member to move the group, Q/R to rotate around its centre, D to preview a copy, Delete to remove and Esc to cancel. Each confirmed group edit commits once. Anchors rotate together on the sphere, resampling elevations and rebuilding drawn runs. Collisions, water clearance and population limits are checked before committing. Shift-drag for Desktop adjustment remains separate.

Version 1 saves and exports optionally append appearance to prop records and width to water strokes. Old records default to authored size, colours and brush width. Path width is baked into the existing distance field. Shared vertex ranges mark paintable surfaces. Batched geometry carries the tints and uniform transforms, including scaled motion, footprints and shadows. No additional wallpaper draw calls are needed.

All 47 tests passed including legacy saves, import validation, customized actors, group rollback, drawn structures, undo, brush widths and 96 seeded worlds. The browser check covered contextual controls, group edits and width changes. Single-display native checks passed. The reinstalled app launched with all 16 saved JSON files unchanged. Comprehensive benchmarks remain deferred to M9.

## Unified catalogue M6 — advanced landscaping, approved

Build → Terrain adds Raise, Lower, Smooth and Flatten with adjustable size and strength. Repeat strokes for taller peaks or deeper valleys. Flatten samples the starting height. Grass paint restores the original grass. Dirt, Sand, Stone and seasonal Blossom, Clover, Leaves or Snow tint the existing vertices beneath paths. Click Waterfall on a high bank near water to add a static cascade. Click near its source again to remove it.

The original 37,446 terrain vertices and triangle indices stay fixed. A shared 9,602-point cube lattice samples radial offsets from −0.72 to +1.75 world units with shared seam values. Water keeps its original level and elevation fades near banks. Up to eight static waterfall sources share one optional mesh without casting shadows. They need a short downhill route into water and disappear if the bank becomes unsuitable. There is no flow simulation or stacked water levels.

Brush previews update the touched region. On release one undo entry captures the terrain and resampled props and runs. Steep foundation changes revert. Ground travel checks slopes and interpolates route normals. Existing paths follow the surface. Seeded generation adds ridges, valleys, rocky outcrops and painted shores, reducing relief if placement checks fail. Version 1 saves optionally include bounded height and paint buffers and waterfall anchors. Unedited worlds retain their previous format. No continuous terrain rebuilds or performance mode changes.

52 tests passed including seams, poles, bounds, cancellation, slope rejection, paint and elevation imports, object and fence heights, water level, cascades and seeded variation. Browser brush and undo checks and single-display native recovery checks passed. Reinstalled and launched with all 16 saved JSON files unchanged. Comprehensive performance measurements remain deferred to M9.

## Unified catalogue M7 — Personal World Gallery, approved

World shows saved worlds for the selected season. New starts empty. Rename retains the save ID. Duplicate copies the current layout and view. Delete requires confirmation and creates an empty replacement if the last world in a season is deleted. Clear, Randomize, undo and single-world import/export operate on the current world. Calendar changes return to each season’s last selection.

The shared version 1 gallery index in `src/gallery.js` stores names, stable IDs, active season and per-season selections. Legacy seasonal IDs reuse existing saves, backups and views in place. Changes flush edits before switching and persist new records before publishing the index. The gallery has its own fallback index. World files retain the existing v1 schema. The storage adapter in `src/saves.js` separates browser storage from native disk access. Only the selected world and recovery record are fetched on demand. Opening the gallery caches a 112 px preview of the active scene when needed. No additional render loop or website.

Validation passed with 54 Node tests, an isolated Chrome gallery walkthrough and native `--check` including duplicate/delete, seasonal switching, write failure, recovery and suspension. Rebuilt and reinstalled the signed app. All 16 existing JSON files matched their prelaunch SHA-256 hashes. Comprehensive benchmarking remains scheduled for M9.

## Unified catalogue M8 — static web app, approved

Run `npm ci` then `npm run build:web` and serve `dist/web` over HTTP(S). Only the self-contained index is hosted. WebGL 2 is required. The offline browser build (`npm run build`) and Mac build (`bash macos/build.sh`) bundle the same src/main.js, assets, editor and gallery. Shared changes ship on the next respective build. The native app retains its separate signing and installation workflow.

src/platform.js handles host messages, persistence and export. Browser viewing supports performance modes and suspends on hidden tabs. Hardware power signals, display selection, wallpaper access and login controls remain native. Browser worlds, backups, previews and settings use localStorage per origin and browser profile, subject to quota and site-data clearing. Use World Data export/import in the matching season to transfer between Mac, preview and production. No cloud sync, backend or account required.

Vercel Hobby project round-acre/roundacre connects to taha-ahmed08/roundacre. Feature pushes build previews. Production tracks main.

Checks passed for 54 existing Node tests plus the browser storage test, Chrome gallery, export/import, undo and corrupt-save recovery on reload, native --check and reinstall. All 16 installed JSON records were byte-identical after launch. M9 benchmarking remains deferred.

## M10 — RoundAcre 2.0.0, Mac build 200 and web

[Website](https://roundacre.vercel.app/) · [Release](https://github.com/taha-ahmed08/roundacre/releases/tag/v2.0.0). Shared M1–M8 validation carries forward. M9 comprehensive performance benchmarking remains deferred.

For each release update package.json, package-lock.json and the plist marketing version together, increment the Mac build number and regenerate index.html. The browser title uses the package version and native builds check version agreement. Test the shared engine on the feature preview and Mac. After approval merge into main for automatic Vercel production. Package the same revision with bash macos/package.sh, tag it and publish the DMG, ZIP, SHA256SUMS and notes. Verify the public site, latest-release link and downloaded hashes. Keep bundle identity and the legacy data directory unchanged.
