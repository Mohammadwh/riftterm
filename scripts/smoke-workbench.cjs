// Run with the project's Electron executable (a disposable profile only).
const { app } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'workbench-smoke-'))
process.env.WORKBENCH_PROFILE = profile
process.env.NODE_ENV = 'production'
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const timeout = setTimeout(() => { console.error('SMOKE_TIMEOUT'); app.exit(1) }, 180000)
app.on('browser-window-created', (_event, win) => {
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
    try {
      win.setMinimumSize(900, 550)
      win.setContentSize(1280, 800)
      win.show()
      win.maximize()
      await pause(1200)
      let state
      for (let i = 0; i < 50; i++) {
        state = await win.webContents.executeJavaScript(`(() => {
          const s = window.store
          const box = selector => {
            const node = document.querySelector(selector)
            if (!node) return null
            const r = node.getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height }
          }
          return { ready: !!s?.configLoaded, mobile: s?.isMobile, width: innerWidth, height: innerHeight,
            sidebar: box('.wb-sidebar'), toolbar: box('.wb-chrome'), layout: box('.layout-wrap'), home: box('.wb-home'), tree: box('.wb-dock-content .tree-list') }
        })()`)
        if (state.ready && state.sidebar && state.tree && state.home && state.width >= 900 && state.height >= 550 && state.tree.height >= 150 && Math.abs(state.layout.x + state.layout.width - state.width) <= 2 && state.layout.y + state.layout.height <= state.height + 2) break
        await pause(300)
      }
      console.log('GEOMETRY', JSON.stringify(state))
      if (!state?.ready || state.mobile || !state.sidebar || !state.toolbar || !state.tree || !state.home || state.sidebar.width < 170 || state.width < 900 || state.height < 550 || state.tree.height < 150) throw new Error('Desktop shell missing')
      if (Math.abs(state.sidebar.x + state.sidebar.width - state.layout.x) > 2 || Math.abs(state.toolbar.height - state.layout.y) > 2) throw new Error('Desktop layout overlaps')
      if (Math.abs(state.layout.x + state.layout.width - state.width) > 2 || state.layout.y + state.layout.height > state.height + 2) throw new Error('Layout exceeds viewport')
      await win.webContents.executeJavaScript(`(() => {
        const s = window.store
        const fixture = { id: 'workbench-smoke-fixture', title: 'Workbench test session', host: 'example.invalid', username: 'test', port: 22, type: 'ssh', authType: 'password' }
        s.addItem(fixture, 'bookmarks')
        const group = s.bookmarkGroups.find(g => g.bookmarkIds)
        if (!group) throw new Error('No bookmark group')
        group.bookmarkIds.push(fixture.id)
        s.expandBookmarks()
      })()`)
      await pause(600)
      const fixtureVisible = await win.webContents.executeJavaScript("document.querySelector('.wb-dock-content').innerText.includes('Workbench test session')")
      console.log('SAVED_SESSION_VISIBLE', fixtureVisible)
      if (!fixtureVisible) throw new Error('Saved session missing from tree')
      await win.webContents.executeJavaScript('(() => { const i = document.querySelector(\'.wb-home-search input\'); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, \'value\').set; setter.call(i, \'Workbench test\'); i.dispatchEvent(new Event(\'input\', { bubbles: true })); })()')
      await pause(300)
      const searchVisible = await win.webContents.executeJavaScript("document.querySelector('.wb-recent').innerText.includes('Workbench test session')")
      console.log('HOME_SEARCH', searchVisible)
      if (!searchVisible) throw new Error('Home search did not return saved session')
      const evaluate = js => win.webContents.executeJavaScript(js)
      const waitFor = async (js, label) => {
        for (let i = 0; i < 35; i++) {
          if (await evaluate(js)) return
          await pause(150)
        }
        throw new Error(label)
      }
      const dark = await evaluate(`(() => {
        const node = document.querySelector(".wb-sidebar")
        return document.querySelector(".wb-dark") && getComputedStyle(node).backgroundColor
      })()`)
      if (dark !== 'rgb(34, 36, 39)') throw new Error('Dark palette not applied: ' + dark)
      await evaluate('document.querySelector(".workbench-toolbar button[title=Theme]").click()')
      await waitFor('!document.querySelector(".wb-dark") && getComputedStyle(document.querySelector(".wb-sidebar")).backgroundColor === "rgb(255, 255, 255)"', 'Light palette not applied')
      await evaluate('document.querySelector(".workbench-toolbar button[title=Theme]").click()')
      await waitFor('!!document.querySelector(".wb-dark") && localStorage.getItem("workbench-appearance") === "dark"', 'Dark preference not saved')
      console.log('THEME_SWITCH_OK')
      const shotDark = await win.webContents.capturePage()
      fs.writeFileSync(path.resolve(__dirname, '../work/workbench-dark.png'), shotDark.toPNG())
      await evaluate('document.querySelector(".workbench-toolbar button[title=Tunneling]").click()')
      await waitFor('document.body.innerText.includes("SSH tunnel manager") && document.body.innerText.includes("New tunnel")', 'Tunnel manager missing')
      const clickText = text => evaluate(`(() => {
        const button = [...document.querySelectorAll(".ant-modal button")].find(b => b.innerText.trim() === ${JSON.stringify(text)} && !b.disabled)
        if (!button) return false
        button.click()
        return true
      })()`)
      if (!await clickText('New tunnel')) throw new Error('New tunnel action missing')
      await waitFor('document.body.innerText.includes("Create SSH tunnel") && document.body.innerText.includes("Save tunnel")', 'Tunnel editor missing')
      await evaluate(`(() => {
        const el = [...document.querySelectorAll(".wb-tunnel-editor input")].find(i => i.id.endsWith("name") || i.id === "name")
        if (el) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set
          setter.call(el, "UI smoke forward")
          el.dispatchEvent(new Event("input", { bubbles: true }))
        }
      })()`)
      if (!await clickText('Save tunnel')) throw new Error('Save tunnel action missing')
      await waitFor('window.store.bookmarks.find(b => b.id === "workbench-smoke-fixture")?.sshTunnels?.length === 1', 'Saved tunnel was not persisted to bookmark state')
      await waitFor('!!document.querySelector(".wb-tunnel-row")', 'Saved tunnel row missing')
      console.log('TUNNEL_SAVE_OK')
      const shotTunnel = await win.webContents.capturePage()
      fs.writeFileSync(path.resolve(__dirname, '../work/workbench-tunnels.png'), shotTunnel.toPNG())
      await evaluate('[...document.querySelectorAll(".ant-tabs-tab")].find(n => n.innerText.includes("Live connections"))?.click()')
      await waitFor('document.body.innerText.includes("Connect to an SSH server before starting a live tunnel")', 'Disconnected state missing')
      console.log('TUNNEL_LIVE_EMPTY_OK')
      await evaluate('document.querySelector(".ant-modal-close")?.click()')
      await pause(250)
      await evaluate('document.querySelector(".workbench-toolbar button[title=MultiExec]").click()')
      await waitFor('document.body.innerText.includes("MultiExec") && document.body.innerText.includes("Open a local terminal or connect to SSH first")', 'MultiExec empty state missing')
      await evaluate('document.querySelector(".ant-modal-close")?.click()')
      await pause(250)
      await evaluate('document.querySelector(".workbench-toolbar button[title=Transfers]").click()')
      await waitFor('document.body.innerText.includes("No active or recorded file transfers")', 'Transfer manager missing')
      console.log('TOOLS_OK')
      await evaluate('document.querySelector(".ant-modal-close")?.click()')
      await pause(250)
      const shot = await win.webContents.capturePage()
      fs.writeFileSync(path.resolve(__dirname, '../work/workbench-smoke.png'), shot.toPNG())
      console.log('SMOKE_OK')
      clearTimeout(timeout)
      app.exit(0)
    } catch (error) {
      console.error('SMOKE_FAILED', error.message)
      clearTimeout(timeout)
      app.exit(1)
    }
  })
})
require('../work/app/workbench-entry.js')
