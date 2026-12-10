// Master-password protected storage for the RiftTerm desktop profile.
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes, randomUUID, scrypt, createCipheriv, createDecipheriv, timingSafeEqual, createHash } = require('node:crypto')
const { promisify } = require('node:util')

const derive = promisify(scrypt)
const KDF = Object.freeze({ N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })
const ROW_PREFIX = 'rift1:'
const MAX_BYTES = 24 * 1024 * 1024
const MASTER_KIND = 'riftterm-master-key'
const BACKUP_KINDS = new Set(['passwords', 'sessions'])

function validatePassword (password, creating = false) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 1024 || !password.length) throw new Error('Enter a valid password.')
  if (creating && password.length < 12) throw new Error('Use a password of at least 12 characters.')
}
function fromBase64 (value, size) {
  if (typeof value !== 'string' || value.length > MAX_BYTES * 2 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('Invalid encrypted data.')
  const result = Buffer.from(value, 'base64')
  if (result.toString('base64') !== value || (size !== undefined && result.length !== size) || result.length > MAX_BYTES) throw new Error('Invalid encrypted data.')
  return result
}
function seal (key, bytes, purpose) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(purpose))
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()])
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') }
}
function unseal (key, value, purpose) {
  const iv = fromBase64(value.iv, 12)
  const tag = fromBase64(value.tag, 16)
  const ciphertext = fromBase64(value.ciphertext)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAAD(Buffer.from(purpose))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}
async function wrap (password, bytes, kind) {
  validatePassword(password, true)
  if (bytes.length > MAX_BYTES) throw new Error('Backup is too large.')
  const salt = randomBytes(16)
  const key = await derive(password, salt, 32, KDF)
  try {
    return { format: kind, version: 1, kdf: 'scrypt-131072-8-1', salt: salt.toString('base64'), ...seal(key, bytes, kind + ':1') }
  } finally { key.fill(0) }
}
async function unwrap (password, envelope, kind) {
  validatePassword(password)
  if (!envelope || envelope.format !== kind || envelope.version !== 1 || envelope.kdf !== 'scrypt-131072-8-1') throw new Error('Unsupported or invalid encrypted file.')
  const salt = fromBase64(envelope.salt, 16)
  // Validate sizes before performing the expensive KDF.
  fromBase64(envelope.iv, 12)
  fromBase64(envelope.tag, 16)
  fromBase64(envelope.ciphertext)
  const key = await derive(password, salt, 32, KDF)
  try {
    return unseal(key, envelope, kind + ':1')
  } catch {
    throw new Error('Incorrect password or damaged encrypted file.')
  } finally { key.fill(0) }
}
function atomicWrite (filename, value, createOnly = false) {
  fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 })
  const tmp = filename + '.' + randomUUID() + '.tmp'
  let fd
  try {
    fd = fs.openSync(tmp, 'wx', 0o600)
    fs.writeFileSync(fd, JSON.stringify(value))
    fs.fsyncSync(fd)
    fs.closeSync(fd)
    fd = undefined
    if (createOnly) fs.linkSync(tmp, filename)
    else fs.renameSync(tmp, filename)
    const dir = fs.openSync(path.dirname(filename), 'r')
    try { fs.fsyncSync(dir) } finally { fs.closeSync(dir) }
  } finally {
    if (fd !== undefined) fs.closeSync(fd)
    fs.rmSync(tmp, { force: true })
  }
}
function readEnvelope (filename) {
  const stat = fs.statSync(filename)
  if (!stat.isFile() || stat.size > MAX_BYTES * 2) throw new Error('Invalid encrypted file size.')
  try { return JSON.parse(fs.readFileSync(filename, 'utf8')) } catch { throw new Error('Invalid encrypted file.') }
}
// Bind the OS-protected key to the exact master-password envelope. A stale
// or corrupted system wrap is never accepted as a replacement vault key.
function masterBinding (envelope) {
  return createHash('sha256').update(JSON.stringify([
    envelope.format, envelope.version, envelope.kdf, envelope.salt,
    envelope.iv, envelope.tag, envelope.ciphertext
  ])).digest('hex')
}

function systemWrap (protector, key, envelope) {
  if (!protector?.available()) throw new Error('Secure system keyring is unavailable.')
  return {
    version: 1,
    ciphertext: protector.seal(JSON.stringify({ binding: masterBinding(envelope), key: key.toString('base64') }))
  }
}

class RiftVault {
  constructor (filename) {
    this.filename = filename
    this.key = null
    this.pending = false
  }

  exists () { return fs.existsSync(this.filename) }

  async exclusive (fn) {
    if (this.pending) throw new Error('A password operation is already in progress.')
    this.pending = true
    try { return await fn() } finally { this.pending = false }
  }

