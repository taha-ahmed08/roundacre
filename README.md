# [RoundAcre](https://github.com/taha-ahmed08/roundacre)

[Play on the web](https://roundacre.vercel.app/) · [Download for macOS](https://github.com/taha-ahmed08/roundacre/releases/latest)

RoundAcre 2.0.0 is a miniature four-season countryside you can shape, populate and watch come to life.

- Search the shared Build catalogue, save favourites and place all 16 seasonal animal species year-round.
- Sculpt hills and beaches, paint terrain, draw water, paths and fences, and customize groups of objects.
- Generate villages, add villagers and boats, and watch local-time lighting, wildlife and weather change.
- Keep several named worlds per season with autosave, recovery and JSON transfer.

**Web** requires WebGL 2. Open the website and choose **Edit world**. No account or installation is needed. Saves belong to this browser and site. Export before clearing site data.

**Mac** runs offline as a click-through wallpaper with display controls and optional Launch at Login. Saves stay on your Mac. Use **Settings → World Data** to transfer a world between platforms into the matching season.

![RoundAcre walkthrough from the globe menu to editing a Summer world and switching to Winter](docs/tour.gif)

## How to Edit Your World

On Mac, the editor opens automatically on first launch. When you finish, a one-time hint shows how to return.

- **Globe menu** — Click the globe at the top right of the menu bar and choose **Edit World**.
- **Spotlight** — While RoundAcre is running, press **⌘ Space**, type **RoundAcre** and press **Return**.

![RoundAcre globe and Edit World menu item highlighted](docs/menu.png)

![Editor toolbar with Build, season selection, settings and Done marked](docs/controls.png)

Drag the background to rotate. Choose **Build** to place a tree, then press **Esc** and drag the tree to move it. Under **Build → Terrain**, choose **Draw path** and drag across grass. Release to finish.

Open **World** to choose a season and manage named worlds. **Randomize** and **Clear World** affect only the current world and support undo. Deleting a saved world is permanent.

Press **Esc** or click outside to close the panel. Click the **checkmark on the toolbar** to return to your wallpaper.

## macOS wallpaper

In **Settings → Performance → Wallpaper**, leave **Automatic** on for adaptive rendering, or choose **High Quality**, **Balanced** or **Battery Saver**. Editing keeps full quality. Use **Pause Animation** for a still wallpaper.

[Download the latest release](https://github.com/taha-ahmed08/roundacre/releases/latest) for Apple Silicon and macOS 13 or later. The app is ad-hoc signed and unnotarized. Gatekeeper may block downloaded copies. See the [installation guide](INSTALL.md) and [release notes](RELEASE_NOTES.md).

Open the DMG and drag RoundAcre onto Applications.

![Drag RoundAcre left to the Applications folder](docs/install.png)

## Shared builds

Run `npm ci` once. Use `npm run build:web` for static hosting from `dist/web`, `npm run build` for offline index.html or `bash macos/build.sh` on a Mac with Xcode Command Line Tools. See [PROJECT.md](PROJECT.md) for the release workflow.

## Personal use

You may install and use RoundAcre for personal, noncommercial use. Please share the official download link. Redistribution and commercial reuse require permission. See the [personal-use license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
