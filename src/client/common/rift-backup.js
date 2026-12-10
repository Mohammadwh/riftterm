// Backup payloads are passed to main-process authenticated encryption.
// Password imports match both the original record ID and connection identity.
import { buildBookmarkExportPayload } from './bookmark-export-filter.js'

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const secretField = /password|passphrase|privatekey(?!path)|token|secret|apikey|api_key|interactivevalues/i
const blocked = new Set(['__proto__', 'prototype', 'constructor'])

export function withoutCredentials (value) {
  if (Array.isArray(value)) return value.map(withoutCredentials)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !blocked.has(key) && !secretField.test(key)).map(([key, val]) => [key, withoutCredentials(val)]))
  }
  if (typeof value === 'string') {
    // Do not share URL userinfo, including proxy credentials.
    return value.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1')
  }
  return value
}
function endpoint (value) {
  return [value?.type || 'ssh', value?.host || '', Number(value?.port || (value?.type === 'ftp' ? 21 : 22)), value?.username || value?.user || '', value?.authType || '', value?.profile || '', value?.proxy || '', value?.proxyCommand || '']
}
function identity (item, index) {
  return JSON.stringify([endpoint(item), !!item.hasHopping, (Array.isArray(item.connectionHoppings) ? item.connectionHoppings : []).map(endpoint), index])
}
export function savedPasswords (store) {
  const result = []
  for (const collection of ['bookmarks', 'profiles', 'history']) {
    for (const record of store[collection] || []) {
      const item = collection === 'history' ? { ...record.tab, id: record.id } : record
      const add = (value, index) => {
        if (typeof value?.password !== 'string' || !value.password) return
        result.push({
          collection,
          id: item.id,
          index,
          identity: identity(item, index),
          title: item.title || item.name || item.host || item.username || 'Untitled',
          host: value.host || item.host || '',
          username: value.username || value.user || '',
          password: value.password
        })
      }
      add(item, -1)
      if (Array.isArray(item.connectionHoppings)) item.connectionHoppings.forEach(add)
    }
  }
  return result
}
function lookup (store, row) {
  if (!['bookmarks', 'profiles', 'history'].includes(row.collection) || typeof row.id !== 'string' || !Number.isInteger(row.index) || row.index < -1) return
  const record = store[row.collection]?.find(value => value.id === row.id)
  const item = row.collection === 'history' ? record?.tab : record
  if (!item || identity(item, row.index) !== row.identity) return
  const target = row.index === -1 ? item : item.connectionHoppings?.[row.index]
  if (target) return { item, target }
}
export function changeStoredPassword (store, row, password) {
  const found = lookup(store, row)
  if (!found || typeof password !== 'string' || password.length > 1024) return false
  let patch
  const update = { password, passwordEncrypted: false, ...(password ? {} : { discoverSshKeysWithPassword: false }) }
  if (row.index === -1) patch = update
  else patch = { connectionHoppings: found.item.connectionHoppings.map((hop, index) => index === row.index ? { ...hop, ...update } : { ...hop }) }
  if (row.collection === 'history') store.editItem(row.id, { tab: { ...found.item, ...patch } }, 'history')
  else store.editItem(row.id, patch, row.collection)
  if (row.collection === 'bookmarks' && row.index === -1) {
    for (const tab of store.tabs || []) {
      if (tab.from === 'bookmarks' && tab.srcId === row.id && identity(tab, -1) === row.identity) store.updateTab(tab.id, update)
    }
  }
  return true
}
export function previewPasswordImport (store, payload) {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.passwords) || payload.passwords.length > 10000) throw new Error('Invalid RiftTerm passwords backup.')
  const seen = new Set()
  const matches = []
  let skipped = 0
  for (const row of payload.passwords) {
    if (!row || typeof row.password !== 'string' || !row.password.length || row.password.length > 1024 || typeof row.identity !== 'string') throw new Error('Invalid credential record.')
    const key = JSON.stringify([row.collection, row.id, row.index])
    if (seen.has(key)) throw new Error('Duplicate credential record.')
    seen.add(key)
    if (lookup(store, row)) matches.push(row)
    else skipped++
  }
  return { matches, skipped }
}
export function sessionIdsInFolder (groups, id) {
  const seen = new Set()
  const ids = new Set()
  const walk = gid => {
    if (seen.has(gid)) return
    seen.add(gid)
    const group = groups.find(g => g.id === gid)
    if (!group) return
    for (const bid of group.bookmarkIds || []) ids.add(bid)
    for (const child of group.bookmarkGroupIds || []) walk(child)
  }
  walk(id)
  return [...ids]
}
export function exportSessions (store, request, includePasswords) {
  const ids = request.ids || (request.folderId ? sessionIdsInFolder(store.bookmarkGroups, request.folderId) : store.bookmarks.map(b => b.id))
  const payload = buildBookmarkExportPayload(store.bookmarks, store.bookmarkGroups, ids)
  return { version: 1, ...withoutCredentials(payload), ...(includePasswords ? { ...payload } : {}) }
}
function safeObject (value, depth = 0) {
  if (depth > 40) throw new Error('Backup nesting is too deep.')
  if (Array.isArray(value)) return value.map(v => safeObject(v, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !blocked.has(key)).map(([key, v]) => [key, safeObject(v, depth + 1)]))
  }
  return value
}
export function prepareSessionImport (payload) {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.bookmarks) || !Array.isArray(payload.bookmarkGroups) || payload.bookmarks.length > 10000 || payload.bookmarkGroups.length > 10000) throw new Error('Invalid RiftTerm sessions backup.')
  const data = safeObject(payload)
  for (const field of ['bookmarks', 'bookmarkGroups']) {
    const seen = new Set()
    for (const item of data[field]) {
      if (!item || typeof item !== 'object' || Array.isArray(item) || !own(item, 'id') || typeof item.id !== 'string' || !item.id || blocked.has(item.id) || seen.has(item.id)) throw new Error('Invalid or duplicate session ID.')
      seen.add(item.id)
      if (field === 'bookmarkGroups' && ['bookmarkIds', 'bookmarkGroupIds'].some(key => item[key] !== undefined && (!Array.isArray(item[key]) || item[key].some(id => typeof id !== 'string')))) throw new Error('Invalid session folder.')
    }
  }
  return data
}
