# [RoundAcre](https://github.com/taha-ahmed08/roundacre)

RoundAcre is a miniature 3D farm planet available as a macOS live wallpaper and an offline browser prototype.

![RoundAcre walkthrough from the globe menu to editing a Summer world and switching to Winter](docs/tour.gif)

## How to Edit Your World

The editor opens automatically on first launch. When you finish, a one-time hint shows how to return.

- **Globe menu** — Click the globe at the top right of the menu bar and choose **Edit World**.
- **Spotlight** — While RoundAcre is running, press **⌘ Space**, type **RoundAcre** and press **Return**.

![RoundAcre globe and Edit World menu item highlighted](docs/menu.png)

![Editor toolbar with Build, season selection, settings and Done marked](docs/controls.png)

Drag the background to rotate. Choose **Build** to place a tree, then press **Esc** and drag the tree to move it. Under **Build → Terrain**, choose **Draw path** and drag across grass. Release to finish.

Open **World** and click a season. The gold check marks your active world. **Restore Starter**, **Randomize** and **Clear World** affect only that season. Each asks for confirmation and supports undo.

![World menu with Summer selected and three actions below the season cards](docs/world.png)

Press **Esc** or click outside to close the panel. Click the **checkmark on the toolbar** to return to your wallpaper.

## macOS wallpaper

In **Settings → Performance → Wallpaper**, leave **Automatic** on for adaptive rendering, or choose **High Quality**, **Balanced** or **Battery Saver**. Editing keeps full quality. Use **Pause Animation** for a still wallpaper.

[Download the latest release](https://github.com/taha-ahmed08/roundacre/releases/latest) for Apple Silicon and macOS 13 or later. The app is ad-hoc signed and unnotarized. Gatekeeper may block downloaded copies. See the [installation guide](INSTALL.md) and [release notes](RELEASE_NOTES.md).

Open the DMG and drag RoundAcre onto Applications.

![Drag RoundAcre left to the Applications folder](docs/install.png)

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
- Use **World** to switch between Spring, Summer, Autumn and Winter. Animals return to their placed positions while editing.
- Click an existing object to reveal rotation, duplication and deletion controls.
- Use **Q** and **R** to turn the selection or preview in 15° steps. Use **Delete** to remove a selected object.
- **Undo** and **Redo** step through edits. **World** offers **Restore Starter**, **Randomize** and **Clear World**. Each asks for confirmation and can be undone.
- **Esc** cancels a preview. The checkmark leaves the editor. Confirmed edits and framing save locally per season. Browser saves depend on storage permissions and the page origin.

## Browser features

- Explore rolling meadows, ponds, winding paths, cottages, orchards, and farm animals.
- Watch windmill sails turn and chimney smoke drift under soft lighting. Reduced motion pauses both effects.
- Drag to rotate through 360° and scroll or pinch to zoom. Arrow keys and +/− also work.
- Press **F** for a full-screen view, **Esc** to exit, or **0** to reset the view.

## Rebuild from source

With Node.js and npm installed, run `npm ci` followed by `npm run build`. This regenerates `index.html`.

Run `node --test tests/world.test.js` for the spherical editing tests. See [PROJECT.md](PROJECT.md) for the approved design, architecture, and roadmap.

## Personal use

You may install and use RoundAcre for personal, noncommercial use. Please share the official download link. Redistribution and commercial reuse require permission. See the [personal-use license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
