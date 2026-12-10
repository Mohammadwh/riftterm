// A dedicated local-file window with a narrow, sender-checked preload.
// No normal application renderer or SSH backend is started before unlock.
const { BrowserWindow, ipcMain, app } = require('electron')
const { resolve: pathResolve } = require('node:path')
const vault = require('./rift-vault-instance')
const systemKey = require('./rift-system-key')
const { iconPath } = require('../common/runtime-constants')
const channel = 'rift-vault-startup'
const page = pathResolve(__dirname, '../vault/startup.html')

async function unlockAtStartup (database) {
  const setup = !vault.exists()
  if (setup && database.hasRiftEncryptedRows()) throw new Error('Master key file is missing. Restore your original vault key file; no new key was created.')
  // First setup and recovery require a password. Ordinary launches use the
  // operating system's keyring, without storing the master password.
  if (!setup && await vault.unlockWithSystem(systemKey)) {
    try {
      await database.migrateRiftVault()
      return true
    } catch {
      vault.clear()
    }
  }
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({
      width: 520,
      height: 410,
      minWidth: 450,
      minHeight: 350,
      title: 'RiftTerm — Master Password',
      icon: iconPath,
      resizable: true,
      autoHideMenuBar: true,
      backgroundColor: '#222426',
      webPreferences: {
        preload: pathResolve(__dirname, '../vault/preload.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        devTools: false,
        partition: 'riftterm-unlock'
      }
    })
    let done = false
    let busy = false
    win.setMenuBarVisibility(false)
    const trusted = event => !win.isDestroyed() && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame && event.senderFrame.url === require('node:url').pathToFileURL(page).href
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', event => event.preventDefault())
    ipcMain.handle(channel, async (event, request) => {
      if (!trusted(event) || done) throw new Error('Access denied.')
      if (request?.action === 'status') return { setup, systemAvailable: systemKey.available() }
      if (request?.action !== 'unlock' || busy) return { ok: false, error: 'Please wait.' }
      busy = true
      try {
        if (setup && !vault.exists()) await vault.initialize(request.password, request.confirmation)
        else await vault.unlock(request.password)
        await database.migrateRiftVault()
        // Failure to store the system-protected key is safe: the master
        // envelope remains valid and the next launch requests it again.
        try { await vault.enableSystemUnlock(systemKey) } catch {}
        done = true
        // Keep the window alive until the invoke response has been sent.
        setImmediate(() => {
          if (!win.isDestroyed()) win.destroy()
          resolve(true)
        })
        return { ok: true }
      } catch (error) {
        // Never log submitted credentials or raw database contents.
        return { ok: false, error: error.message || 'Vault operation failed.' }
      } finally { busy = false }
    })
    win.on('close', event => { if (busy) event.preventDefault() })
    win.on('closed', () => {
      ipcMain.removeHandler(channel)
      if (!done) {
        vault.clear()
        resolve(false)
      }
    })
    win.loadFile(page).catch(error => {
      done = true
      if (!win.isDestroyed()) win.destroy()
      reject(error)
    })
  })
}

app.on('will-quit', () => vault.clear())
module.exports = { unlockAtStartup }
