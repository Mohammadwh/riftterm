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
