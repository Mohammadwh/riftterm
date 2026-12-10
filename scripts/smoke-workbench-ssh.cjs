// Integration smoke test for the Workbench desktop shell. Only loopback SSH
// and disposable data directories are used; no user servers or profiles.
const { app, dialog } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { startTestSshServer, stopTestSshServer, ensureKnownHostsEntry, TEST_USERNAME, TEST_PASSWORD } = require('../src/test/integration/lib/ssh-test-server')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'workbench-ssh-smoke-'))
const profile = path.join(root, 'profile')
const home = path.join(root, 'home')
const remote = path.join(root, 'remote')
const output = path.join(root, 'downloads')
const source = path.join(root, 'upload-smoke.txt')
for (const dir of [profile, home, remote, output, path.join(remote, 'docs')]) fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(path.join(remote, 'docs', 'readme.txt'), 'remote fixture\n')
fs.writeFileSync(source, 'workbench upload fixture\n')
process.env.WORKBENCH_PROFILE = profile
process.env.NODE_ENV = 'production'
process.env.HOME = home
app.setPath('home', home)
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
let server
const remoteExecs = []
let completed = false
let nextDialogSelection
const nativeDialog = dialog.showOpenDialogSync.bind(dialog)
dialog.showOpenDialogSync = (...args) => {
  if (nextDialogSelection) {
    const selection = nextDialogSelection
    nextDialogSelection = undefined
    return selection
  }
  return nativeDialog(...args)
}
async function finish (code) {
  if (completed) return
  completed = true
  clearTimeout(timer)
  if (server) await stopTestSshServer(server)
  app.exit(code)
}
const timer = setTimeout(() => { console.error('SSH_SMOKE_TIMEOUT'); finish(1) }, 80000)

