# Electerm Workbench

Independent MIT-licensed derivative of Electerm v6.3.6. Workflow reference: https://mobaxterm.mobatek.net/documentation.html. Use original artwork and preserve upstream license.

## Initial source implementation
- Desktop ribbon: new session, local terminal, bookmarks, history, split, settings and help, wired to existing store methods.
- Light tab chrome and keyboard focus.
- Home page with connection shortcuts and history.
- Docked sessions and double-click bookmarks for fresh preferences.
- Default SSH/SFTP split and left-side SFTP in horizontal desktop layouts.

## Acceptance checklist
- [ ] Native build and screenshot review at 1280x720, 1920x1080 and 150% scaling.
- [ ] Session tree folders, search, context menus, import/export.
- [ ] Quick connect protocol, host, user, port, key and jump host.
- [ ] Remote-only left SFTP browser with parent, refresh, upload/download, hidden files, permissions and path following.
- [ ] Drag/drop, file edit/save, transfers, cancellation and reconnection.
- [ ] Tab close, duplicate, detach, reorder, keyboard navigation and connection status.
- [ ] Ribbon extensions: tunnels, network tools, multi-execution and X11 status.
- [ ] Status bar: host, uptime, resource usage and transfer state.
- [ ] Verify SSH authentication, known-host checks, jump hosts, SFTP, RDP, VNC and resize.
- [ ] Isolate development profile and updater before running beside upstream.
- [ ] Preserve upstream license and notices.

Source changes are not a validated release. No backend authentication changes.

## Workbench appearance and tools
- Persistent Dark / Light appearance, Dark by default. UI theme is independent of terminal palette.
- Tunneling dialog: saved definitions grouped by SSH bookmark and live forwards grouped by connected SSH session. Local, reverse, dynamic SOCKS5 and reverse SOCKS5 use Electerm SSH transport. Starting saved tunnels opens the selected SSH session; these are not independent background daemons.
- MultiExec: review and send a command to explicitly selected connected terminals, not live keystroke mirroring.
- Transfers: show the existing transfer queue and transfer history.
- Tested: desktop geometry at 1860x916, visible saved session, home search, appearance toggle and stored preference, tunnel creation in a disposable bookmark, disconnected live tunnel state, tool dialogs. Upstream tunnel tests: 43 passed. Real user SSH endpoints were not contacted.
- Remaining: independent tunnel-only transport, full SSH browser redesign, X11 status, native network services and full remote protocol acceptance tests.

## Local development build
Use Node 24 via mise. The npm lockfile uses the official registry, preserving versions and integrity hashes.

```sh
mise install node@24
mise exec node@24 -- npm ci --registry=https://registry.npmjs.org
bash scripts/install-workbench.sh
```

The launcher uses the unbundled Electron app under work/app and a separate Workbench profile. On Hyprland use `riftterm --ozone-platform=x11` if native Wayland fails. The upstream Electerm updater is disabled for this derivative. Run the disposable-profile smoke test with the project Electron executable and scripts/smoke-workbench.cjs; the screenshot files are generated in work/.


## Session dialog and SSH browser
Workbench opens a standalone protocol selector and reuses the upstream validated connection forms. SSH connection options are grouped into Basic, Advanced, SSH browser, Network/Gateway, and Bookmark settings. The active SSH tab owns a persistent remote-only SFTP browser in the left dock. It reuses upstream directory navigation, file selection, editing, transfer queue and context menus. Switching between Sessions and SFTP preserves the active connection and directory.
The upload and download buttons select local files/folders and enqueue the same upstream transfers. Run the loopback integration smoke test with the project's Electron executable:
    node_modules/electron/dist/electron scripts/smoke-workbench-ssh.cjs --ozone-platform=x11 --password-store=gnome-libsecret
Verified: protocol selection, SSH authentication to an isolated local fixture, automatic SSH browser, mouse double-click folder navigation, upload and download with content comparison, and dock switching. File picker results are supplied by the test fixture, and no user credentials or real servers are used.


