# [RoundAcre](https://github.com/taha-ahmed08/roundacre)

RoundAcre is a miniature 3D farm planet available as a macOS live wallpaper and an offline browser prototype.

## How to Edit Your World

The editor opens automatically the first time. While RoundAcre is running, you can return in either of two ways.

![RoundAcre globe in the macOS menu bar, highlighted in orange](docs/globe.png)

- **Menu bar** — Click the globe at the top right of your screen, then choose **Edit World**.
- **Spotlight** — Press **⌘ Space**, type **RoundAcre**, then press **Return**.

## macOS wallpaper

For the Apple Silicon 1.0 preview, follow the [installation guide](INSTALL.md). See [release notes](RELEASE_NOTES.md).

### Building from source

Open **build/apps.noindex/RoundAcre.app** if already built. From a fresh checkout, use macOS 13 or later with Xcode Command Line Tools, Node.js and npm. Run from the repository root.

```sh
npm ci
bash macos/build.sh
open "build/apps.noindex/RoundAcre.app"
```

Open the globe menu and choose **Edit World → Settings → Desktop** to change the wallpaper framing. Drag to rotate, Shift-drag to reposition, and scroll to adjust size. Click Done to restore click-through mode. Settings also includes backgrounds, lighting, weather, motion and local world import/export. Quit through the globe menu to reveal your existing wallpaper.

Settings → Desktop defaults to Primary Display. Choose a connected screen or All Displays. Under All Displays, use Adjust to select the screen whose position and scale you want to change. Run `node --test tests/world.test.js` for the spherical editing tests. See [PROJECT.md](PROJECT.md) for limitations and test instructions.

## Browser launch

Download or clone the repository and open **index.html** in Safari or Chrome with WebGL 2 enabled. The file runs offline on its own. No server or installation is required.

## Edit the planet

Choose **Edit World** on macOS or **Edit world** in the browser. Drag empty terrain or the background to orbit and scroll to zoom. Click a prop to select it. Drag it directly and release on green to move it. A blocked drop returns it to its starting point.

- Open **Build** and choose a thumbnail from Buildings, Nature, Animals, Terrain or Decorations. Click to place on green. Keep clicking to place more copies, then press **Esc** to stop. Red means a location is blocked.
- Under **Terrain**, drag with **Draw path** and **Erase path**. Each stroke is undoable. Drag from the star field to orbit while using a brush.
- Use **Terrain → Water** to draw rivers or fill a lake with overlapping strokes. **Erase water** restores land. Under **Decorations**, drag with **Fence** and return to the first post to close a loop. Exit the tool to select and delete a run.
- Drag with **Buildings → Jetty** to draw decks over land and water. Release near another deck to join. Blocked strokes keep the valid portion.
- Open **Settings → Rotation** for Standard, Free Rotation or an axis lock. Click terrain or a prop and choose **Set as Top** to change the orbit axis.
- Use **World → Choose World** to switch between Spring, Summer, Autumn and Winter. Animals return to their placed positions while editing.
- Click an existing object to reveal rotation, duplication and deletion controls.
- Use **Q** and **R** to turn the selection or preview in 15° steps. Use **Delete** to remove a selected object.
- **Undo** and **Redo** step through edits. **World → World Options** offers **Restore Starter World**, **Clear World** and **Randomize World**. Each asks for confirmation and can be undone.
- **Esc** cancels a preview. The checkmark leaves the editor. Confirmed edits and framing save locally per season. Browser saves depend on storage permissions and the page origin.

## Browser features

- Explore rolling meadows, ponds, winding paths, cottages, orchards, and farm animals.
- Watch windmill sails turn and chimney smoke drift under soft lighting. Reduced motion pauses both effects.
- Drag to rotate through 360° and scroll or pinch to zoom. Arrow keys and +/− also work.
- Press **F** for a full-screen view, **Esc** to exit, or **0** to reset the view.

## Rebuild from source

With Node.js and npm installed, run `npm ci` followed by `npm run build`. This regenerates `index.html`.

Run `node --test tests/world.test.js` for the spherical editing tests. See [PROJECT.md](PROJECT.md) for the approved design, architecture, and roadmap.