function registerWindow (win) {
  win.webContents.once('did-finish-load', async () => {
    if (win.webContents.getURL().endsWith('/vault/startup.html')) {
      for (let i = 0; i < 50 && !win.isDestroyed(); i++) {
        const ready = await win.webContents.executeJavaScript('document.getElementById("submit").textContent === "Create & unlock"')
        if (ready) {
          await win.webContents.executeJavaScript('document.getElementById("password").value = "disposable-smoke-master-2026"; document.getElementById("confirmation").value = "disposable-smoke-master-2026"; document.getElementById("submit").click(); true')
          return
        }
        await pause(150)
      }
      console.error('MASTER_SETUP_TIMEOUT')
      app.exit(1)
      return
    }
    const evaluate = js => win.webContents.executeJavaScript(js)
    const waitFor = async (js, label, timeout = 12000) => {
      const deadline = Date.now() + timeout
      while (Date.now() < deadline) {
        if (await evaluate(js)) return
        await pause(150)
      }
      const state = await evaluate('JSON.stringify({tab:window.store?.currentTab?.status, type:window.store?.currentTab?.type, pane:window.store?.sidebarPanelTab, sftp:!!window.refs?.get("sftp-"+window.store?.activeTabId), dock:document.querySelector(".wb-sftp-host")?.childElementCount, notes:document.querySelector(".wb-sftp-note")?.textContent})')
      throw new Error(label + ': ' + state)
    }
    const click = selector => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el || el.disabled) return false; el.click(); return true })()`)
    const mouse = async (selector, count = 1, button = 'left') => {
      const box = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({block:'nearest'}); const r = el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),w:r.width,h:r.height} })()`)
      if (!box || box.w < 1 || box.h < 1) throw new Error('Missing visible mouse target: ' + selector)
      win.webContents.sendInputEvent({ type: 'mouseMove', x: box.x, y: box.y })
      win.webContents.sendInputEvent({ type: 'mouseDown', x: box.x, y: box.y, button, clickCount: count })
      win.webContents.sendInputEvent({ type: 'mouseUp', x: box.x, y: box.y, button, clickCount: count })
    }
    try {
      win.setMinimumSize(900, 550)
      win.setContentSize(1280, 800)
      win.show()
      win.maximize()
      await waitFor('window.store?.configLoaded && !!document.querySelector(".wb-sidebar") && innerWidth >= 850', 'Desktop not ready')
      const settingsTab = name => evaluate('Array.from(document.querySelectorAll(".rift-config-tabs button")).find(b => b.textContent.trim() === ' + JSON.stringify(name) + ')?.click()')
      const settingsButton = label => evaluate('Array.from(document.querySelectorAll(".rift-config-footer button")).find(b => b.textContent.trim() === ' + JSON.stringify(label) + ')?.click()')
      const settingsCheck = label => evaluate('Array.from(document.querySelectorAll(".rift-config-check")).find(el => el.textContent.trim() === ' + JSON.stringify(label) + ')?.querySelector("input").click()')
      const settingsField = (label, value) => evaluate('(() => { const input = document.querySelector(".rift-configuration [aria-label=" + JSON.stringify(' + JSON.stringify(label) + ') + "]"); if (!input) throw new Error("Missing field"); const proto = input.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, "value").set.call(input, ' + JSON.stringify(String(value)) + '); input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true })); })()')
      const openSettings = async () => {
        await click('.workbench-toolbar button[title=Settings]')
        await waitFor('!!document.querySelector(".rift-configuration .rift-config-content")', 'Classic settings dialog missing')
      }
      const closeSettings = async () => {
        await settingsButton('Cancel')
        await waitFor('!window.store.workbenchSettingsOpen', 'Cancel did not close settings')
      }
      await openSettings()
      await waitFor('document.querySelectorAll(".rift-config-tabs button").length === 7', 'Seven configuration tabs')
      await pause(350)
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-settings-general.png'), (await win.webContents.capturePage()).toPNG())
      const confirmBefore = await evaluate('!!window.store.config.confirmBeforeExit')
      await settingsCheck('Confirm before exiting RiftTerm')
      await waitFor('document.querySelector(".rift-config-state")?.textContent === "Unsaved changes"', 'Draft not marked dirty')
      await closeSettings()
      if (await evaluate('!!window.store.config.confirmBeforeExit') !== confirmBefore) throw new Error('Cancel modified stored config')
      await openSettings()
      for (const name of ['Terminal', 'X11', 'SSH', 'Display', 'Toolbar', 'Misc', 'General']) {
        await settingsTab(name)
        await waitFor('document.querySelector(".rift-config-content")?.getAttribute("aria-label") === ' + JSON.stringify(name), 'Settings page: ' + name)
      }
      await settingsTab('Terminal')
      await settingsField('Font size', 15)
      await settingsField('Scrollback lines', 4200)
      await pause(250)
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-settings-terminal.png'), (await win.webContents.capturePage()).toPNG())
      await settingsTab('X11')
      await settingsCheck('Enable X11 forwarding by default for new SSH sessions')
      await settingsTab('SSH')
      await settingsField('Default login name', 'rift-test-user')
      await settingsCheck('Enable graphical SSH browser for new SSH sessions')
      await pause(250)
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-settings-ssh.png'), (await win.webContents.capturePage()).toPNG())
      await settingsTab('Toolbar')
      await settingsCheck('Help')
      await settingsCheck('Use small toolbar icons')
      await settingsCheck('Show button captions')
      await settingsButton('Apply')
      await waitFor('window.store.config.scrollback === 4200 && window.store.workbenchPreferences.classicOverrides.fontSize === 15 && window.store.workbenchPreferences.sshDefaultX11 === true && window.store.workbenchPreferences.sshDefaultSftp === false && window.store.workbenchPreferences.sshDefaultUser === "rift-test-user" && !document.querySelector(".workbench-toolbar button[title=Help]") && document.querySelector(".workbench-toolbar").classList.contains("rift-toolbar-compact") && document.querySelector(".workbench-toolbar").classList.contains("rift-toolbar-no-labels")', 'Settings Apply did not update live application')
      await waitFor('document.querySelector(".rift-config-state")?.textContent === "Configuration saved"', 'Settings apply not clean')
      await settingsButton('OK')
      await waitFor('!window.store.workbenchSettingsOpen', 'OK did not close')
      await click('.workbench-toolbar button[title=Session]')
      await waitFor('window.store.workbenchSessionDialog && document.querySelector(".wb-connection-form input[id$=_username]")?.value === "rift-test-user"', 'New session login default not applied')
      await evaluate('Array.from(document.querySelectorAll(".wb-connection-form .ant-tabs-tab")).find(b => b.textContent.trim() === "Advanced SSH settings")?.click()')
      await waitFor('document.querySelector(".wb-connection-form button[id$=_x11]")?.getAttribute("aria-checked") === "true"', 'X11 default not applied')
      await evaluate('Array.from(document.querySelectorAll(".wb-connection-form .ant-tabs-tab")).find(b => b.textContent.trim() === "SSH browser")?.click()')
      await waitFor('document.querySelector(".wb-connection-form button[id$=_enableSftp]")?.getAttribute("aria-checked") === "false"', 'SSH browser default not applied')
      await click('.wb-session-dialog .ant-modal-close')
      await waitFor('!window.store.workbenchSessionDialog', 'New session defaults dialog close')
      await openSettings()
      await settingsTab('Terminal')
      await waitFor('Array.from(document.querySelectorAll(".rift-configuration input")).find(el => el.getAttribute("aria-label") === "Font size")?.value === "15"', 'Applied font did not persist')
      await settingsField('Font size', 13)
      await settingsTab('X11')
      await settingsCheck('Enable X11 forwarding by default for new SSH sessions')
      await settingsTab('SSH')
      await settingsField('Default login name', '')
      await settingsCheck('Enable graphical SSH browser for new SSH sessions')
      await settingsTab('Toolbar')
      await settingsCheck('Help')
      await settingsCheck('Use small toolbar icons')
      await settingsCheck('Show button captions')
      await settingsButton('Apply')
      await waitFor('window.store.workbenchPreferences.classicOverrides.fontSize === 13 && window.store.workbenchPreferences.sshDefaultSftp === true && !window.store.workbenchPreferences.sshDefaultX11 && document.querySelector(".workbench-toolbar button[title=Help]")', 'Restoring test options failed')
      await settingsTab('Misc')
      await evaluate('Array.from(document.querySelectorAll(".rift-config-tool")).find(b => b.textContent.trim() === "All terminal settings / keywords")?.click()')
      await waitFor('!!document.querySelector(".rift-advanced-settings .preferences")', 'Advanced terminal settings unavailable')
      await pause(300)
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-settings-advanced.png'), (await win.webContents.capturePage()).toPNG())
      await evaluate('Array.from(document.querySelectorAll(".rift-advanced-footer button")).find(b => b.textContent.includes("Back to Configuration"))?.click()')
      await waitFor('window.store.workbenchSettingsOpen && !!document.querySelector(".rift-configuration .rift-config-content")', 'Back to classic configuration')
      await closeSettings()
      console.log('CLASSIC_SETTINGS_OK')
      console.log('SETTINGS_APPLY_CANCEL_OK')
      console.log('NEW_SESSION_DEFAULTS_OK')
      console.log('ADVANCED_SETTINGS_OK')
      await click('.workbench-toolbar button[title=Session]')
      await waitFor('!!document.querySelector(".wb-protocols") && !!document.querySelector(".wb-connection-form input")', 'New session dialog missing')
      await waitFor('document.querySelector(".wb-protocols").querySelectorAll("button").length === 12', 'Protocol selector missing')
      fs.writeFileSync(path.resolve(__dirname, '../work/workbench-session-dialog.png'), (await win.webContents.capturePage()).toPNG())
      await click('.wb-protocols button[title=RDP]')
      await waitFor('document.querySelector(".wb-protocols button[title=RDP]").getAttribute("aria-pressed") === "true"', 'RDP protocol switch')
      await click('.wb-protocols button[title=SSH]')
      await waitFor('document.querySelector(".wb-protocols button[title=SSH]").getAttribute("aria-pressed") === "true"', 'SSH protocol switch')
      await click('.wb-session-dialog .ant-modal-close')
      await waitFor('!window.store.workbenchSessionDialog', 'Session dialog close')
      console.log('SESSION_DIALOG_OK')
      await evaluate('(() => { const s = window.store; const item = { id: "rift-tree-edit-fixture", type: "ssh", title: "Test saved session", host: "127.0.0.1", username: "before-edit", port: 22, authType: "password", enableSsh: true, enableSftp: true }; s.addItem(item, "bookmarks"); s.bookmarkGroups.find(g => g.id === "default").bookmarkIds.push(item.id); s.expandBookmarks(); })()')
      const row = '.rift-session-tree .tree-item[data-item-id=rift-tree-edit-fixture]'
      await waitFor('!!document.querySelector(' + JSON.stringify(row) + ')', 'Saved session tree missing')
      const treeHeight = await evaluate('document.querySelector(' + JSON.stringify(row) + ').getBoundingClientRect().height')
      if (treeHeight > 22 || treeHeight < 18) throw new Error('Compact tree row geometry: ' + treeHeight)
      await mouse(row, 1, 'right')
      await waitFor('Array.from(document.querySelectorAll(".ant-dropdown-menu-item")).some(el => el.textContent.includes("Edit session") && el.getBoundingClientRect().width > 0)', 'Right click context menu not opened')
      await pause(350)
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-session-context.png'), (await win.webContents.capturePage()).toPNG())
      await evaluate('Array.from(document.querySelectorAll(".ant-dropdown-menu-item")).find(el => el.textContent.trim() === "Edit session" && el.getBoundingClientRect().width > 0)?.click()')
      await waitFor('window.store.workbenchSessionDialog && document.querySelector(".wb-connection-form input[id$=_username]")?.value === "before-edit"', 'Edit session form not loaded')
      await evaluate('(() => { const input = document.querySelector(".wb-connection-form input[id$=_username]"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "after-edit"); input.dispatchEvent(new Event("input", { bubbles: true })); })()')
      await pause(250)
      await evaluate('Array.from(document.querySelectorAll(".wb-connection-actions button")).find(b => b.textContent.trim() === "Save")?.click()')
      await waitFor('window.store.bookmarks.filter(b => b.id === "rift-tree-edit-fixture").length === 1 && window.store.bookmarks.find(b => b.id === "rift-tree-edit-fixture").username === "after-edit"', 'Session edit not persisted')
      await click('.wb-session-dialog .ant-modal-close')
      await waitFor('!window.store.workbenchSessionDialog', 'Edit dialog close')
      console.log('SESSION_CONTEXT_EDIT_OK')
      await mouse('.rift-session-tree .tree-item[data-item-id=default]', 1, 'right')
      await waitFor('Array.from(document.querySelectorAll(".ant-dropdown-menu-item")).some(el => el.textContent.includes("New folder") && el.getBoundingClientRect().width > 0)', 'Folder context menu missing')
      await evaluate('document.body.click()')
      console.log('FOLDER_CONTEXT_OK')

      await evaluate(`window.store.addTab(${JSON.stringify({ type: 'ssh', title: 'Local SSH fixture', host: '127.0.0.1', username: TEST_USERNAME, password: TEST_PASSWORD, port: server.address().port, authType: 'password', useSshAgent: false, enableSsh: true, enableSftp: true, startDirectory: '/', startDirectoryLocal: home, sshSftpSplitView: true, pane: 'terminal' })})`)
      await waitFor('document.querySelector(".wb-remote-dock .sftp-remote-section .real-file-item[title=docs]") && document.querySelector(".wb-remote-dock").getBoundingClientRect().width > 0', 'SSH browser listing missing', 24000)
      await waitFor('window.store.currentTab?.status === "success"', 'SSH terminal connection', 10000)
      const pane = '.wb-remote-dock .sftp-remote-section'
      if (await evaluate('document.querySelectorAll(".wb-remote-dock .sftp-local-section").length')) throw new Error('Local files should not occupy the SSH browser')
      console.log('SSH_BROWSER_OK')
      await openSettings()
      await settingsTab('Terminal')
      await settingsField('Font size', 15)
      await settingsButton('Apply')
      await waitFor('window.refs.get("term-"+window.store.activeTabId)?.term?.options.fontSize === 15 && window.store.currentTab?.status === "success"', 'Live terminal font did not update')
      await settingsField('Font size', 13)
      await settingsButton('OK')
      await waitFor('!window.store.workbenchSettingsOpen && window.refs.get("term-"+window.store.activeTabId)?.term?.options.fontSize === 13', 'Live terminal font restore failed')
      console.log('LIVE_TERMINAL_SETTINGS_OK')
      await waitFor('document.querySelector(".rift-server-overview")?.textContent.includes("electerm-fixture") && document.querySelector(".rift-server-overview")?.textContent.includes("5.15.0-generic") && document.querySelector(".rift-server-overview")?.textContent.includes("/bin/bash")', 'Server overview missing', 16000)
      await waitFor('window.store.getThemeConfig().background === "#000000" && window.refs.get("term-"+window.store.activeTabId)?.term?.options.cursorBlink === true', 'Classic terminal style missing')
      if (await evaluate('!!document.querySelector(".remote-monitor-bar")')) throw new Error('Resource monitor should be off initially')
      if (remoteExecs.some(command => command.includes('/proc/stat') || command.includes('/proc/meminfo') || command.trim() === 'df -Pk')) throw new Error('Resource polling started before Monitor was enabled')
      await click('.rift-monitor-toggle')
      await waitFor('document.querySelector(".workbench-toolbar button[title=Monitor]")?.getAttribute("aria-pressed") === "true"', 'Monitor button state')
      await waitFor('document.querySelector(".remote-monitor-item-cpu")?.textContent.includes("%") && document.querySelector(".remote-monitor-item-memory")?.textContent.includes("38%") && document.querySelector(".remote-monitor-item-disks")?.textContent.includes("27%")', 'Live resource values missing', 16000)
      const geometry = await evaluate('(() => { const bar = document.querySelector(".remote-monitor-bar").getBoundingClientRect(); const terminal = document.querySelector(".session-current .term-wrap").getBoundingClientRect(); const footer = document.querySelector(".main-footer").getBoundingClientRect(); return {barTop:bar.top,barBottom:bar.bottom,terminalBottom:terminal.bottom,footerTop:footer.top} })()')
      console.log('MONITOR_GEOMETRY', JSON.stringify(geometry))
      if (geometry.terminalBottom > geometry.barTop + 3 || Math.abs(geometry.barBottom - geometry.footerTop) > 3) throw new Error('Resource bar overlaps terminal or footer')
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-monitor.png'), (await win.webContents.capturePage()).toPNG())
      await click('.workbench-toolbar button[title=Info]')
      await waitFor('!document.querySelector(".rift-server-overview") && !!document.querySelector(".remote-monitor-bar")', 'Info toggle should not disable Monitor')
      await click('.workbench-toolbar button[title=Info]')
      await waitFor('!!document.querySelector(".rift-server-overview")', 'Server overview toggle')
      await click('.workbench-toolbar button[title=Monitor]')
      await waitFor('!document.querySelector(".remote-monitor-bar") && document.querySelector(".workbench-toolbar button[title=Monitor]")?.getAttribute("aria-pressed") === "false"', 'Monitor disable failed')
      const resourceCount = () => remoteExecs.filter(command => command.includes('/proc/stat') || command.includes('/proc/meminfo') || command.trim() === 'df -Pk').length
      await pause(500)
      const afterStop = resourceCount()
      await pause(5500)
      if (resourceCount() !== afterStop) throw new Error('Resource polling continued after disabling Monitor')
      console.log('CLASSIC_TERMINAL_OK')
      console.log('SERVER_OVERVIEW_OK')
      console.log('RESOURCE_MONITOR_OK')
      const followBefore = await evaluate('document.querySelector(".rift-sftp-footer input").checked')
      await click('.rift-sftp-footer input')
      await waitFor('document.querySelector(".rift-sftp-footer input")?.checked === ' + String(!followBefore), 'Follow terminal folder toggle failed')
      await click('.rift-sftp-footer input')
      console.log('SIDEBAR_MONITOR_CONTROLS_OK')
      await mouse('.tabs .tab[data-id="' + await evaluate('window.store.activeTabId') + '"]', 1, 'right')
      await waitFor('Array.from(document.querySelectorAll(".ant-dropdown-menu-item")).some(el => el.textContent.includes("Save as session") && el.getBoundingClientRect().width > 0)', 'Active tab context menu missing')
      await evaluate('Array.from(document.querySelectorAll(".ant-dropdown-menu-item")).find(el => el.textContent.includes("Save as session") && el.getBoundingClientRect().width > 0)?.click()')
      await waitFor('window.store.workbenchSessionDialog && document.querySelector(".wb-connection-form input[id$=_host]")?.value === "127.0.0.1"', 'Save as session dialog not loaded')
      if (await evaluate('!!window.store.settingItem.password')) throw new Error('Live password must not be copied')
      await click('.wb-session-dialog .ant-modal-close')
      await waitFor('!window.store.workbenchSessionDialog', 'Save as dialog close')
      console.log('ACTIVE_TAB_CONTEXT_OK')
      const inspectTerminal = () => evaluate(`(() => {
        const inst = window.refs.get('term-' + window.store.activeTabId)
        const term = inst?.term
        const pane = document.querySelector('.session-current .term-wrap')
        if (!term || !pane) return null
        return { visible: getComputedStyle(pane).backgroundColor, background: inst.getVisibleTerminalBackground(), foreground: term.options.theme.foreground, font: term.options.fontFamily, cursor: term.options.cursorStyle, cols: term.cols, rows: term.rows }
      })()`)
      await waitFor('!!document.querySelector(".session-current .rift-classic-terminal") && window.refs.get("term-" + window.store.activeTabId)?.term?.cols >= 40', 'Classic terminal not mounted')
      const classic = await inspectTerminal()
      if (classic.visible !== 'rgb(0, 0, 0)' || classic.background !== '#000000' || classic.foreground !== '#d8d8d8' || classic.cursor !== 'block' || classic.cols < 40 || classic.rows < 10) throw new Error('Classic terminal mismatch: ' + JSON.stringify(classic))
      console.log('CLASSIC_TERMINAL_OK', JSON.stringify(classic))
      await evaluate('window.store.setWorkbenchAppearance("light")')
      await waitFor('!document.querySelector(".wb-dark")', 'Light workspace theme')
      if ((await inspectTerminal()).visible !== classic.visible) throw new Error('Terminal background changed with workspace')
      await evaluate('window.store.setWorkbenchAppearance("dark")')
      await evaluate('window.store.setWorkbenchTerminalStyle("configured")')
      await waitFor('!document.querySelector(".session-current .rift-classic-terminal")', 'Configured terminal style not selected')
      await evaluate('window.store.setWorkbenchTerminalStyle("classic")')
      await waitFor('!!document.querySelector(".session-current .rift-classic-terminal") && localStorage.getItem("riftterm-terminal-style") === "classic"', 'Classic terminal choice did not persist')
      console.log('TERMINAL_STYLE_SWITCH_OK')
      // Local renderer-only preview text, never sent to the SSH server.
      const esc = String.fromCharCode(27)
      const sample = ['', `${esc}[36m[INFO]${esc}[0m Connection ready`, `${esc}[32m[ OK ]${esc}[0m Service started`, `${esc}[33m[WARN]${esc}[0m Example warning`, `${esc}[31m[ERR ]${esc}[0m Example error`, `${esc}[35m127.0.0.1${esc}[0m   ${esc}[34m/home/demo${esc}[0m`, ''].join(String.fromCharCode(13, 10))
      await evaluate(`new Promise(resolve => window.refs.get('term-' + window.store.activeTabId).term.write(${JSON.stringify(sample)}, resolve))`)
      await pause(250)
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-classic-terminal.png'), (await win.webContents.capturePage()).toPNG())
      await mouse(pane + ' .real-file-item[title=docs]', 2)
      await waitFor('document.querySelector(".wb-remote-dock input[aria-label=\'Remote directory\']")?.value === "/docs"', 'Mouse directory navigation')
      await waitFor('!!document.querySelector(".wb-remote-dock .real-file-item[title=\'readme.txt\']")', 'Directory contents missing')
      console.log('MOUSE_NAVIGATION_OK')
      // Replace the native picker in this isolated renderer only. The file
      // listing, transfer queue, SFTP transport and local writes are real.
      nextDialogSelection = [source]
      await click(pane + ' button[aria-label="Upload files"]')
      const deadline = Date.now() + 18000
      const uploaded = path.join(remote, 'docs', 'upload-smoke.txt')
      const expected = fs.readFileSync(source, 'utf8')
      while ((!fs.existsSync(uploaded) || fs.readFileSync(uploaded, 'utf8') !== expected) && Date.now() < deadline) await pause(200)
      if (!fs.existsSync(path.join(remote, 'docs', 'upload-smoke.txt'))) throw new Error('Upload did not complete')
      if (fs.readFileSync(path.join(remote, 'docs', 'upload-smoke.txt'), 'utf8') !== fs.readFileSync(source, 'utf8')) throw new Error('Upload mismatch')
      console.log('UPLOAD_OK')
      await mouse(pane + ' .real-file-item[title="readme.txt"]')
      await waitFor('!document.querySelector(".wb-remote-dock button[aria-label=\'Download selected\']")?.disabled', 'Mouse file selection')
      nextDialogSelection = [output]
      await click(pane + ' button[aria-label="Download selected"]')
      const downloadDeadline = Date.now() + 18000
      const downloaded = path.join(output, 'readme.txt')
      const expectedDownload = fs.readFileSync(path.join(remote, 'docs', 'readme.txt'), 'utf8')
      while ((!fs.existsSync(downloaded) || fs.readFileSync(downloaded, 'utf8') !== expectedDownload) && Date.now() < downloadDeadline) await pause(200)
      if (!fs.existsSync(path.join(output, 'readme.txt')) || fs.readFileSync(path.join(output, 'readme.txt'), 'utf8') !== 'remote fixture\n') throw new Error('Download mismatch')
      console.log('DOWNLOAD_OK')
      await click('.wb-side-rail button[title="Saved sessions"]')
      await waitFor('window.store.sidebarPanelTab === "bookmarks" && !!document.querySelector(".wb-dock-content .tree-list")', 'Session tree not accessible')
      await click('.wb-side-rail button[title="Remote file browser"]')
      await waitFor('document.querySelector(".wb-remote-dock input[aria-label=\'Remote directory\']")?.value === "/docs"', 'SFTP state not retained')
      fs.writeFileSync(path.resolve(__dirname, '../work/workbench-ssh-browser.png'), (await win.webContents.capturePage()).toPNG())
      await click('.workbench-toolbar button[title=Session]')
      await waitFor('!!document.querySelector(".wb-protocols")', 'SFTP creation dialog')
      await click('.wb-protocols button[title=SFTP]')
      await waitFor('document.querySelector(".wb-protocols button[title=SFTP]")?.getAttribute("aria-pressed") === "true"', 'SFTP selector')
      const setField = (name, value) => evaluate(`(() => {
        const input = document.querySelector('.wb-connection-form input[id$="_' + ${JSON.stringify(name)} + '"]')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, String(${JSON.stringify(value)}))
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      for (const [name, value] of Object.entries({ host: '127.0.0.1', username: TEST_USERNAME, password: TEST_PASSWORD, port: server.address().port })) {
        if (!await setField(name, value)) throw new Error('Missing SFTP form field: ' + name)
      }
      await pause(250)
      await click('.wb-connection-actions button[type=submit]')
      await waitFor('window.store.tabs.some(t => t.type === "ssh" && t.enableSsh === false && t.enableSftp === true && t.id === window.store.activeTabId)', 'SFTP file-only tab missing')
      await waitFor('window.store.currentTab?.status === "success" && !!document.querySelector(".session-current .sftp-remote-section .real-file-item[title=docs]")', 'Independent SFTP listing missing', 24000)
      await waitFor('window.store.bookmarks.some(t => t.type === "ssh" && t.enableSsh === false && t.enableSftp === true)', 'Saved SFTP type not retained')
      console.log('SFTP_SESSION_OK')
      fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-sftp.png'), (await win.webContents.capturePage()).toPNG())

      await click('.workbench-toolbar button[title=Session]')
      await waitFor('!!document.querySelector(".wb-protocols")', 'FTPS creation dialog')
      await click('.wb-protocols button[title=FTPS]')
      await waitFor('document.querySelector(".wb-protocols button[title=FTPS]")?.getAttribute("aria-pressed") === "true"', 'FTPS selector')
      if (!await setField('host', 'example.invalid')) throw new Error('FTPS host missing')
      await pause(150)
      await evaluate('[...document.querySelectorAll(\'.wb-connection-actions button\')].find(b => b.textContent.trim() === \'Save\')?.click()')
      await waitFor('window.store.bookmarks.some(t => t.type === "ftp" && t.secure === true && t.host === "example.invalid")', 'FTPS flags not saved')
      await click('.wb-session-dialog .ant-modal-close')
      await waitFor('!window.store.workbenchSessionDialog', 'FTPS dialog close')
      console.log('FTPS_SAVE_OK')

      await click('.workbench-toolbar button[title=Session]')
      await waitFor('!!document.querySelector(".wb-protocols")', 'File creation dialog')
      await click('.wb-protocols button[title=File]')
      await waitFor('document.querySelector(".wb-protocols button[title=File]")?.getAttribute("aria-pressed") === "true"', 'File selector')
      if (!await setField('startDirectoryLocal', root)) throw new Error('Local directory field missing')
      await pause(150)
      await click('.wb-connection-actions button[type=submit]')
      await waitFor('window.store.tabs.some(t => t.type === "local" && t.workbenchFileOnly === true && t.id === window.store.activeTabId && t.pane === "fileManager")', 'Local File tab missing')
      await waitFor('Array.from(document.querySelectorAll(".session-current .sftp-local-section .real-file-item")).some(el => el.title === "upload-smoke.txt")', 'Local file list missing', 16000)
      console.log('LOCAL_FILE_OK')
      console.log('SSH_SMOKE_OK')
      await finish(0)
    } catch (error) {
      console.error('SSH_SMOKE_FAILED', error.stack || error.message)
      try { fs.writeFileSync(path.resolve(__dirname, '../work/workbench-ssh-failure.png'), (await win.webContents.capturePage()).toPNG()) } catch (_) {}
      await finish(1)
    }
  })
}
app.on('browser-window-created', (_event, win) => registerWindow(win))
startTestSshServer({ port: 0, rootDir: remote, onExec: command => remoteExecs.push(command) }).then(value => {
  server = value
  ensureKnownHostsEntry(server.address().port)
  require('../work/app/workbench-entry.js')
}).catch(error => { console.error(error); finish(1) })
