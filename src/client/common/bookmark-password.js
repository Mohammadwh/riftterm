import { nanoid } from 'nanoid'
import { usesSshProfile } from './ssh-auth-fields.js'
import getProxy from './get-proxy.js'
import getSourceBookmark from './get-source-bookmark.js'

// Only checked answers are held, for the lifetime of this create-session call.
// The SSH worker returns the ID of the prompt that authenticated the account.
const requests = new Map()
const offers = []
const listeners = new Set()

export function currentPasswordOffer () { return offers[0] || null }
export function subscribePasswordOffers (listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function notifyOffers () { for (const listener of listeners) listener(currentPasswordOffer()) }
function offerPassword (offer) {
  offers.push(offer)
  notifyOffers()
}
export function settlePasswordOffer (decision) {
  const offer = offers.shift()
  try {
    if (decision === 'never') return offer?.never?.()
    return decision === true && offer?.save()
  } finally { notifyOffers() }
}

export function getBookmarkPasswordRequest (id) {
  return requests.get(id)
}

function sameAccount (a, b) {
  return a.host === b.host && Number(a.port || 22) === Number(b.port || 22) &&
    (a.username || '') === (b.username || '')
}

// Private hostnames can resolve to different machines behind different proxies
// or jump hosts. Recheck the route along with the account before writing.
function sameRoute (item, opts, store) {
  if (getProxy(item, store.config) !== opts.proxy) return false
  const hops = item.connectionHoppings || []
  const connected = opts.connectionHoppings || []
  if (hops.length !== connected.length) return false
  if (!hops.length) return !!opts.proxy || (item.proxyCommand || '') === (opts.proxyCommand || '')
  return !!item.hasHopping === !!opts.hasHopping &&
    hops.every((hop, i) => sameAccount(store.applyProfile(hop), connected[i]))
}

export async function openBookmarkSession (opts, store, open) {
  delete opts.bookmarkPasswordRequest
  function eligible (item, answer) {
    if (!item || item.riftNeverSavePassword || item.isMFA || usesSshProfile(item) || (item.type && !['ssh', 'remote'].includes(item.type))) return false
    const alreadySaved = answer && item.username === answer.username && item.password === answer.password
    if (item.password && !alreadySaved) return false
    if (answer && opts.username && opts.username !== answer.username) return false
    return sameAccount(item, alreadySaved ? { ...opts, username: answer.username } : opts) && sameRoute(item, opts, store)
  }

  const source = getSourceBookmark(opts, { bookmarks: store.bookmarks })
  const rift = !!globalThis.window?.et?.workbenchDesktop
  const unsaved = rift && !source && (!opts.srcId || String(opts.srcId).startsWith('new-bookmark')) && (!opts.termType || opts.termType === 'ssh') &&
    !opts.from?.startsWith('widget:') && !opts.usePasswordManager && !(opts.connectionHoppings || []).length
  if (!opts.host || opts.shareFrom || opts.password || opts.isMFA || opts.interactiveValues ||
      opts.authType === 'profiles' || (!eligible(source) && !unsaved)) return open()

  const id = nanoid()
  const answers = new Map()
  requests.set(id, { title: source?.title || opts.title || opts.host, username: source?.username || opts.username, answers, afterLogin: rift })
  opts.bookmarkPasswordRequest = id
  try {
    const session = await open()
    const answer = answers.get(session?.acceptedPasswordPrompt)
    const bookmark = getSourceBookmark(opts, { bookmarks: store.bookmarks })
    if (answer && (eligible(bookmark, answer) || unsaved)) {
      const save = () => {
        const current = getSourceBookmark(opts, { bookmarks: store.bookmarks })
        const tab = store.tabs.find(t => t.id === opts.tabId)
        if (eligible(current, answer)) {
          if (current.passwordEncrypted) delete current.passwordEncrypted
          store.editItem(current.id, answer, 'bookmarks')
          if (tab?.from === 'bookmarks' && tab.srcId === current.id && eligible(tab, answer)) store.updateTab(tab.id, answer)
          return true
        }
        // A direct connection may be saved as a new session only on consent.
        // Do not save an account from a changed or closed live tab.
        if (!unsaved || current || !tab || !eligible(tab, answer)) return false
        const item = {}
        for (const key of ['title', 'type', 'host', 'username', 'port', 'authType', 'enableSsh', 'enableSftp', 'useSshAgent', 'privateKeyPath', 'certificatePath', 'proxy', 'proxyCommand', 'startDirectory', 'startDirectoryLocal', 'term', 'encode', 'x11']) {
          if (tab[key] !== undefined) item[key] = tab[key]
        }
        Object.assign(item, answer, { id: nanoid(), type: 'ssh' })
        const group = store.bookmarkGroups.find(g => g.id === 'default')
        if (!group) return false
        store.addItem(item, 'bookmarks')
        group.bookmarkIds.push(item.id)
        store.updateTab(tab.id, { ...answer, from: 'bookmarks', srcId: item.id })
        return true
      }
      const never = () => {
        const current = getSourceBookmark(opts, { bookmarks: store.bookmarks })
        if (!eligible(current, answer)) return false
        store.editItem(current.id, { riftNeverSavePassword: true }, 'bookmarks')
        return true
      }
      if (rift) offerPassword({ title: source?.title || opts.title || opts.host, username: answer.username, host: opts.host, unsaved, save, never })
      else save()
    }
    return session
  } finally {
    requests.delete(id)
    answers.clear()
  }
}
