// Isolated end-to-end startup, password prompt, and encrypted backup test.
const { app, dialog } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { startTestSshServer, stopTestSshServer, ensureKnownHostsEntry, TEST_USERNAME, TEST_PASSWORD } = require('../src/test/integration/lib/ssh-test-server')
const { readBackup } = require('../src/app/lib/rift-vault')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-vault-e2e-'))
const profile = path.join(root, 'profile')
const home = path.join(root, 'home')
const remote = path.join(root, 'remote')
for (const dir of [profile, home, remote]) fs.mkdirSync(dir)
fs.writeFileSync(path.join(remote, 'fixture.txt'), 'fixture')
process.env.WORKBENCH_PROFILE = profile
process.env.NODE_ENV = 'production'
process.env.HOME = home
app.setPath('home', home)
const master = 'disposable-fixture-master-2026'
const backup = 'disposable-fixture-backup-2026'
const sessionFile = path.join(root, 'sessions.riftsessions')
const passwordFile = path.join(root, 'passwords.riftpass')
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
let server
let done = false
let nextSave
let nextOpen
dialog.showSaveDialog = async () => ({ canceled: false, filePath: nextSave })
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [nextOpen] })
async function finish (code) {
  if (done) return
  done = true
  clearTimeout(timer)
  if (server) await stopTestSshServer(server)
  app.exit(code)
}
const timer = setTimeout(() => { console.error('VAULT_SMOKE_TIMEOUT'); finish(1) }, 100000)

