# RoundAcre 1.1.0 for Apple Silicon

RoundAcre v1.1.0 requires Apple Silicon and macOS 13 or later. Intel Macs are unsupported. This release is ad-hoc signed and has not been notarized by Apple. Gatekeeper may block downloaded copies. Keep Gatekeeper enabled. Physical multi-monitor profiling, hot-plug and primary display changes, sustained battery testing and installation on a clean Mac remain unverified for this build.

## What’s new

In **Settings → Performance → Wallpaper**, leave **Automatic** on for adaptive rendering, or choose **High Quality**, **Balanced** or **Battery Saver**. Editing keeps full quality. Use **Pause Animation** for a still wallpaper.

Automatic adapts to battery power, Low Power Mode and thermal pressure. This update also reduces seasonal memory use and avoids unnecessary shadow and animation work. Existing worlds and settings carry over.

Short single-display tests measured 502 MiB for Balanced versus 550 MiB for High Quality, with lower estimated process power but inconsistent CPU savings. Battery Saver used 10% CPU in the final sample, missing the under-5% goal. Two detected displays passed functional checks. Physical battery drain, hot-plug and multi-display performance remain unverified.

![A short tour of RoundAcre on macOS](docs/tour.gif)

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

See [installation instructions](INSTALL.md) for setup and updates. Full-screen apps and Mission Control can temporarily obscure the wallpaper. The macOS wallpaper option requires a readable static desktop image. Each additional display uses an additional renderer.

## Personal use

You may install and use RoundAcre for personal, noncommercial use. Please share the official download link. Redistribution and commercial reuse require permission. See the [personal-use license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
