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
test -s "$root/work/app/assets/index.html"
bin="$HOME/.local/bin/electerm-workbench"
applications="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
icons="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/scalable/apps"
mkdir -p "$(dirname "$bin")" "$applications" "$icons"
cat > "$icons/electerm-workbench.svg" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
<rect x="4" y="4" width="120" height="120" rx="22" fill="#24374e"/>
<rect x="16" y="19" width="96" height="89" rx="8" fill="#eef2f6"/>
<path d="M24 28h80v14H24z" fill="#91abc2"/>
<path d="M24 50h26v50H24z" fill="#c6d6e4"/>
<rect x="55" y="50" width="49" height="50" rx="3" fill="#172333"/>
<path d="m63 62 8 7-8 7m13 1h16" fill="none" stroke="#90d5bb" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
SVG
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
  printf 'exec %q %q "${args[@]}" "$@"\n' "$electron" "$root/work/app"
} > "$bin"
chmod 755 "$bin"
cat > "$applications/electerm-workbench.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Electerm Workbench
Comment=Remote access workbench (development build)
Exec="$bin"
Icon=electerm-workbench
Terminal=false
Categories=System;TerminalEmulator;
StartupNotify=true
StartupWMClass=electerm-workbench
DESKTOP
if command -v desktop-file-validate >/dev/null; then desktop-file-validate "$applications/electerm-workbench.desktop"; fi
if command -v update-desktop-database >/dev/null; then update-desktop-database "$applications"; fi
printf 'WORKBENCH_INSTALLED %s\n' "$bin"
