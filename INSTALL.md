# Install RoundAcre 1.0

Requires an Apple Silicon Mac running macOS 13 or newer. No server, account, network connection or developer tools are needed.

1. Quit any running copy from the globe menu. If upgrading from the earlier name, move only the old app bundle from Applications to Trash. Keep the data folder below.
2. Open the DMG and drag **RoundAcre** onto **Applications**. For the ZIP, extract it and move the app to Applications. Replace the old app when updating.
3. Eject the disk image. Launch **RoundAcre** from Finder → Applications or Spotlight. The globe appears in the menu bar. There is no Dock icon.
4. Choose **Edit World** and open the gear. Under **Desktop**, select displays, adjust framing or enable **Launch at Login**. Approve in System Settings → General → Login Items if prompted.
5. Click Done to restore normal desktop interaction. Choose **Quit RoundAcre** to reveal the underlying wallpaper.

The local preview is ad-hoc signed. macOS may block downloaded copies without Developer ID signing and notarization. Use a verified, notarized release for distribution. Keep Gatekeeper enabled.

## Data and updates

Worlds and settings live in `~/Library/Application Support/Little Orbit`, outside the app. This original folder name is intentional. After upgrading, check Launch at Login under Desktop if you previously enabled it. Replacing the app leaves that folder intact. Back it up with the app closed. Settings → World Data exports the active season to JSON. Import into the matching season. The browser prototype uses separate storage.

To uninstall, disable Launch at Login, quit, then move the app to Trash. Saves remain available for reinstall.
