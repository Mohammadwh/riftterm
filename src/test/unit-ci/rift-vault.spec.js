const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { RiftVault, writeBackup, readBackup } = require('../../app/lib/rift-vault')
const { createDb } = require('../../app/lib/sqlite')

test('RiftTerm vault encrypts legacy and new database records, fails closed, and rewraps the key', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-vault-test-'))
  const previous = process.env.DATA_PATH
  process.env.DATA_PATH = temp
  const master = 'fixture-master-unique-01'
  const replacement = 'fixture-master-unique-02'
  const secret = 'fixture-ssh-password-abc'
  const keyFile = path.join(temp, 'master.json')
  try {
    const legacy = createDb(temp, 'test', { enc: x => x, dec: x => x })
    await legacy.dbAction('bookmarks', 'insert', { _id: 'legacy', host: 'example.invalid', password: secret })
    await legacy.dbAction('history', 'insert', { _id: 'history', tab: { password: secret } })
    await legacy.dbAction('data', 'insert', { _id: 'userConfigNoEncrypt', allowMultiInstance: false })
    const vault = new RiftVault(keyFile)
    await assert.rejects(vault.initialize('short', 'short'))
    await vault.initialize(master, master)
    assert.equal(fs.statSync(keyFile).mode & 0o777, 0o600)
    const rawKey = fs.readFileSync(keyFile, 'utf8')
    assert.ok(!rawKey.includes(master))
    const database = createDb(temp, 'test', {
      vaultMode: true,
      legacyDecrypt: x => x,
      enc: (value, context) => vault.encrypt(value, context),
      dec: (value, context) => vault.decrypt(value, context)
    })
    await database.migrateRiftVault()
    assert.equal((await database.dbAction('bookmarks', 'findOne', { _id: 'legacy' })).password, secret)
    assert.equal((await database.dbAction('history', 'findOne', { _id: 'history' })).tab.password, secret)
    await database.dbAction('bookmarks', 'insert', { _id: 'new', password: secret })
    const raw = new DatabaseSync(path.join(temp, 'users/test/electerm.db'))
    const rows = raw.prepare('SELECT data FROM bookmarks').all()
    assert.equal(rows.length, 2)
    assert.ok(rows.every(row => row.data.startsWith('enc:rift1:') && !row.data.includes(secret)))
    assert.ok(!fs.readFileSync(path.join(temp, 'users/test/electerm.db')).includes(Buffer.from(secret)))
    assert.throws(() => vault.decrypt(rows[0].data.slice(4), 'incorrect-row-context'))
    raw.close()
    await assert.rejects(vault.verify('wrong-password-abc'))
    await vault.change(master, replacement, replacement)
    vault.clear()
    await assert.rejects(database.dbAction('bookmarks', 'find', {}))
    const reopened = new RiftVault(keyFile)
    await assert.rejects(reopened.unlock(master))
    await reopened.unlock(replacement)
    const db = createDb(temp, 'test', { vaultMode: true, legacyDecrypt: x => x, enc: (v, c) => reopened.encrypt(v, c), dec: (v, c) => reopened.decrypt(v, c) })
    await db.migrateRiftVault()
    assert.equal((await db.dbAction('bookmarks', 'findOne', { _id: 'new' })).password, secret)
    reopened.clear()
  } finally {
    if (previous === undefined) delete process.env.DATA_PATH
    else process.env.DATA_PATH = previous
    fs.rmSync(temp, { recursive: true, force: true })
  }
})

test('encrypted backups authenticate their contents and kind and never write plaintext', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-backup-test-'))
  const filename = path.join(temp, 'passwords.riftpass')
  const password = 'fixture-backup-password'
  const payload = { version: 1, passwords: [{ password: 'only-a-test-secret' }] }
  try {
    await writeBackup(filename, 'passwords', payload, password, password)
    const raw = fs.readFileSync(filename, 'utf8')
    assert.ok(!raw.includes('only-a-test-secret'))
    assert.ok(!raw.includes(password))
    assert.equal(fs.statSync(filename).mode & 0o777, 0o600)
    assert.deepEqual(await readBackup(filename, 'passwords', password), payload)
    await assert.rejects(readBackup(filename, 'passwords', 'wrong-backup-password'))
    await assert.rejects(readBackup(filename, 'sessions', password))
    const modified = JSON.parse(raw)
    const bytes = Buffer.from(modified.ciphertext, 'base64')
    bytes[0] ^= 1
    modified.ciphertext = bytes.toString('base64')
    fs.writeFileSync(filename, JSON.stringify(modified))
    await assert.rejects(readBackup(filename, 'passwords', password))
  } finally { fs.rmSync(temp, { recursive: true, force: true }) }
})

