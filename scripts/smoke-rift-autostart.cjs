// Exercise automatic startup against the real OS keyring using a disposable
// encrypted profile. Never load the user's actual profile or credentials.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const master = 'disposable-rift-autostart-fixture'
const updatedMaster = 'disposable-rift-autostart-updated'
const marker = 'rift-autostart-fixture-session'
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

async function controller () {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-autostart-test-'))
  const home = path.join(root, 'home')
  const profile = path.join(root, 'profile')
  fs.mkdirSync(home)
  process.env.DATA_PATH = path.join(profile, 'data')
  const { RiftVault } = require('../src/app/lib/rift-vault')
  const { createDb } = require('../src/app/lib/sqlite')
  const filename = path.join(process.env.DATA_PATH, 'users/default_user/riftterm-master-key.json')
  const vault = new RiftVault(filename)
  try {
    // Simulate a profile from the previous release, without a system wrap.
    await vault.initialize(master, master)
    const database = createDb(profile, 'default_user', {
      vaultMode: true,
      legacyDecrypt: x => x,
      enc: (value, context) => vault.encrypt(value, context),
      dec: (value, context) => vault.decrypt(value, context)
    })
    await database.dbAction('bookmarks', 'insert', {
      _id: marker,
      title: 'Disposable startup fixture',
      type: 'ssh',
      host: 'example.invalid',
      username: 'test',
      port: 22,
      authType: 'password',
      password: 'synthetic-connection-secret'
    })
    vault.clear()
    const electron = require('electron')
    for (const phase of ['upgrade', 'automatic', 'after-change']) {
      const result = spawnSync(electron, [__filename, '--ozone-platform=x11', '--password-store=gnome-libsecret'], {
        stdio: 'inherit',
        timeout: 45000,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          RIFT_AUTOSTART_TEST_PHASE: phase,
          WORKBENCH_PROFILE: profile,
          HOME: home
        }
      })
      if (result.error) throw result.error
      assert.equal(result.status, 0, 'Startup phase failed: ' + phase)
      const envelope = JSON.parse(fs.readFileSync(filename, 'utf8'))
      assert.equal(envelope.systemUnlock?.version, 1)
      assert.ok(!JSON.stringify(envelope).includes(master))
      assert.ok(!JSON.stringify(envelope).includes(updatedMaster))
    }
    console.log('AUTOSTART_RESTART_ROUNDTRIP_OK')
  } finally {
    vault.clear()
    fs.rmSync(root, { recursive: true, force: true })
  }
}

function worker () {
  const { app } = require('electron')
  const phase = process.env.RIFT_AUTOSTART_TEST_PHASE
  app.setPath('home', process.env.HOME)
  let gate = false
  let finished = false
  const finish = code => {
    if (finished) return
    finished = true
    app.exit(code)
  }
  setTimeout(() => { console.error('AUTOSTART_TIMEOUT', phase); finish(1) }, 35000)
  app.on('browser-window-created', (_event, win) => {
    win.webContents.once('did-finish-load', async () => {
      const evaluate = js => win.webContents.executeJavaScript(js)
      const waitFor = async (js, label) => {
        for (let i = 0; i < 100; i++) {
          if (await evaluate(js)) return
          await pause(150)
        }
        throw new Error(label)
      }
      const fill = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('Missing fixture input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); })()`)
      try {
        if (win.webContents.getURL().endsWith('/vault/startup.html')) {
          gate = true
          assert.equal(phase, 'upgrade', 'Unexpected startup password gate')
          await waitFor('document.getElementById("description").textContent.includes("existing master password")', 'Existing-profile prompt missing')
          assert.equal(await evaluate('document.querySelector("header img").getAttribute("src")'), '../assets/images/riftterm.png')
          await fill('#password', master)
          await evaluate('document.getElementById("submit").click(); true')
          return
        }
        assert.equal(gate, phase === 'upgrade')
        await waitFor('window.store?.configLoaded && !!document.querySelector(".wb-sidebar")', 'Main workspace not ready')
        await waitFor('window.store.bookmarks.some(b => b.id === ' + JSON.stringify(marker) + ')', 'Migrated fixture session missing')
        assert.match(win.getTitle(), /RiftTerm/)
        assert.ok(!/electerm/i.test(win.getTitle()))
        assert.equal(await evaluate('document.querySelector(".wb-brand-logo")?.getAttribute("src")'), 'images/riftterm.png')
        const protector = require('../work/app/lib/rift-system-key')
        assert.ok(protector.available(), 'Secure OS keyring unavailable')
        if (phase === 'automatic' || phase === 'after-change') {
          await evaluate('window.store.riftPasswordManagerOpen = true; true')
          await waitFor('Array.from(document.querySelectorAll("input")).some(el => el.getAttribute("aria-label") === "Master password")', 'Password manager did not require master password')
          assert.equal(await evaluate('!!document.querySelector(".rift-password-table")'), false)
          await fill('input[aria-label="Master password"]', phase === 'after-change' ? updatedMaster : master)
          await evaluate('Array.from(document.querySelectorAll(".rift-secrets-dialog button")).find(b => b.textContent.trim() === "Unlock").click(); true')
          await waitFor('!!document.querySelector(".rift-password-table .rift-password-value")', 'Password manager unlock failed')
          if (phase === 'automatic') {
            const vault = require('../work/app/lib/rift-vault-instance')
            await vault.change(master, updatedMaster, updatedMaster, protector)
            assert.ok(await vault.verify(updatedMaster))
            await assert.rejects(vault.verify(master))
          }
        }
        console.log('AUTOSTART_PHASE_OK', phase)
        finish(0)
      } catch (error) {
        console.error('AUTOSTART_FAILED', phase, error.message)
        finish(1)
      }
    })
  })
  require('../work/app/workbench-entry.js')
}

if (process.env.RIFT_AUTOSTART_TEST_PHASE) worker()
else controller().catch(error => { console.error(error.message); process.exitCode = 1 })