## RiftTerm branding and protocol variants
RiftTerm has independent desktop artwork, application title, menu entry and launcher. The internal Electron application name and profile directory remain unchanged to retain existing secure-storage compatibility. SFTP uses the SSH engine in file-only mode; explicit FTPS uses the FTP engine with TLS enabled and certificate verification. The local File session opens the existing graphical local file manager. The two quick-connect parsers support sftp:// and ftps:// aliases. Mosh, Rlogin/Rsh, XDMCP and S3 are not implemented. WSL is not applicable to this Linux-first build.

Verified in the isolated GUI smoke test: independent SFTP login and listing, persistence of SFTP connection flags, FTPS connection configuration, local file browsing, automatic SSH browser, mouse navigation, upload and download content comparison. Live FTPS TLS handshake has not yet been tested.

## RiftTerm Classic Terminal
The default desktop terminal uses an original MobaXterm-inspired 16-color ANSI palette, #1e1e1e background, block cursor, compact font defaults, and inset text. It is independent of the light/dark workspace appearance. Terminal > Classic Terminal / Use configured terminal colors changes the presentation without replacing the user's saved palette. Terminal > Add log highlight preset (new sessions) merges bounded log patterns into existing user rules; it does not change remote shells. The SSH session strip displays the actual connection state. The loopback SSH smoke suite verifies terminal colors, live style switching, resize, SSH/SFTP navigation and real upload/download. Existing SSH sessions are not restarted during deployment.


## Classic terminal and SSH monitoring
RiftTerm's classic terminal palette is independent of the desktop appearance. Black background, green blinking block cursor, compact monospace text and optional log highlighting are enabled through the Terminal menu; existing per-session font choices and right-click behavior are retained. Ctrl+wheel adjusts terminal font size. The server overview is enabled by default for interactive SSH and can be toggled with Info; identity, OS, kernel, architecture and available connection details are retrieved using read-only SSH exec requests. Uptime/load in the overview are snapshots, not live samples. Current directory is shown when tracked by shell integration.
Monitor independently toggles the resource bar. CPU, RAM, network and uptime refresh every five seconds, disk usage every ten seconds and user list every thirty seconds. The monitor uses the existing shared SSH exec sampler and stops unused polling subscriptions when hidden. The per-bookmark disable-monitoring option is honored. Unsupported measurements display unavailable status rather than invented values. No additional SSH login or server agent is required.


## Classic session tree and monitoring controls
The desktop session tree has compact rows, protocol icons, expandable folders and stable short display names with full connection details in tooltips. Right-click a saved session to connect, edit, duplicate, move or delete (confirmation required). Folder menus create subfolders or sessions and manage existing folders. Double-click connects; single-click selects. Open-tab menus can edit saved sessions or open a Save as session dialog for unsaved connections; live passwords and key contents are not copied.
The SSH file browser uses compact file rows and has a dedicated Remote monitoring toggle and Follow terminal folder checkbox at the bottom. Monitoring and toolbar state are synchronized; the resource strip below the terminal shows compact icons, usage meters and clickable detail popovers. Turning off monitoring stops unused resource polling. Real SSH browsing and transfer regression tests run against an isolated loopback fixture.


## Classic configuration dialog
The desktop Settings command opens a compact, tabbed Configuration dialog inspired by the documented MobaXterm global settings structure. General, Terminal, X11, SSH, Display, Toolbar and Misc provide staged changes with explicit Apply, OK and Cancel. General and terminal configuration use the original validated patch path; workspace preferences persist separately, without migrating or replacing connection profiles. The terminal preview is illustrative. Classic font/cursor choices can be customized independently of the configured terminal theme.
SSH defaults apply when creating new sessions in the Session dialog, never overwrite existing saved sessions, and respect the standalone SFTP mode. Remote monitoring and auto-switching to SSH browser use the existing transport. X11 uses the OS X server/XWayland, not an embedded server. Host identity checks remain enabled. Toolbar customization preserves the Session and Settings buttons. Advanced configuration and specialized managers remain available in a secondary desktop dialog and continue to apply their changes directly. Windows-only options and unsupported functionality are not presented as active controls.