  async initialize (password, confirmation) {
    return this.exclusive(async () => {
      if (this.exists()) throw new Error('Master password is already configured.')
      if (password !== confirmation) throw new Error('Passwords do not match.')
      const key = randomBytes(32)
      try {
        atomicWrite(this.filename, await wrap(password, key, MASTER_KIND), true)
        this.key = Buffer.from(key)
      } finally { key.fill(0) }
    })
  }

  async unlock (password) {
    return this.exclusive(async () => {
      const key = await unwrap(password, readEnvelope(this.filename), MASTER_KIND)
      try {
        if (key.length !== 32) throw new Error('Invalid vault key.')
        this.key?.fill(0)
        this.key = Buffer.from(key)
      } finally { key.fill(0) }
    })
  }

  async enableSystemUnlock (protector) {
    return this.exclusive(async () => {
      if (!this.key || !protector?.available()) return false
      const envelope = readEnvelope(this.filename)
      const systemUnlock = systemWrap(protector, this.key, envelope)
      atomicWrite(this.filename, { ...envelope, systemUnlock })
      return true
    })
  }

  async unlockWithSystem (protector) {
    return this.exclusive(async () => {
      if (!this.exists() || !protector?.available()) return false
      let key
      try {
        const envelope = readEnvelope(this.filename)
        if (envelope.format !== MASTER_KIND || envelope.version !== 1 || envelope.kdf !== 'scrypt-131072-8-1' || envelope.systemUnlock?.version !== 1) return false
        const data = JSON.parse(protector.open(envelope.systemUnlock.ciphertext))
        if (data.binding !== masterBinding(envelope)) return false
        key = fromBase64(data.key, 32)
        this.key?.fill(0)
        this.key = Buffer.from(key)
        return true
      } catch {
        return false
      } finally { key?.fill(0) }
    })
  }

  async verify (password) {
    return this.exclusive(async () => {
      const key = await unwrap(password, readEnvelope(this.filename), MASTER_KIND)
      try {
        if (!this.key || key.length !== 32 || !timingSafeEqual(key, this.key)) throw new Error('Master password verification failed.')
        return true
      } finally { key.fill(0) }
    })
  }

  async change (current, password, confirmation, protector) {
    return this.exclusive(async () => {
      if (password !== confirmation) throw new Error('Passwords do not match.')
      validatePassword(password, true)
      const key = await unwrap(current, readEnvelope(this.filename), MASTER_KIND)
      try {
        if (!this.key || key.length !== 32 || !timingSafeEqual(key, this.key)) throw new Error('Master password verification failed.')
        const previous = readEnvelope(this.filename)
        const envelope = await wrap(password, key, MASTER_KIND)
        if (previous.systemUnlock && protector?.available()) {
          try { envelope.systemUnlock = systemWrap(protector, key, envelope) } catch {}
        }
        atomicWrite(this.filename, envelope)
        return true
      } finally { key.fill(0) }
    })
  }

  encrypt (text, context) {
    if (!this.key) throw new Error('RiftTerm vault is locked.')
    if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_BYTES) throw new Error('Invalid vault record size.')
    const bytes = Buffer.from(text)
    try { return ROW_PREFIX + JSON.stringify(seal(this.key, bytes, 'riftterm-data:' + context)) } finally { bytes.fill(0) }
  }

  decrypt (text, context) {
    if (!this.key) throw new Error('RiftTerm vault is locked.')
    if (!text.startsWith(ROW_PREFIX)) throw new Error('Unprotected database record.')
    const bytes = unseal(this.key, JSON.parse(text.slice(ROW_PREFIX.length)), 'riftterm-data:' + context)
    try { return bytes.toString('utf8') } finally { bytes.fill(0) }
  }

  clear () { this.key?.fill(0); this.key = null }
}

function backupKind (kind) {
  if (!BACKUP_KINDS.has(kind)) throw new Error('Unsupported backup type.')
  return 'riftterm-backup-' + kind
}
async function writeBackup (filename, kind, payload, password, confirmation) {
  if (password !== confirmation) throw new Error('Passwords do not match.')
  const bytes = Buffer.from(JSON.stringify(payload))
  try { atomicWrite(filename, await wrap(password, bytes, backupKind(kind))) } finally { bytes.fill(0) }
}
async function readBackup (filename, kind, password) {
  const bytes = await unwrap(password, readEnvelope(filename), backupKind(kind))
  try { return JSON.parse(bytes.toString('utf8')) } finally { bytes.fill(0) }
}

module.exports = { RiftVault, ROW_PREFIX, writeBackup, readBackup, MAX_BYTES }
