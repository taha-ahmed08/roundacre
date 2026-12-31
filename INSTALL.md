# Install RoundAcre 1.0.2

Requires an Apple Silicon Mac running macOS 13 or newer. No server, account, network connection or developer tools are needed.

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

## Installation

Get the [v1.0.2 installer and checksums](https://github.com/taha-ahmed08/roundacre/releases/tag/v1.0.2).

1. Quit any running copy from the globe menu. If upgrading from the earlier name, move only the old app bundle from Applications to Trash. Keep the data folder below.
2. Open the DMG and drag **RoundAcre** onto **Applications**. For the ZIP, extract it and move the app to Applications. Replace the old app when updating.

   ![Drag RoundAcre to Applications in the mounted installer](docs/install.png)

3. Eject the disk image. Launch **RoundAcre** from Finder → Applications or Spotlight. The globe appears in the menu bar. There is no Dock icon.
4. Open the gear for settings. Under **Desktop**, select displays, adjust framing or enable **Launch at Login**. Approve in System Settings → General → Login Items if prompted.
5. Click Done to restore normal desktop interaction. Choose **Quit RoundAcre** to reveal the underlying wallpaper.

RoundAcre v1.0.2 requires Apple Silicon and macOS 13 or later. Intel Macs are unsupported. This release is ad-hoc signed and has not been notarized by Apple. Gatekeeper may block downloaded copies. Keep Gatekeeper enabled. Physical multi-monitor profiling, hot-plug and primary display changes, sustained battery testing and installation on a clean Mac remain unverified for this build.

## Data and updates

Worlds and settings live in `~/Library/Application Support/Little Orbit`, outside the app. This original folder name is intentional. After upgrading, check Launch at Login under Desktop if you previously enabled it. Replacing the app leaves that folder intact. Back it up with the app closed. Settings → World Data exports the active season to JSON. Import into the matching season. The browser prototype uses separate storage.

RoundAcre keeps one previous valid save per season and recovers it automatically if the current file is missing or damaged. If a write fails, leave the app running, restore disk space or permissions and retry switching seasons or quitting. Export the current world to a writable location for an extra copy.

Imported JSON files are limited to 16 MiB, 10,000 objects, 8,192 water samples, 20,000 structure samples after subdivision and two million model vertices. Existing local saves are exempt.

To uninstall, disable Launch at Login, quit, then move the app to Trash. Saves remain available for reinstall.

## Personal use

You may install and use RoundAcre for personal, noncommercial use. Please share the official download link. Redistribution and commercial reuse require permission. See the [personal-use license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
