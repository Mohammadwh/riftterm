<p align="center"><img src="src/brand/riftterm.png" width="100" alt="RiftTerm"></p>

# RiftTerm

A Linux-first remote access workbench inspired by the practical desktop workflow of MobaXterm, built on the open-source Electerm engine.

## Session types

SSH, standalone SFTP, FTP, explicit FTPS (TLS), Telnet, RDP, VNC, SPICE, Serial, local file manager, local shell, and HTTP/HTTPS browser.

## Features

- Persistent session tree and SSH file browser with upload/download and mouse navigation.
- Dark/light desktop appearance, multi-tab terminals, SSH tunnels, MultiExec, and transfer management.
- Dedicated protocol-based session editor with authentication and gateway settings.
- Standalone SFTP connections do not open a remote shell.

## Linux development installation

Use Node.js 24 through mise:

    mise install node@24
    mise exec node@24 -- npm ci --registry=https://registry.npmjs.org
    bash scripts/install-workbench.sh

Launch using `riftterm` or the RiftTerm application menu entry. The existing Workbench profile remains compatible.

## Development and testing

    mise exec node@24 -- npm run lint
    mise exec node@24 -- node scripts/build-workbench.cjs
    node_modules/electron/dist/electron scripts/smoke-workbench-ssh.cjs --ozone-platform=x11 --password-store=gnome-libsecret

The SSH/SFTP smoke test uses isolated local fixtures. FTPS configuration is tested separately from live server connectivity. See [design and implementation notes](docs/workbench-design.md).

## Credits and license

RiftTerm is a derivative of [Electerm](https://github.com/electerm/electerm), originally developed by ZHAO Xudong and contributors. The upstream MIT license and copyright notice remain in [LICENSE](LICENSE). See the [upstream documentation](https://docs.electerm.org) for engine details.