## Master-password protected profile and credential backups

RiftTerm asks for a master password once (at least 12 characters). The operating-system keyring wraps the random data key separately for automatic startup; password management still requires the master password. On Linux, only libsecret and KWallet backends are accepted; basic_text is rejected. Existing profiles need their master password once to enable system-keyring unlock. If the keyring is unavailable or the system wrap is invalid, startup falls back to the master password rather than storing an unprotected key. No default master password is provided. A randomly generated 256-bit data key is wrapped using AES-256-GCM and a key derived with scrypt (N=131072, r=8, p=1, unique random salt); database records use independent random nonces and record-bound authenticated data. The master password is not stored. Changing it rewraps the data key. Lost master passwords cannot be recovered by RiftTerm.

Existing profile records are checked and migrated only after unlock. Unreadable legacy records cause migration to stop rather than be overwritten; the OS keyring may need to be unlocked to migrate its previously protected records. Old external exports, legacy backups and unused cache files are not retroactively protected. Do not run older builds against the migrated profile. The profile uses one application instance; plaintext all-data exports and unencrypted synchronization are disabled. The master key is held in memory while the application is open, so this is at-rest protection, not protection against malware or a compromised unlocked computer.

SSH connection passwords may be left blank. The authentication dialog requests them when needed, and supported account-password logins offer to save only after the backend acknowledges successful authentication. One-time MFA responses and profile-managed credentials are not automatically captured. Declining the offer does not save the supplied password.

Settings > Password management requires master-password verification. It supports listing, revealing, editing, removing and copying saved account passwords, changing the master password and locking the manager interface. Sessions > Import/Export sessions and the session/folder menus provide encrypted backups. Password backups (.riftpass) and session backups (.riftsessions) use a separate user-selected backup password, authenticated encryption and distinct format tags. Sessions omit recognized credential fields by default; including them is optional. Imports require confirmation, preserve existing session IDs, do not connect automatically and match credential updates to existing record/account identity. Profile references may require importing/creating their matching profiles separately. The backup formats are RiftTerm-native, not MobaXterm's binary format.

Validation: 20 focused unit tests passed, including synthetic migration, authenticated encryption, wrong password, tampered backup, master-password change, account matching, and post-login consent. The isolated first-run gate smoke test passed. The isolated GUI credential workflow and encrypted backup round trips passed in the prior release.

The password manager locks its interface after five minutes without keyboard/mouse activity. Reveal/copy requests require a fresh master-password verification. The application still needs an unlocked data key in memory while it is running; exiting the application clears the in-memory data key; subsequent startup may use the secure OS keyring. The vault is protection at rest, not protection against malware running as the same user. Older RiftTerm builds cannot read the migrated profile and must not be used with it. Old OS backups, exports, or storage-engine remnants are not guaranteed securely erased. Selected-session export also routes through the encrypted backup dialog.


## Independent branding and startup
The desktop build ships RiftTerm's own icon, favicon, SVG menu symbol, loading page, authentication logo, About page and launcher icon. Original logo files are not included in the RiftTerm image directory. The MIT copyright and permission notice is shipped with the build. The historical internal profile/database and keyring identifiers are retained for compatibility; genuine upstream services and third-party dependency identities are not relabeled as RiftTerm services. Automatic startup unwraps the data key with the OS keyring, not the master password; therefore it inherits the security of the logged-in OS account. The master password is still independently verified before password-management and backup actions.

Validation: five focused unit tests, three separate Electron launches against the real Linux keyring (upgrade, automatic startup, and automatic startup after changing the master password), and the isolated end-to-end SSH credential and backup regression all passed.
