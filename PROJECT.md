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

## Milestone roadmap

| Milestone | Status | Scope |
| --- | --- | --- |
| M0 | Approved | Browser prototype, visual design, and camera controls |
| M1 | Pending definition | Agree on scope and acceptance criteria before implementation |
| Later milestones | Unscheduled | Candidate work includes macOS wallpaper integration, inventory, object placement, persistence, and progression |

No post-M0 functionality is included in this baseline.