function registerWindow (win) {
  win.webContents.once('did-finish-load', async () => {
    const ev = code => win.webContents.executeJavaScript(code)
    const waitFor = async (code, label, timeout = 15000) => {
      const until = Date.now() + timeout
      while (Date.now() < until) {
        if (win.isDestroyed()) throw new Error('Window closed: ' + label)
        if (await ev(code)) return
        await pause(150)
      }
      throw new Error(label)
    }
    const fill = (selector, value) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('Input missing'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(String(value))}); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); })()`)
    const click = selector => ev(`document.querySelector(${JSON.stringify(selector)})?.click()`)
    const button = (selector, name) => ev(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(el => el.textContent.trim() === ${JSON.stringify(name)} && !el.disabled)?.click()`)
    const field = (label, value) => fill('input[aria-label=' + JSON.stringify(label) + ']', value)
    const shot = async name => {
      await pause(200)
      try { fs.writeFileSync(path.resolve(__dirname, '../work/' + name + '.png'), (await win.webContents.capturePage()).toPNG()) } catch { console.warn('Screenshot unavailable') }
    }
    try {
      if (win.webContents.getURL().endsWith('/vault/startup.html')) {
        await waitFor('document.getElementById("submit").textContent === "Create & unlock"', 'First-run master setup missing')
        await shot('riftterm-master-setup')
        await fill('#password', master)
        await fill('#confirmation', master)
        await click('#submit')
        console.log('MASTER_SETUP_SUBMITTED')
        return
      }
      win.setMinimumSize(900, 550)
      win.setContentSize(1280, 800)
      win.show()
      win.maximize()
      await waitFor('window.store?.configLoaded && !!document.querySelector(".wb-sidebar")', 'Main application did not unlock', 25000)
      console.log('MASTER_SETUP_UNLOCK_OK')
      await click('.workbench-toolbar button[title=Session]')
      await waitFor('!!document.querySelector(".wb-connection-form input[id$=_host]")', 'New SSH session missing')
      await fill('.wb-connection-form input[id$=_host]', '127.0.0.1')
      await fill('.wb-connection-form input[id$=_username]', TEST_USERNAME)
      await fill('.wb-connection-form input[id$=_port]', server.address().port)
      await pause(250)
      await button('.wb-connection-actions button', 'Save')
      await waitFor('window.store.bookmarks.some(b => b.host === "127.0.0.1" && !b.password)', 'Blank password was not accepted')
      const id = await ev('window.store.bookmarks.find(b => b.host === "127.0.0.1").id')
      await click('.wb-session-dialog .ant-modal-close')
      await waitFor('!window.store.workbenchSessionDialog', 'Session editor did not close')
      console.log('EMPTY_PASSWORD_SAVE_OK')
      const connect = async () => {
        await ev(`window.store.onSelectBookmark(${JSON.stringify(id)})`)
        await waitFor('!!document.querySelector(".rift-terminal-login input[type=password]")', 'Inline SSH prompt missing')
        await shot('riftterm-ssh-password-prompt')
        await field('SSH password', TEST_PASSWORD)
        await click('.rift-terminal-login button[type=submit]')
        await waitFor('!!document.querySelector(".rift-password-offer")', 'Post-authentication save offer missing', 25000)
        await waitFor('window.store.currentTab?.status === "success"', 'SSH auth failed')
      }
      await connect()
      await button('.rift-password-offer button', 'No, do not save')
      await waitFor('!document.querySelector(".rift-password-offer")', 'Decline did not close offer')
      if (await ev(`!!window.store.bookmarks.find(b=>b.id===${JSON.stringify(id)}).password`)) throw new Error('Declined credential was saved')
      if (await ev('window.store.history.some(h=>h.tab?.password)')) throw new Error('Declined credential leaked to history')
      await ev('window.store.delTab(window.store.activeTabId)')
      await connect()
      await shot('riftterm-save-password')
      await button('.rift-password-offer button', 'Save password')
      await waitFor(`window.store.bookmarks.find(b=>b.id===${JSON.stringify(id)})?.password === ${JSON.stringify(TEST_PASSWORD)}`, 'Accepted password not saved')
      console.log('SSH_PROMPT_CONSENT_OK')
      await ev('window.store.riftPasswordManagerOpen = true')
      await waitFor('Array.from(document.querySelectorAll("input")).some(el=>el.getAttribute("aria-label") === "Master password")', 'Manager reauthentication missing')
      await field('Master password', 'fixture-wrong-master-123')
      await button('.rift-secrets-dialog button', 'Unlock')
      await waitFor('document.querySelector(".rift-secret-error")?.textContent.includes("Incorrect")', 'Wrong master was not rejected')
      if (await ev('!!document.querySelector(".rift-password-table")')) throw new Error('Password manager opened with wrong master')
      await field('Master password', master)
      await button('.rift-secrets-dialog button', 'Unlock')
      await waitFor('!!document.querySelector(".rift-password-table tbody tr .rift-password-value")', 'Manager unlock failed')
      await shot('riftterm-password-manager')
      console.log('PASSWORD_MANAGER_REAUTH_OK')
      await click('.rift-password-table button[title="Show / hide password"]')
      await waitFor('Array.from(document.querySelectorAll("input")).some(el=>el.getAttribute("aria-label")==="Verify master password")', 'Reveal did not require fresh verification')
      if (await ev('Array.from(document.querySelectorAll(".rift-password-value")).some(el=>el.textContent!=="••••••••")')) throw new Error('Password revealed before verification')
      await field('Verify master password', master)
      await button('.rift-secrets-dialog button', 'Verify')
      await waitFor('Array.from(document.querySelectorAll(".rift-password-value")).some(el=>el.textContent!=="••••••••")', 'Verified reveal failed')
      await click('.rift-password-table button[title="Show / hide password"]')
      await button('.rift-secret-toolbar button', 'Lock manager')
      await waitFor('!document.querySelector(".rift-password-table")', 'Manager did not lock')
      await field('Master password', master)
      await button('.rift-secrets-dialog button', 'Unlock')
      await waitFor('!!document.querySelector(".rift-password-table")', 'Manager unlock after lock failed')
      console.log('PASSWORD_REVEAL_REAUTH_LOCK_OK')
      nextSave = passwordFile
      await button('.rift-secret-toolbar button', 'Export passwords')
      await waitFor('Array.from(document.querySelectorAll("input")).some(el=>el.getAttribute("aria-label") === "Current master password")', 'Password export dialog missing')
      await field('Current master password', master)
      await field('Backup password (12+ characters)', backup)
      await field('Confirm backup password', backup)
      await button('.rift-secrets-dialog button', 'Export encrypted file')
      await waitFor('!window.store.riftTransferRequest', 'Password export failed')
      const passwordData = await readBackup(passwordFile, 'passwords', backup)
      if (!passwordData.passwords.some(row => row.id === id && row.password === TEST_PASSWORD)) throw new Error('Backup credential mismatch')
      if (fs.readFileSync(passwordFile, 'utf8').includes(TEST_PASSWORD)) throw new Error('Plaintext password in export')
      // Remove only the test credential, import it back, verify matching identity.
      await ev(`window.store.editItem(${JSON.stringify(id)}, {password: ''}, 'bookmarks');`)
      nextOpen = passwordFile
      await button('.rift-secret-toolbar button', 'Import passwords')
      await field('Current master password', master)
      await field('Backup password', backup)
      await button('.rift-secrets-dialog button', 'Choose backup file')
      await waitFor('Array.from(document.querySelectorAll(".rift-secrets-dialog h3")).some(el=>el.textContent==="Confirm import")', 'Password import preview missing')
      await button('.rift-secrets-dialog button', 'Import')
      await waitFor(`window.store.bookmarks.find(b=>b.id===${JSON.stringify(id)})?.password === ${JSON.stringify(TEST_PASSWORD)}`, 'Password import failed')
      await button('.rift-secrets-dialog button', 'Close')
      console.log('PASSWORD_BACKUP_ROUNDTRIP_OK')
      nextSave = sessionFile
      await ev('window.store.riftTransferRequest={kind:"sessions",mode:"export"}')
      await waitFor('Array.from(document.querySelectorAll("input")).some(el=>el.getAttribute("aria-label") === "Current master password")', 'Session export dialog missing')
      await field('Current master password', master)
      await field('Backup password (12+ characters)', backup)
      await field('Confirm backup password', backup)
      await button('.rift-secrets-dialog button', 'Export encrypted file')
      await waitFor('!window.store.riftTransferRequest', 'Sessions export failed')
      const sessionData = await readBackup(sessionFile, 'sessions', backup)
      const exported = sessionData.bookmarks.find(b => b.id === id)
      if (!exported || exported.password || JSON.stringify(sessionData).includes(TEST_PASSWORD)) throw new Error('Session backup leaked credential')
      await ev(`window.store.delItem({id:${JSON.stringify(id)}}, 'bookmarks')`)
      nextOpen = sessionFile
      await ev('window.store.riftTransferRequest={kind:"sessions",mode:"import"}')
      await waitFor('Array.from(document.querySelectorAll("input")).some(el=>el.getAttribute("aria-label") === "Current master password")', 'Session import dialog missing')
      await field('Current master password', master)
      await field('Backup password', backup)
      await button('.rift-secrets-dialog button', 'Choose backup file')
      await waitFor('Array.from(document.querySelectorAll(".rift-secrets-dialog h3")).some(el=>el.textContent==="Confirm import")', 'Session import preview missing')
      await button('.rift-secrets-dialog button', 'Import')
      await waitFor(`window.store.bookmarks.some(b=>b.id===${JSON.stringify(id)} && !b.password)`, 'Session import failed')
      console.log('SESSION_BACKUP_ROUNDTRIP_OK')
      const dbPath = path.join(profile, 'data/users/default_user/electerm.db')
      await pause(900)
      const db = new DatabaseSync(dbPath, { readOnly: true })
      const rows = db.prepare('SELECT data FROM bookmarks').all()
      if (!rows.length || !rows.every(row => row.data.startsWith('enc:rift1:'))) throw new Error('Database row is not vault encrypted')
      db.close()
      console.log('VAULT_STORAGE_OK')
      console.log('VAULT_SMOKE_OK')
      await finish(0)
    } catch (error) {
      console.error('VAULT_SMOKE_FAILED', error.message)
      try { await shot('riftterm-vault-failure') } catch {}
      await finish(1)
    }
  })
}
app.on('browser-window-created', (_event, win) => registerWindow(win))
startTestSshServer({ port: 0, rootDir: remote }).then(value => {
  server = value
  ensureKnownHostsEntry(server.address().port)
  require('../work/app/workbench-entry.js')
}).catch(error => { console.error(error.message); finish(1) })
