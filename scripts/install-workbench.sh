#!/usr/bin/env bash
# Install a user-local launcher for the isolated Workbench development build.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
if [[ "${1:-}" != --skip-build ]]; then
  mise exec node@24 -- node scripts/build-workbench.cjs
fi
electron="$(mise exec node@24 -- node -p "require('electron')")"
test -x "$electron"
app_path="${RIFTTERM_APP_PATH:-$root/work/app}"
test -s "$app_path/assets/index.html"
test -s "$app_path/workbench-entry.js"
bin="$HOME/.local/bin/riftterm"
applications="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
icons="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/scalable/apps"
mkdir -p "$(dirname "$bin")" "$applications" "$icons"
install -m 644 "$root/src/brand/riftterm.svg" "$icons/riftterm.svg"
{
  printf '#!/usr/bin/env bash\nset -e\n'
  printf 'unset ELECTRON_RUN_AS_NODE\nexport NODE_ENV=production\n'
  cat <<'LAUNCHER'
args=()
if command -v busctl >/dev/null && busctl --user --no-pager list 2>/dev/null | grep -q '^org.freedesktop.secrets '; then
  args+=(--password-store=gnome-libsecret)
fi
if [[ -n "${HYPRLAND_INSTANCE_SIGNATURE:-}" && -n "${DISPLAY:-}" ]]; then
  args+=(--ozone-platform=x11)
elif [[ -n "${WAYLAND_DISPLAY:-}" ]]; then
  args+=(--disable-features=Vulkan)
fi
LAUNCHER
  printf 'exec %q %q "${args[@]}" "$@"\n' "$electron" "$app_path"
} > "$bin"
chmod 755 "$bin"
cat > "$applications/riftterm.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=RiftTerm
Comment=Remote access workbench (development build)
Exec="$bin"
Icon=riftterm
Terminal=false
Categories=System;TerminalEmulator;
StartupNotify=true
StartupWMClass=riftterm
DESKTOP
if command -v desktop-file-validate >/dev/null; then desktop-file-validate "$applications/riftterm.desktop"; fi
if command -v update-desktop-database >/dev/null; then update-desktop-database "$applications"; fi
printf 'WORKBENCH_INSTALLED %s\n' "$bin"
