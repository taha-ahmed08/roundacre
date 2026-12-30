# Little Orbit

Little Orbit is a miniature 3D farm planet available as a macOS live wallpaper and an offline browser prototype.

## macOS wallpaper

Open **build/Little Orbit.app** if already built. From a fresh checkout, use macOS 13 or later with Xcode Command Line Tools, Node.js and npm. Run from the repository root.

```sh
npm ci
bash macos/build.sh
open "build/Little Orbit.app"
```

Choose **Edit Planet…** from the globe in the menu bar. Drag to rotate, Shift-drag to reposition, and scroll to adjust size. Press **Esc** to restore click-through wallpaper mode. The menu also offers **Reset View**, **Pause Animation**, and **Quit Little Orbit**. Quitting reveals your existing wallpaper.

The local build targets the primary display and keeps adjustments for this session. See [PROJECT.md](PROJECT.md) for limitations and test instructions.

## Browser launch

Download or clone the repository and open **index.html** in Safari or Chrome with WebGL 2 enabled. The file runs offline on its own. No server or installation is required.

## Browser features

- Explore rolling meadows, ponds, winding paths, cottages, orchards, and farm animals.
- Watch windmill sails turn and chimney smoke drift under soft lighting. Reduced motion pauses both effects.
- Drag to rotate through 360° and scroll or pinch to zoom. Arrow keys and +/− also work.
- Press **F** for a full-screen view, **Esc** to exit, or **0** to reset the view.

## Rebuild from source

With Node.js and npm installed, run `npm ci` followed by `npm run build`. This regenerates `index.html`.

See [PROJECT.md](PROJECT.md) for the approved design, architecture, and roadmap.
