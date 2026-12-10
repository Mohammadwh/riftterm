/**
 * sqlite api wrapper
 * Updated to use two database files: one for 'data' table, one for others
 * Accepts appPath and defaultUserName as parameters to avoid electron dependency
 */

const { resolve } = require('path')
const fs = require('fs')
const uid = require('../common/uid')
const { DatabaseSync } = require('node:sqlite')

// Tables whose stored data values should be encrypted at rest
const ENC_TABLES = new Set(['bookmarks', 'profiles', 'data', 'history', 'terminalCommandHistory', 'aiChatHistory', 'aiConfigs'])

// Within the 'data' table, only this specific record is encrypted
const DATA_ENC_ID = 'userConfig'

// Prefix added to stored strings to mark them as encrypted
const ENC_PREFIX = 'enc:'

function createDb (appPath, defaultUserName, { enc, dec, vaultMode = false, legacyDecrypt } = {}) {
  const appDataPath = process.env.DATA_PATH || resolve(appPath, 'electerm')

  if (!fs.existsSync(appDataPath)) {
    fs.mkdirSync(appDataPath, { recursive: true })
  }

  // Define database folder and paths for two database files
  const dbFolder = resolve(appDataPath, 'users', defaultUserName)
  const mainDbPath = resolve(dbFolder, 'electerm.db')
  const dataDbPath = resolve(dbFolder, 'electerm_data.db')

  // Ensure parent directory exists
  if (!fs.existsSync(dbFolder)) {
    fs.mkdirSync(dbFolder, { recursive: true })
  }
  // Create two database instances
  const mainDb = new DatabaseSync(mainDbPath)
  const dataDb = new DatabaseSync(dataDbPath)
  if (vaultMode) {
    for (const [db, file] of [[mainDb, mainDbPath], [dataDb, dataDbPath]]) {
      fs.chmodSync(file, 0o600)
      db.exec('PRAGMA secure_delete=ON')
    }
    fs.chmodSync(dbFolder, 0o700)
  }

  const tables = [
    'bookmarks',
    'bookmarkGroups',
    'addressBookmarks',
    'terminalThemes',
    'lastStates',
    'data',
    'quickCommands',
    'log',
    'dbUpgradeLog',
    'profiles',
    'workspaces',
    'triggers',
    'history',
    'terminalCommandHistory',
    'aiChatHistory',
    'aiConfigs',
    'autoRunWidgets'
  ]

  // Create tables in appropriate databases
  for (const table of tables) {
    if (table === 'data') {
      dataDb.exec(`CREATE TABLE IF NOT EXISTS \`${table}\` (_id TEXT PRIMARY KEY, data TEXT)`)
    } else {
      mainDb.exec(`CREATE TABLE IF NOT EXISTS \`${table}\` (_id TEXT PRIMARY KEY, data TEXT)`)
    }
  }

  if (!vaultMode && tables.some(table => (table === 'data' ? dataDb : mainDb).prepare('SELECT 1 FROM "' + table + '" WHERE data LIKE ? LIMIT 1').get('enc:rift1:%'))) {
    mainDb.close()
    dataDb.close()
    throw new Error('This profile requires a RiftTerm version with master-password support.')
  }

  // Helper function to get the appropriate database for a table
  function getDatabase (dbName) {
    return dbName === 'data' ? dataDb : mainDb
  }

  /**
   * Encrypt a plain JSON string for storage.
   * Returns the original string when encryption is not configured.
   */
  function encryptData (jsonStr, dbName, id) {
    if (!enc) return jsonStr
    return ENC_PREFIX + enc(jsonStr, JSON.stringify([dbName, id]))
  }

  /**
   * Decrypt a stored string back to plain JSON.
   * Returns the original string when decryption is not configured or the
   * value was stored without encryption.
   */
  function decryptData (stored, dbName, id) {
    if (vaultMode && (!stored || !stored.startsWith('enc:rift1:'))) throw new Error('Unprotected RiftTerm database record.')
    if (!dec || !stored) return stored
    if (!stored.startsWith(ENC_PREFIX)) return stored
    return dec(stored.slice(ENC_PREFIX.length), JSON.stringify([dbName, id]))
  }

  function shouldEncForRow (dbName, id) {
    if (vaultMode) return !(dbName === 'data' && id === 'userConfigNoEncrypt')
    if (dbName === 'data') return id === DATA_ENC_ID
    return ENC_TABLES.has(dbName)
  }

  function toDoc (row, dbName) {
    if (!row) return null
    const shouldDec = dec && shouldEncForRow(dbName, row._id)
    const raw = shouldDec ? decryptData(row.data, dbName, row._id) : row.data
    let r = {}
    try {
      r = JSON.parse(raw || '{}')
    } catch (e) {
      if (vaultMode) throw new Error('Invalid RiftTerm database record.')
      console.error(`Error parsing JSON for row ${row._id}:`, e.message)
    }
    return {
      ...r,
      _id: row._id
    }
  }

  function toRow (doc, dbName) {
    const _id = doc._id || doc.id || uid()
    const copy = { ...doc }
    delete copy._id
    delete copy.id
    const jsonStr = JSON.stringify(copy)
    return {
      _id,
      data: enc && shouldEncForRow(dbName, _id) ? encryptData(jsonStr, dbName, _id) : jsonStr
    }
  }

  function insertRow (dbName, { _id, data }) {
    const db = getDatabase(dbName)
    db.prepare(`INSERT OR REPLACE INTO \`${dbName}\` (_id, data) VALUES (?, ?)`).run(_id, data)
  }

  function importNedbRecord (dbName, doc) {
    if (!tables.includes(dbName)) throw new Error(`Unknown table ${dbName}`)
    const id = doc._id || doc.id
    // The adapters use the same ciphertext format. Keep the original payload
    // when upgrading an encrypted NeDB row, including AI keys and userConfig.
    if (shouldEncForRow(dbName, id) && typeof doc._encdata === 'string' && doc._encdata.startsWith(ENC_PREFIX)) {
      insertRow(dbName, { _id: id, data: vaultMode ? encryptData(decodeLegacy(doc._encdata), dbName, id) : doc._encdata })
    } else {
      insertRow(dbName, toRow(doc, dbName))
    }
  }

  function decodeLegacy (stored) {
    const raw = stored.startsWith(ENC_PREFIX) ? stored.slice(ENC_PREFIX.length) : stored
    const text = raw.startsWith('v2:safe:') ? legacyDecrypt(raw) : raw
    let value
    try { value = JSON.parse(text) } catch { throw new Error('A legacy record could not be decrypted. The original data was not overwritten; unlock the OS keyring and try again.') }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid legacy database record.')
    return JSON.stringify(value)
  }

  function hasRiftEncryptedRows () {
    return tables.some(table => getDatabase(table).prepare('SELECT 1 FROM "' + table + '" WHERE data LIKE ? LIMIT 1').get('enc:rift1:%'))
  }

  async function migrateRiftVault () {
    if (!vaultMode) throw new Error('RiftTerm vault is not enabled.')
    // The master envelope is persisted before migration. Each database
    // transaction is resumable: authenticated rows are checked, not rewritten.
    // Preflight both databases before changing either.
    for (const table of tables) {
      for (const row of getDatabase(table).prepare('SELECT * FROM "' + table + '"').iterate()) {
        if (!shouldEncForRow(table, row._id)) continue
        if (row.data.startsWith('enc:rift1:')) JSON.parse(decryptData(row.data, table, row._id))
        else decodeLegacy(row.data)
      }
    }
    for (const db of [mainDb, dataDb]) {
      let changed = false
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const table of tables.filter(table => getDatabase(table) === db)) {
          const rows = db.prepare('SELECT * FROM "' + table + '"').all()
          for (const row of rows) {
            if (!shouldEncForRow(table, row._id) || row.data.startsWith('enc:rift1:')) continue
            const encrypted = encryptData(decodeLegacy(row.data), table, row._id)
            db.prepare('UPDATE "' + table + '" SET data=? WHERE _id=?').run(encrypted, row._id)
            changed = true
          }
        }
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
      if (changed) {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
        db.exec('VACUUM')
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
      }
    }
  }

  async function dbAction (dbName, op, ...args) {
    if (op === 'compactDatafile') {
      return
    }
    if (!tables.includes(dbName)) {
      return console.error(`Table ${dbName} does not exist`)
    }

    // Get the appropriate database for this table
    const db = getDatabase(dbName)

    if (op === 'find') {
      const sql = `SELECT * FROM \`${dbName}\``
      const stmt = db.prepare(sql)
      const rows = stmt.all()
      return (rows || []).map(row => toDoc(row, dbName)).filter(Boolean)
    } else if (op === 'findOne') {
      const query = args[0] || {}
      const sql = `SELECT * FROM \`${dbName}\` WHERE _id = ? LIMIT 1`
      const params = [query._id]
      const stmt = db.prepare(sql)
      const row = stmt.get(...params)
      return toDoc(row, dbName)
    } else if (op === 'insert') {
      const inserts = Array.isArray(args[0]) ? args[0] : [args[0]]
      const inserted = []
      for (const doc of inserts) {
        const { _id, data } = toRow(doc, dbName)
        insertRow(dbName, { _id, data })
        inserted.push({ ...doc, _id })
      }
      return Array.isArray(args[0]) ? inserted : inserted[0]
    } else if (op === 'remove') {
      const query = args[0] || {}
      const sql = `DELETE FROM \`${dbName}\` WHERE _id = ?`
      const params = [query._id]
      const stmt = db.prepare(sql)
      const res = stmt.run(...params)
      return res.changes
    } else if (op === 'update') {
      const query = args[0]
      const updateObj = args[1]
      const options = args[2] || {}
      const { upsert = false } = options
      const qid = query._id || query.id
      const newData = updateObj.$set || updateObj
      const { _id, data } = toRow({
        _id: qid,
        ...newData
      }, dbName)
      let stmt
      let res
      if (upsert) {
        stmt = db.prepare(`REPLACE INTO \`${dbName}\` (_id, data) VALUES (?, ?)`)
        res = stmt.run(_id, data)
      } else {
        stmt = db.prepare(`UPDATE \`${dbName}\` SET data = ? WHERE _id = ?`)
        res = stmt.run(data, qid)
      }
      return res.changes
    }
  }

  return {
    dbAction,
    importNedbRecord,
    hasRiftEncryptedRows,
    migrateRiftVault,
    tables
  }
}

module.exports = {
  createDb
}
