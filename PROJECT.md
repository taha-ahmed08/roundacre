# Little Orbit project guide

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

Follow the [README](README.md) to build and launch. The globe menu opens **Edit Planet…**. Drag to rotate, Shift-drag to move the center, and scroll or use +/− to resize. Press **0** to restore the original composition. Escape or switching to another app ends editing. While editing, the primary display is temporarily covered by a normal interactive window.

### Implementation

- **macos/build.sh** runs the wallpaper variant of **build.mjs**, compiles Swift for the host architecture, packages the offline HTML and **macos/Info.plist**, then signs the local app ad hoc. Generated files stay under **build/**. The wallpaper build leaves **index.html** alone.
- **macos/main.swift** hosts one WKWebView in a borderless AppKit window one level above the desktop background and below Finder icons. It ignores mouse events and cannot become key outside editing. The app runs from the menu bar without a Dock icon. It does not change the saved system wallpaper or install global input hooks.
- **src/main.js** shares the renderer and camera between builds. The wallpaper build hides the header and footer and accepts native pause, resume, reset and finish-edit commands. Position uses fractions of the display size. The WebGL canvas is sized around the planet.
- Interaction uses display-paced frames. Idle animation waits 67 ms between frame requests, or 225 ms in Low Power Mode. Reduced Motion suppresses idle animation. Manual pause, display sleep, inactive sessions and full occlusion reported by AppKit suspend rendering outside editing. Editing temporarily resumes a manually paused scene.

### Verification and limitations

Run the following in a logged-in graphical session after building. Quit any running copy first. The test briefly enters edit mode and exits automatically.

```sh
"build/Little Orbit.app/Contents/MacOS/LittleOrbit" --check
```

On arm64 macOS 26.6.2, compilation and local signature verification passed. The native check confirmed primary-screen bounds, desktop ordering below icons, input flags before and after editing, WebGL 2 with no reported GL error, hidden browser UI, rendered center pixels and a stable frame count during pause. The launched wallpaper surface was visually inspected.

Only the primary display is targeted. The app requests all Spaces, but full-screen apps, Show Desktop, Stage Manager and lock screens can obscure it. The app runs until quit and adjustments reset at relaunch. Distribution signing, notarization and login startup are outside M1.

Manual checks still include Finder icon dragging, Dock interactions, edit gestures, switching Spaces, sleep/wake and display changes. CPU, GPU and battery impact have not been benchmarked. Other macOS versions and Intel builds are unverified.

## Milestone roadmap

| Milestone | Status | Scope |
| --- | --- | --- |
| M0 | Approved | Browser prototype, visual design, and camera controls |
| M1 | Approved (v0.2.0) | macOS wallpaper integration and view controls |
| Later milestones | Unscheduled | Candidate work includes inventory, object placement, persistence, and progression |

M1 adds no new scene assets, inventory or object placement.