test('RiftTerm asks for consent only after a successful SSH authentication', async () => {
  const { openBookmarkSession, getBookmarkPasswordRequest, currentPasswordOffer, settlePasswordOffer } = await import('../../client/common/bookmark-password.js')
  const previous = globalThis.window
  globalThis.window = { ...previous, et: { workbenchDesktop: true } }
  const bookmark = { id: 'fixture', type: 'ssh', host: 'example.invalid', username: 'test' }
  const tab = { ...bookmark, id: 'tab', from: 'bookmarks', srcId: bookmark.id }
  const store = {
    bookmarks: [bookmark],
    tabs: [tab],
    config: {},
    editItem: (id, patch) => Object.assign(bookmark, patch),
    updateTab: (id, patch) => Object.assign(tab, patch)
  }
  const connect = accepted => {
    const opts = { ...tab, proxy: '', tabId: tab.id }
    return openBookmarkSession(opts, store, () => {
      const request = getBookmarkPasswordRequest(opts.bookmarkPasswordRequest)
      assert.equal(request.afterLogin, true)
      request.answers.set('typed', { username: 'test', password: 'synthetic-fixture' })
      assert.equal(currentPasswordOffer(), null)
      return { acceptedPasswordPrompt: accepted ? 'typed' : undefined }
    })
  }
  try {
    await connect(false)
    assert.equal(currentPasswordOffer(), null)
    await connect(true)
    assert.equal(bookmark.password, undefined)
    assert.equal(currentPasswordOffer().username, 'test')
    settlePasswordOffer(false)
    assert.equal(bookmark.password, undefined)
    await connect(true)
    assert.equal(settlePasswordOffer(true), true)
    assert.equal(bookmark.password, 'synthetic-fixture')
    assert.equal(tab.password, 'synthetic-fixture')
  } finally {
    while (currentPasswordOffer()) settlePasswordOffer(false)
    globalThis.window = previous
  }
})

test('RiftTerm password imports match account identity and session exports omit credentials by default', async () => {
  const { savedPasswords, previewPasswordImport, changeStoredPassword, exportSessions, prepareSessionImport } = await import('../../client/common/rift-backup.js')
  const bookmark = { id: 'fixture', host: 'example.invalid', username: 'test', password: 'fixture-value', type: 'ssh' }
  const store = { bookmarks: [bookmark], bookmarkGroups: [{ id: 'default', bookmarkIds: [bookmark.id], bookmarkGroupIds: [] }], editItem: (id, patch) => Object.assign(bookmark, patch) }
  const rows = savedPasswords(store)
  assert.equal(rows.length, 1)
  assert.equal(previewPasswordImport(store, { version: 1, passwords: rows }).matches.length, 1)
  assert.equal(changeStoredPassword(store, rows[0], 'another-fixture'), true)
  const exported = exportSessions(store, {}, false)
  assert.equal(prepareSessionImport(exported).bookmarks[0].password, undefined)
  assert.equal(exportSessions(store, {}, true).bookmarks[0].password, 'another-fixture')
  bookmark.host = 'different.invalid'
  assert.equal(previewPasswordImport(store, { version: 1, passwords: rows }).skipped, 1)
  assert.equal(changeStoredPassword(store, rows[0], 'unrelated-fixture'), false)
})

test('system unlock is optional, bound to the master envelope and retained after password change', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rift-system-key-test-'))
  const filename = path.join(temp, 'master.json')
  const master = 'fixture-original-master'
  const replacement = 'fixture-replacement-master'
  // Opaque handles model a separate secure OS store for the unit test.
  const secrets = new Map()
  let available = true
  const protector = {
    available: () => available,
    seal: value => {
      const token = require('node:crypto').randomUUID()
      secrets.set(token, value)
      return token
    },
    open: token => {
      if (!secrets.has(token)) throw new Error('Missing secure key')
      return secrets.get(token)
    }
  }
  const vault = new RiftVault(filename)
  try {
    await vault.initialize(master, master)
    const ciphertext = vault.encrypt('fixture-only-secret', 'row')
    vault.clear()
    assert.equal(await vault.unlockWithSystem(protector), false)
    await vault.unlock(master)
    assert.equal(await vault.enableSystemUnlock(protector), true)
    vault.clear()
    available = false
    assert.equal(await vault.unlockWithSystem(protector), false)
    assert.throws(() => vault.decrypt(ciphertext, 'row'))
    available = true
    assert.equal(await vault.unlockWithSystem(protector), true)
    assert.equal(vault.decrypt(ciphertext, 'row'), 'fixture-only-secret')
    await assert.rejects(vault.verify('wrong-fixture-master'))
    assert.equal(await vault.verify(master), true)
    const old = JSON.parse(fs.readFileSync(filename, 'utf8'))
    await vault.change(master, replacement, replacement, protector)
    const current = JSON.parse(fs.readFileSync(filename, 'utf8'))
    vault.clear()
    assert.equal(await vault.unlockWithSystem(protector), true)
    await assert.rejects(vault.verify(master))
    assert.equal(await vault.verify(replacement), true)
    vault.clear()
    fs.writeFileSync(filename, JSON.stringify({ ...current, systemUnlock: old.systemUnlock }))
    assert.equal(await vault.unlockWithSystem(protector), false)
    await vault.unlock(replacement)
    assert.equal(vault.decrypt(ciphertext, 'row'), 'fixture-only-secret')
  } finally {
    vault.clear()
    fs.rmSync(temp, { recursive: true, force: true })
  }
})
