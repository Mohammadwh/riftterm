// Check the first-run master-password gate without entering a password or
// opening the normal app. Always use an isolated disposable profile.
const { app } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-lock-smoke-'))
process.env.WORKBENCH_PROFILE = root
process.env.NODE_ENV = 'production'
let finished = false
function finish (code) {
  if (finished) return
  finished = true
  app.exit(code)
}
setTimeout(() => { console.error('MASTER_GATE_TIMEOUT'); finish(1) }, 20000)
app.on('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', async () => {
    try {
      if (!win.webContents.getURL().endsWith('/vault/startup.html')) throw new Error('Normal renderer opened before master password')
      for (let i = 0; i < 30; i++) {
        const ready = await win.webContents.executeJavaScript('document.getElementById("password").type === "password" && !document.getElementById("confirmation-row").hidden && document.getElementById("submit").textContent === "Create & unlock"')
        if (ready) {
          try { fs.writeFileSync(path.resolve(__dirname, '../work/riftterm-master-setup.png'), (await win.webContents.capturePage()).toPNG()) } catch { console.warn('Screenshot unavailable; setup controls confirmed') }
          console.log('MASTER_SETUP_GATE_OK')
          finish(0)
          return
        }
        await new Promise(resolve => setTimeout(resolve, 150))
      }
      throw new Error('Master password setup controls missing')
    } catch (error) { console.error('MASTER_GATE_FAILED', error.message); finish(1) }
  })
})
require('../work/app/workbench-entry.js')
